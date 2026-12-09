import fetch, { type RequestInit, type Response } from "node-fetch";
import type { ProviderPool } from "./roundRobin.js";

interface FetchParams extends Pick<RequestInit, "method" | "body" | "redirect"> {
    path?: string;
    params?: Record<string, string>;
    headers?: Record<string, string>;
    timeout?: number;
    data?: unknown;
    tryNextOn?: (error: unknown) => boolean;
}

interface ErrorBody {
    error?: { code?: number; name?: string };
    response?: { errorFull?: { file?: unknown; line?: unknown; message?: unknown } };
}

interface ErrorData {
    status?: number;
    res?: Response;
    body?: ErrorBody | null;
    network?: boolean;
    timeout?: boolean;
    code?: string;
    redirect?: boolean;
    type?: string;
    invalidJson?: boolean;
    file?: unknown;
    line?: unknown;
    message?: unknown;
}

class CustomError extends Error {
    constructor(readonly data: ErrorData | null = null, ...args: ConstructorParameters<typeof Error>) {
        super(...args);
    }
}

// Some public providers answer 403 to a bare or scripting user agent. Send a stable, honest one.
const USER_AGENT = "waxblock-api/1.0 (+https://github.com/worldwide-asset-exchange/waxblock)";

// Per-attempt timeout for requests to a provider list (see services/roundRobin.ts).
// Measured 2026-11-24 from outside AWS: every chain read the API makes (get_info, get_block,
// get_table_rows) answers in less than 1.5 s on every recommended provider. 8 s is far above
// that, so a slow but healthy provider is not marked failed, and it keeps one dead provider from
// stalling the 1 s block poller or the health check for long. Expensive AtomicAssets counts pass
// their own, longer timeout.
const ATTEMPT_TIMEOUT_MS = 8 * 1000;
// Single-URL requests to third parties (CoinGecko, bp.json hosts, ...) keep their old timeout.
const SINGLE_TIMEOUT_MS = 10 * 1000;

// Paths that broadcast a transaction. The API does not call any of them today; the rule is here
// so that a future caller cannot broadcast the same transaction twice.
const WRITE_PATH = /^\/v1\/chain\/(push_transaction|push_transactions|send_transaction|send_transaction2)\b/;
// Network errors where the request certainly did not reach the provider, so a resend is safe.
const NOT_DELIVERED_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH"]);

type Endpoint = string | ProviderPool;

const isPool = (endpoint: Endpoint): endpoint is ProviderPool =>
    typeof endpoint !== "string" && typeof endpoint.order === "function";

const errorForStatus = (status: number) => {
    switch (status) {
        case 500: return "Server";
        case 403: return "Forbidden";
        case 404: return "MethodNotFound";
        case 400: return "BadRequest";
        case 408:
        case 504: return "Timeout";
        case 429: return "TooManyRequests";
        case 503: return "ServiceUnavailable";
        default: return "Unknown";
    }
};

