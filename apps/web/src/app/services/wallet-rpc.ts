export const fetchWalletRpc: typeof fetch = (input, options) => {
  // Keep the broadcast route used by RPC providers before the SessionKit upgrade.
  if (
    typeof input === "string" &&
    input.endsWith("/v1/chain/send_transaction2") &&
    typeof options?.body === "string"
  ) {
    let transaction: unknown;
    try {
      ({ transaction } = JSON.parse(options.body));
    } catch (error) {
      return Promise.reject(error);
    }
    const timeout = AbortSignal.timeout(30_000);
    return fetch(input.slice(0, -1), {
      ...options,
      body: JSON.stringify(transaction),
      signal: options.signal
        ? AbortSignal.any([options.signal, timeout])
        : timeout,
    });
  }
  return fetch(input, options);
};
