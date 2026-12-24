// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Socket } from "socket.io-client";
import { expect, test, vi } from "vitest";

import { SocketContextProvider } from "../../app/contexts/socket-provider";
import { useNetworkActivity } from "./use-network-activity";

test("initial statistics emitted with the handshake reach the homepage", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  const Probe = () => (
    <output>{useNetworkActivity().statistics?.total_accounts}</output>
  );
  const start = vi
    .spyOn(Socket.prototype, "connect")
    .mockImplementation(function (this: Socket) {
      this.listeners("connect").forEach((fn) => fn());
      this.listeners("statistics").forEach((fn) => fn({ total_accounts: 567 }));
      return this;
    });
  try {
    await act(async () =>
      root.render(
        <SocketContextProvider>
          <Probe />
        </SocketContextProvider>,
      ),
    );
    expect(container.textContent).toBe("567");
    expect(start).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    start.mockRestore();
    vi.unstubAllGlobals();
  }
});
