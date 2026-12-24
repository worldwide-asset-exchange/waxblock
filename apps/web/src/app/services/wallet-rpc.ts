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
    return fetch(input.slice(0, -1), {
      ...options,
      body: JSON.stringify(transaction),
    });
  }
  return fetch(input, options);
};
