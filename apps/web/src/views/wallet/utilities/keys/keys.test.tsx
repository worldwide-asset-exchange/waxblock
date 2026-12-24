// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import Keys from "./keys";

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<Keys />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("writes the requested key and confirms when the write completes", async () => {
  const writeText = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue(undefined);
  const publicKey = container.querySelector<HTMLInputElement>(
    "#generated-public-key",
  );
  const copyPublic = container.querySelector<HTMLButtonElement>(
    '[aria-label="Copy public key"]',
  );

  await act(async () => copyPublic.click());

  expect(writeText).toHaveBeenCalledWith(publicKey.value);
  expect(container.querySelector('[role="status"]').textContent).toBe(
    "Public key copied.",
  );
});

test.each(["unavailable", "denied"] as const)(
  "selects the requested key when clipboard access is %s",
  async (access) => {
    if (access === "unavailable") {
      vi.spyOn(navigator, "clipboard", "get").mockReturnValue(undefined);
    } else {
      vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
        new DOMException("Clipboard access denied", "NotAllowedError"),
      );
    }
    const privateKey = container.querySelector<HTMLInputElement>(
      "#generated-private-key",
    );
    const copyPrivate = container.querySelector<HTMLButtonElement>(
      '[aria-label="Copy private key"]',
    );

    await act(async () => copyPrivate.click());

    expect(document.activeElement).toBe(privateKey);
    expect(privateKey.selectionStart).toBe(0);
    expect(privateKey.selectionEnd).toBe(privateKey.value.length);
    expect(container.querySelector('[role="status"]').textContent).toContain(
      "Copy the selected key manually.",
    );
  },
);
