import type { WalletTransaction } from "../apps/web/src/app/types/blockchain";

export type TransferRequest = Pick<WalletTransaction, "actions">;

export class WebUI {}
export class WalletPluginCloudWallet {}
export class WalletPluginAnchor {}
export class WalletPluginCleos {}

declare global {
  interface Window {
    reviewTransfer?: (request: TransferRequest) => Promise<void>;
  }
}

export class SessionKit {
  walletPlugins = [];
  private chain: string;

  constructor({ chains }: { chains: { id: string }[] }) {
    this.chain = chains[0].id;
  }

  setEndpoint() {}

  async getSessions() {
    return JSON.parse(localStorage.getItem("wharf--sessions") ?? "[]");
  }

  async login() {
    const session = await this.restore();
    localStorage.setItem("wharf--sessions", JSON.stringify([session]));
    return { session };
  }

  async restore() {
    return {
      chain: this.chain,
      default: true,
      actor: "alice",
      permission: "active",
      walletPlugin: { id: "fake", metadata: { name: "Test wallet" } },
      setEndpoint() {},
      async transact(request: TransferRequest) {
        await window.reviewTransfer?.(request);
        throw new Error("Transfer declined by test wallet.");
      },
    };
  }

  async logout() {
    localStorage.removeItem("wharf--sessions");
  }
}
