// Server-side load balancing across public chain and AtomicAssets providers.
//
// The semantics mirror the web app (apps/web/src/app/utilities/round-robin.ts):
// - Each call to order() returns every endpoint, starting at the next one in turn, so
//   consecutive requests go to different providers.
// - The first starting point is random per process, so replicas do not all start on the
//   first endpoint in the list.
// - An endpoint that failed moves to the end of the order for a cooldown (30 s).
//
// The API adds one thing: an optional BACKUP list. Backups come after every primary that is
// not cooling down, so a backup gets traffic only when every primary failed or is cooling down.
//
// Value format of one environment variable:
//
//   primary[,primary...][;backup[,backup...]]
//
// A single URL is a list with one primary, so existing configurations keep working unchanged.

export const DEFAULT_COOLDOWN_MS = 30 * 1000;

const splitList = (value: string) =>
  String(value || "")
    .split(",")
    .map((endpoint) => endpoint.trim().replace(/\/+$/, ""))
    .filter(Boolean);

/** Parse "a,b;c,d" into { primaries: [a, b], backups: [c, d] }. */
export const parseEndpoints = (value: string | null | undefined) => {
  const text = String(value || "");
  const separator = text.indexOf(";");
  const primaries = [
    ...new Set(splitList(separator < 0 ? text : text.slice(0, separator))),
  ];
  const backups = [
    ...new Set(
      separator < 0
        ? []
        : splitList(text.slice(separator + 1).replace(/;/g, ",")),
    ),
  ].filter((endpoint) => !primaries.includes(endpoint));
  return { primaries, backups };
};

export const createRoundRobin = (
  value: string | ReturnType<typeof parseEndpoints> | null | undefined,
  {
    random = Math.random,
    now = Date.now,
    cooldownMs = DEFAULT_COOLDOWN_MS,
  } = {},
) => {
  const { primaries, backups } =
    typeof value === "string" || value == null ? parseEndpoints(value) : value;
  const startAt = (list: string[]) =>
    list.length
      ? Math.min(Math.floor(random() * list.length), list.length - 1)
      : 0;
  const cursors = { primaries: startAt(primaries), backups: startAt(backups) };
  const failedUntil = new Map<string, number>();
  let lastSuccess: number | null = null;
  let lastFailure: number | null = null;
  let latency: number | null = null;

  const rotate = (list: string[], key: keyof typeof cursors) => {
    if (!list.length) return [];
    const start = cursors[key];
    cursors[key] = (start + 1) % list.length;
    return list.map((_, offset) => list[(start + offset) % list.length]);
  };

  return {
    primaries,
    backups,
    endpoints: [...primaries, ...backups],
    /**
     * All endpoints for one request, in the order to try them: primaries that are not cooling
     * down (next in turn first), then backups that are not cooling down, then the endpoints in
     * cooldown (primaries first).
     */
    order() {
      const rotatedPrimaries = rotate(primaries, "primaries");
      const rotatedBackups = rotate(backups, "backups");
      const time = now();
      const cooling = (endpoint: string) =>
        (failedUntil.get(endpoint) || 0) > time;
      return [
        ...rotatedPrimaries.filter((endpoint) => !cooling(endpoint)),
        ...rotatedBackups.filter((endpoint) => !cooling(endpoint)),
        ...rotatedPrimaries.filter(cooling),
        ...rotatedBackups.filter(cooling),
      ];
    },
    /** Move an endpoint to the end of the order until the cooldown ends. */
    markFailed(endpoint: string) {
      if (primaries.includes(endpoint) || backups.includes(endpoint)) {
        lastFailure = now();
        failedUntil.set(endpoint, lastFailure + cooldownMs);
      }
    },
    recordSuccess(durationMs: number) {
      lastSuccess = now();
      latency = durationMs;
    },
    diagnostics() {
      // Summarize normal traffic without advancing rotation or exposing provider URLs.
      return {
        configured: this.endpoints.length,
        cooling_down: this.endpoints.filter(this.isCoolingDown).length,
        last_success_at: lastSuccess,
        last_failure_at: lastFailure,
        last_success_latency_ms: latency,
      };
    },
    isCoolingDown(endpoint: string) {
      return (failedUntil.get(endpoint) || 0) > now();
    },
  };
};

// One round robin per configured value, shared by every caller in this process, so a provider
// that failed for one request is skipped by the next request too.
export type ProviderPool = ReturnType<typeof createRoundRobin>;

const pools = new Map<string, ProviderPool>();
export const getPool = (value: string) => {
  const key = String(value || "");
  const existing = pools.get(key);
  if (existing) return existing;
  const pool = createRoundRobin(key);
  pools.set(key, pool);
  return pool;
};
export const resetPools = () => pools.clear();
