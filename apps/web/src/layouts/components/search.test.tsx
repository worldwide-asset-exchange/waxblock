// @vitest-environment happy-dom
import { PublicKey } from "@wharfkit/antelope";
import type { Window as HappyWindow } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import BlockchainApiManager from "../../app/services/blockchainApiManager";
import Search from "./search";

const navigate = vi.fn();
vi.mock("react-router", () => ({ useNavigate: () => navigate }));
vi.mock("../../app/services/blockchainApiManager", () => ({
  default: { getTableByScope: vi.fn(), getAccount: vi.fn() },
}));

const lookup = vi.mocked(BlockchainApiManager.getTableByScope);
const getAccount = vi.mocked(BlockchainApiManager.getAccount);
let root: Root;
let container: HTMLDivElement;
let input: HTMLInputElement;
const popup = () => document.querySelector(".search-results");
const type = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText" }),
    );
  });
const press = (key: string, isComposing = false) =>
  act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        isComposing,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
const debounce = () => act(async () => vi.advanceTimersByTimeAsync(200));
const resize = (width: number) =>
  act(async () =>
    (window as unknown as HappyWindow).happyDOM.setViewport({ width }),
  );

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  await resize(1440);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<Search />));
  input = container.querySelector<HTMLInputElement>('[role="combobox"]')!;
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("one account match waits for selection and commits only once", async () => {
  lookup.mockResolvedValue({ rows: [{ scope: "nation.wax" }] });
  await type(" Nation.W ");
  await debounce();
  expect(lookup).toHaveBeenCalledWith(
    {
      code: "eosio",
      table: "userres",
      lower_bound: "nation.w",
      upper_bound: "nation.wzzzz",
      limit: 10,
    },
    expect.any(AbortSignal),
  );
  expect(
    document.querySelector(
      ".autocomplete-positioner.search-autocomplete-positioner",
    ),
  ).toBeTruthy();
  expect(popup()?.textContent).toContain("nation.wax");
  expect(navigate).not.toHaveBeenCalled();
  await press("ArrowDown");
  await press("Enter");
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/account/nation.wax");
  expect(input.value).toBe("");
  expect(input.getAttribute("aria-expanded")).toBe("false");
  await debounce();
  expect(lookup).toHaveBeenCalledOnce();
  expect(getAccount).not.toHaveBeenCalled();
});

test("mobile search offers an exact account missing from userres without navigating until tapped", async () => {
  await resize(375);
  lookup.mockResolvedValueOnce({ rows: [] });
  getAccount.mockResolvedValueOnce({ account_name: "eosio.token" });
  await act(async () =>
    container.querySelector<HTMLButtonElement>(".open_search")!.click(),
  );
  await type("eosio.token");
  await debounce();
  expect(getAccount).toHaveBeenCalledWith(
    "eosio.token",
    lookup.mock.calls[0][1],
  );
  const option = popup()!.querySelector<HTMLElement>('[role="option"]')!;
  expect(option.textContent).toContain("eosio.token");
  expect(navigate).not.toHaveBeenCalled();
  await act(async () => option.click());
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/account/eosio.token");
});

test("Enter submits the typed account, even with a longer match", async () => {
  lookup.mockResolvedValue({ rows: [{ scope: "nation.wax" }] });
  await type("Nation.W");
  await debounce();
  await press("Enter", true);
  expect(navigate).not.toHaveBeenCalled();
  await press("Enter");
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/account/nation.w");
});

