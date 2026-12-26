// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router";
import { io } from "socket.io-client";
import { expect, test, vi } from "vitest";

import { SocketContext } from "../../app/contexts/socket-context";
import { TransactionFeed } from "./transactions";

function CurrentUrl() {
  const { pathname, search } = useLocation();
  return (
    <output>
      {pathname}
      {search}
    </output>
  );
}

const transfer = {
  account: "eosio.token",
  name: "transfer",
  authorization: [
    { actor: "alice", permission: "active" },
    { actor: "bob", permission: "owner" },
  ],
  data: {
    from: "alice",
    to: "bob",
    quantity: "1.00000000 WAX",
    memo: "Lunch",
    items: [{ id: 42 }],
  },
};

test("filters the full stream by one action and authorization and keeps matches while paused", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const socket = io({ autoConnect: false });
  socket.connected = true;
  const emit = vi.spyOn(socket, "emit").mockReturnValue(socket);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const input = async (name: string, value: string) => {
    const element = container.querySelector<HTMLInputElement>(
      `input[name="${name}"]`,
    )!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const send = async (batch: unknown[]) =>
    act(async () =>
      socket.listeners("transactions").forEach((listener) => listener(batch)),
    );
  const url = () => container.querySelector("output")!.textContent;
  const shared =
    "/transactions?contract=eosio.token&action=transfer&account=alice&permission=active&data=to%3Dbob";
  const ids = () =>
    Array.from(
      container.querySelectorAll('a[href^="/transaction/"]'),
      (link) => link.textContent,
    );
  try {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={[shared]}>
          <CurrentUrl />
          <SocketContext value={socket}>
            <TransactionFeed />
          </SocketContext>
        </MemoryRouter>,
      ),
    );
    expect(
      Array.from(
        container.querySelectorAll("input"),
        (element) => element.value,
      ),
    ).toEqual(["eosio.token", "transfer", "alice", "active", "to=bob"]);
    await input("data", "to=bob=1 & 2");
    expect(url()).toBe(shared + "%3D1+%26+2");
    await input("data", "to=bob");
    expect(url()).toBe(shared);
    const other = { ...transfer, account: "another" };
    const noise = Array.from({ length: 25 }, (_, index) => ({
      trx: {
        id: String(index),
        transaction: { actions: [other, { ...transfer, name: "issue" }] },
      },
    }));
    await send([
      ...noise,
      { trx: { id: "match", transaction: { actions: [other, transfer] } } },
    ]);
    await send(noise);
    expect(ids()).toEqual(["match"]);
    expect(emit).toHaveBeenCalledExactlyOnceWith("join", "transactions");
    const pause = container.querySelector("button")!;
    await act(async () => pause.click());
    expect(emit).toHaveBeenLastCalledWith("leave", "transactions");
    expect(socket.listeners("transactions")).toHaveLength(0);
    await input("permission", "owner");
    expect(ids()).toEqual([]);
    await input("permission", "active");
    await input("data", "to=bo");
    expect(ids()).toEqual([]);
    await input("data", "LUN");
    expect(ids()).toEqual(["match"]);
    await input("data", "items.0.id=42");
    expect(url()).toContain("data=items.0.id%3D42");
    expect(ids()).toEqual(["match"]);
    await act(async () => container.querySelectorAll("button")[1].click());
    expect(url()).toBe("/transactions");
    expect(ids()).toHaveLength(20);
    await act(async () => pause.click());
    expect(emit).toHaveBeenLastCalledWith("join", "transactions");
  } finally {
    await act(async () => root.unmount());
    container.remove();
    emit.mockRestore();
    vi.unstubAllGlobals();
  }
});
