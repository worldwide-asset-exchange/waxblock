// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import io, { Socket } from "socket.io-client";
import { afterEach, expect, test, vi } from "vitest";

import config from "../../app/config";
import { SocketContextProvider } from "../../app/contexts/socket-provider";
import { TransactionFeed } from "../transactions/transactions";
import { useNetworkActivity } from "./use-network-activity";

vi.mock("socket.io-client", async (importOriginal) => {
  const client = await importOriginal<typeof import("socket.io-client")>();
  return { ...client, default: vi.fn(client.io) };
});
vi.mock("../../app/components/blockchain/action/display-action-data", () => ({
  default: () => null,
}));

const urls = config.socket.urls;
afterEach(() => {
  config.socket.urls = urls;
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function connection(socket: Socket, connected: boolean) {
  socket.connected = connected;
  if (connected) socket.listeners("connect").forEach((fn) => fn());
  else socket.listeners("disconnect").forEach((fn) => fn("transport close"));
}

function head(socket: Socket, head_block_num: unknown) {
  socket.listeners("chainInfo").forEach((fn) => fn({ head_block_num }));
}

const advance = (ms: number) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
  });

function Probe() {
  const activity = useNetworkActivity();
  return (
    <output>
      {activity.connection} {activity.head?.head_block_num}
    </output>
  );
}

async function mount(providers = ["https://a.test", "https://b.test"]) {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  config.socket.urls = providers;
  const sockets: Socket[] = [];
  vi.spyOn(Socket.prototype, "connect").mockImplementation(function (
    this: Socket,
  ) {
    sockets.push(this);
    vi.spyOn(this, "emit").mockReturnValue(this);
    vi.spyOn(this, "disconnect").mockImplementation(() => {
      if (this.connected) connection(this, false);
      return this;
    });
    return this;
  });
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <SocketContextProvider>
        <Probe />
        <MemoryRouter>
          <TransactionFeed />
        </MemoryRouter>
      </SocketContextProvider>,
    ),
  );
  return { sockets, container, cleanup: () => act(async () => root.unmount()) };
}

test("only advancing heads keep a quiet provider healthy and replacement rejoins once", async () => {
  const { sockets, container, cleanup } = await mount();
  const [first] = sockets;
  try {
    await act(async () => connection(first, true));
    for (const height of [100, "101", 102]) {
      await advance(20_000);
      await act(async () => head(first, height));
    }
    expect(sockets).toHaveLength(1);
    expect(first.emit).toHaveBeenCalledExactlyOnceWith("join", "transactions");
    await advance(20_000);
    await act(async () => {
      for (const height of [102, 101, 102, null, true, "bad", 103.5])
        head(first, height);
      first
        .listeners("statistics")
        .forEach((fn) => fn({ total_accounts: 123 }));
    });
    await advance(10_000);
    expect(sockets).toHaveLength(2);
    expect(vi.mocked(io).mock.calls[1][0]).not.toBe(
      vi.mocked(io).mock.calls[0][0],
    );
    expect(first.disconnect).toHaveBeenCalledOnce();
    expect(first.listeners("chainInfo")).toHaveLength(0);
    expect(first.listeners("transactions")).toHaveLength(0);
    expect(container.textContent).toContain("Disconnected");
    const second = sockets[1];
    await act(async () => {
      connection(second, true);
      head(second, 90);
    });
    expect(container.textContent).toContain("Connected 90");
    expect(second.emit).toHaveBeenCalledExactlyOnceWith("join", "transactions");
  } finally {
    await cleanup();
  }
  await advance(120_000);
  expect(sockets).toHaveLength(2);
});

test("transport reconnect gets a fresh deadline and exhausted retries still rotate", async () => {
  const { sockets, cleanup } = await mount();
  const [first] = sockets;
  try {
    await act(async () => {
      connection(first, true);
      head(first, 100);
    });
    await advance(29_000);
    await act(async () => connection(first, false));
    await advance(60_000);
    expect(sockets).toHaveLength(1);
    await act(async () => connection(first, true));
    await advance(20_000);
    await act(async () => head(first, 95));
    await advance(20_000);
    expect(sockets).toHaveLength(1);
    expect(first.emit).toHaveBeenCalledTimes(2);
    await act(async () => {
      connection(first, false);
      first.io.listeners("reconnect_failed").forEach((fn) => fn());
    });
    await advance(60_000);
    expect(sockets).toHaveLength(2);
  } finally {
    await cleanup();
  }
});

test("silent connections back off after a full rotation until progress resumes", async () => {
  const { sockets, cleanup } = await mount();
  try {
    for (let index = 0; index < 2; index++) {
      await act(async () => connection(sockets[index], true));
      await advance(30_000);
    }
    expect(vi.mocked(io).mock.calls[2][0]).toBe(vi.mocked(io).mock.calls[0][0]);
    await act(async () => {
      connection(sockets[2], true);
      head(sockets[2], 100);
    });
    await advance(45_000);
    expect(sockets).toHaveLength(3);
    await act(async () => head(sockets[2], 101));
    await advance(30_000);
    expect(sockets).toHaveLength(4);
  } finally {
    await cleanup();
  }
});

test("a lone provider can recover in place without a reconnect loop", async () => {
  const { sockets, cleanup, container } = await mount(["https://a.test"]);
  try {
    await act(async () => connection(sockets[0], true));
    await advance(180_000);
    await act(async () => head(sockets[0], 42));
    expect(container.textContent).toContain("Connected 42");
    expect(sockets).toHaveLength(1);
  } finally {
    await cleanup();
  }
});