test("mobile search focuses on open, cancels on Escape and stays in sync across resizing", async () => {
  await resize(390);
  const trigger = container.querySelector<HTMLButtonElement>(".open_search")!;
  await act(async () => trigger.click());
  expect(document.activeElement).toBe(input);
  expect(input.closest(".search_box.active")).toBeTruthy();
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await type("nation.w");
  await press("Escape");
  await debounce();
  expect(document.activeElement).toBe(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(lookup).not.toHaveBeenCalled();
  await act(async () => trigger.click());
  expect(input.value).toBe("nation.w");
  await resize(1440);
  expect(container.querySelector(".open_search")).toBeNull();
  expect(input.getAttribute("aria-expanded")).toBe("true");
  await type("1234");
  await press("Enter");
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/block/1234");
  await resize(390);
  expect(container.querySelector(".search_box.active")).toBeNull();
});

test("edits cancel old lookups and ignore late replies", async () => {
  let resolveOld: (response: { rows: { scope: string }[] }) => void;
  const old = new Promise((resolve) => {
    resolveOld = resolve;
  });
  lookup.mockReturnValueOnce(old).mockResolvedValueOnce({
    rows: [{}, { scope: "eosio" }, { scope: "other" }],
  });
  await type("wax");
  await debounce();
  await type("eos");
  expect(lookup.mock.calls[0][1]?.aborted).toBe(true);
  await debounce();
  await act(async () => resolveOld({ rows: [{ scope: "waxdao" }] }));
  expect(popup()?.querySelectorAll('[role="option"]')).toHaveLength(1);
  expect(popup()?.textContent).toContain("eosio");
  await act(async () =>
    popup()!.querySelector<HTMLElement>('[role="option"]')!.click(),
  );
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/account/eosio");
});

test("offers an account alongside a block with the same digits", async () => {
  await type("12345");
  const options = popup()!.querySelectorAll<HTMLElement>('[role="option"]');
  expect(options[0].textContent).toContain("Block");
  expect(options[1].textContent).toContain("Account");
  await act(async () => options[1].click());
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/account/12345");
  await type("@12345");
  await press("Enter");
  expect(navigate).toHaveBeenNthCalledWith(2, "/account/12345");
});

test("numeric names beyond the block range still open accounts", async () => {
  lookup.mockResolvedValueOnce({ rows: [{ scope: "111111111111" }] });
  await type("111111111111");
  await debounce();
  expect(popup()?.textContent).toContain("Account");
  await press("Enter");
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/account/111111111111");
});

const legacy = "EOS6MaytrNBhMraUmvYHqxyB6UFTdZmvA2jXgRu1f45m59aDqZb4K";
test("rejects malformed public keys and still treats EOS-prefixed account names as accounts", async () => {
  await type(legacy.slice(0, -1));
  await act(async () => vi.dynamicImportSettled());
  await press("Enter");
  expect(popup()?.textContent).toContain("Invalid public key");
  expect(navigate).not.toHaveBeenCalled();
  await type("EOSIO");
  await press("Enter");
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/account/eosio");
});

test.each([
  ["123456", "Block", "block"],
  ["0a".repeat(32), "Transaction", "transaction"],
  [legacy, "Public key", "key"],
  [PublicKey.from(legacy).toString(), "Public key", "key"],
])(
  "shows a typed result for %s without an account lookup",
  async (value, label, route) => {
    await type(value);
    await debounce();
    expect(popup()?.textContent).toContain(label);
    expect(lookup).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    await press("Enter");
    expect(navigate).toHaveBeenCalledExactlyOnceWith(`/${route}/${value}`);
  },
);

test("invalid input, empty matches and failed lookups give distinct feedback", async () => {
  getAccount.mockRejectedValueOnce({
    data: { error: { name: "account_query_exception" } },
  });
  lookup
    .mockResolvedValueOnce({ rows: [] })
    .mockRejectedValueOnce(new Error("offline"));
  await type("invalid!");
  await press("Enter");
  await debounce();
  expect(popup()?.textContent).toContain("account name");
  expect(lookup).not.toHaveBeenCalled();
  await type("missing");
  await debounce();
  expect(popup()?.textContent).toContain("No matching accounts");
  await type("offline");
  await debounce();
  expect(popup()?.textContent).toContain("suggestions unavailable");
  expect(navigate).not.toHaveBeenCalled();
  await press("Enter");
  expect(navigate).toHaveBeenCalledExactlyOnceWith("/account/offline");
});
