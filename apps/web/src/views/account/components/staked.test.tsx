// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, test, vi } from "vitest";

import Staked from "./staked";

test("preserves the query string and follows Back when switching staking tabs", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const router = createMemoryRouter(
    [
      {
        path: "/account/:account",
        element: (
          <Staked account={{ account_name: "example" }} accInfo={null} />
        ),
      },
    ],
    { initialEntries: ["/account/example?nodeUrl=local#staked-from"] },
  );

  try {
    await act(async () => root.render(<RouterProvider router={router} />));
    const stakedTo = container.querySelector<HTMLAnchorElement>(
      'a[href$="#staked-to"]',
    );
    await act(async () => stakedTo.click());

    expect(router.state.location).toMatchObject({
      pathname: "/account/example",
      search: "?nodeUrl=local",
      hash: "#staked-to",
    });
    expect(container.querySelector(".staked-to.active")).not.toBeNull();

    await act(async () => router.navigate(-1));
    expect(container.querySelector(".staked-from.active")).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    container.remove();
    router.dispose();
    vi.unstubAllGlobals();
  }
});