// One request to one endpoint. Resolves with the JSON body of a 200 answer; otherwise rejects
// with the same CustomError messages as before ("Timeout", "Server", "NetworkRequestFailed", ...).
// error.data.status is the HTTP status, error.data.network is true when no answer arrived.
const fetchOnce = async <Result>(endpoint: string, params: FetchParams & { timeout: number }): Promise<Result> => {
    let url = `${endpoint}${params.path || ""}`;
    if (params.params && Object.keys(params.params).length) {
        url += `${url.includes("?") ? "&" : "?"}${new URLSearchParams({...params.params})}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeout);
    try {
        let res;
        try {
            res = await fetch(url, {
                method: params.method,
                body: params.body,
                headers: {"User-Agent": USER_AGENT, ...params.headers},
                signal: controller.signal,
                redirect: params.redirect,
            });
        } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
                throw new CustomError({network: true, timeout: true}, "Timeout");
            }
            const fetchError = error as { type?: string; code?: string } | null;
            if (params.redirect === "error" && (fetchError?.type === "no-redirect" || fetchError?.type === "invalid-redirect")) {
                throw new CustomError({redirect: true, type: fetchError.type}, "RedirectNotAllowed");
            }
            throw new CustomError({network: true, code: fetchError?.code}, "NetworkRequestFailed");
        }

        const {status} = res;
        if (status === 200) {
            try {
                return (await res.json()) as Result;
            } catch (error) {
                if (error instanceof Error && error.name === "AbortError") {
                    throw new CustomError({network: true, timeout: true}, "Timeout");
                }
                // A 200 that is not JSON (an HTML error page, a captive proxy) is not an answer.
                throw new CustomError({res, status, invalidJson: true}, "Unknown");
            }
        }
        if (![400, 403, 404, 408, 429, 500, 503, 504].includes(status)) console.log(status);

        let body: ErrorBody | null;
        try {
            body = await res.json();
        } catch {
            body = null;
        }
        if (status === 500) {
            const {response} = body || {};
            const {errorFull} = response || {errorFull: {}};
            const {file, line, message} = errorFull || {};
            throw new CustomError({res, status, body, file, line, message}, "Server");
        }
        throw new CustomError({res, status, body}, errorForStatus(status));
    } finally {
        clearTimeout(timer);
    }
};

// A chain node answers a failed assertion (unknown key, missing table, ...) with HTTP 500 and a
// structured `error` object. That describes the request, not an unhealthy node, so it is an answer.
const isChainAssertion = (body: ErrorBody | null | undefined, path?: string) => {
    return (
        /^\/v1\//.test(path || "") &&
        body &&
        body.error &&
        typeof body.error === "object" &&
        typeof body.error.code === "number" &&
        body.error.code !== 0
    );
};

/** True when the request should be sent to the next provider after this error. */
const shouldFailOver = (error: unknown, params: FetchParams) => {
    const data = (error as { data?: ErrorData } | null)?.data || {};
    if (WRITE_PATH.test(params.path || "")) {
        // Writes: resend only when the request certainly never reached the provider.
        return !!data.network && !data.timeout && data.code !== undefined && NOT_DELIVERED_CODES.has(data.code);
    }
    if (data.network) return true; // network error or timeout
    if (data.invalidJson) return true;
    const status = data.status;
    if (status === 408 || status === 429) return true;
    if (status !== undefined && status >= 500) return !isChainAssertion(data.body, params.path);
    return false; // other 4xx: the provider answered
};

const FetchManager = {
    get<Result = unknown>(endpoint: Endpoint, params: FetchParams = {}) {
        return this.fetch<Result>(endpoint, {
            ...params,
            method: "GET",
            headers: {...params.headers},
        });
    },
    post<Result = unknown>(endpoint: Endpoint, params: FetchParams = {}) {
        return this.fetch<Result>(endpoint, {
            ...params,
            method: "POST",
            body: JSON.stringify(params.data),
            headers: {"Content-Type": "application/json", ...params.headers},
        });
    },
    /**
     * `endpoint` is a URL string (one attempt, as before) or a provider list from
     * services/roundRobin.ts (round robin with failover).
     * params.tryNextOn(error), optional: return true to ask the next provider after an answer
     * that is not a failure (for example a block that a slightly lagging provider has not seen).
     */
    async fetch<Result = unknown>(endpoint: Endpoint, params: FetchParams = {}): Promise<Result> {
        if (!isPool(endpoint)) {
            return fetchOnce<Result>(endpoint, {...params, timeout: params.timeout || SINGLE_TIMEOUT_MS});
        }

        const attemptParams = {...params, timeout: params.timeout || ATTEMPT_TIMEOUT_MS};
        const order = endpoint.order();
        if (!order.length) throw new CustomError({}, "NetworkRequestFailed");
        let lastError;
        for (const candidate of order) {
            try {
                return await fetchOnce<Result>(candidate, attemptParams);
            } catch (error) {
                lastError = error;
                if (shouldFailOver(error, attemptParams)) {
                    endpoint.markFailed(candidate);
                    continue;
                }
                // A blocked redirect only disqualifies this response from serving the GET.
                if (attemptParams.method === "GET" && error instanceof CustomError && error.data?.redirect) continue;
                // A provider may be healthy but too far behind to answer a particular request.
                if (params.tryNextOn && params.tryNextOn(error)) continue;
                throw error;
            }
        }
        throw lastError;
    },
};

export default Object.assign(FetchManager, { CustomError, shouldFailOver, ATTEMPT_TIMEOUT_MS, USER_AGENT });
