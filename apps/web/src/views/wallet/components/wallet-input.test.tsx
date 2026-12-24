// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";

import WalletInput from "./wallet-input";

test("field help is described even when closed and opens without hover or submitting the form", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const submit = vi.fn();
  try {
    await act(async () =>
      root.render(
        <form onSubmit={submit}>
          <WalletInput
            id="owner"
            label="Owner key"
            help="Public key only"
            error="Enter a valid public key."
          />
        </form>,
      ),
    );
    const button = container.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("Owner key help");
    expect(button.getAttribute("aria-describedby")).toBe("owner-help");
    expect(document.getElementById("owner-help")?.textContent).toBe(
      "Public key only",
    );
    expect(container.querySelector("label")?.htmlFor).toBe("owner");
    expect(
      container.querySelector("input")?.getAttribute("aria-describedby"),
    ).toBe("owner-error owner-help");
    await act(async () => button.click());
    expect(submit).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')?.textContent).toBe(
      "Public key only",
    );
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
