// @vitest-environment happy-dom
import { type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, test } from "vitest";

import ResourceUtilization from "./resource-utilization";

const render = (
  account: ComponentProps<typeof ResourceUtilization>["account"],
  showStake = false,
) => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    <MemoryRouter>
      <ResourceUtilization account={account} showStake={showStake} />
    </MemoryRouter>,
  );
  return container;
};

test("exposes near-full RAM independently of idle CPU and NET", () => {
  const view = render({
    ram_quota: "1000000",
    ram_usage: 996000,
    cpu_limit: { current_used: 0, used: 1000, max: 1000 },
    net_limit: { used: 0, max: 1000 },
  });
  const meters = [...view.querySelectorAll("meter")];
  expect(meters.map((m) => m.getAttribute("aria-label"))).toEqual([
    "RAM usage",
    "CPU usage",
    "NET usage",
  ]);
  expect(meters.map((m) => m.getAttribute("value"))).toEqual([
    "99.6",
    "0",
    "0",
  ]);
  expect(meters[0].getAttribute("aria-valuetext")).toContain(
    "limiting resource",
  );
  expect(view.textContent).not.toContain("Limiting");
  expect(view.querySelector('[data-limiting="true"]')?.textContent).toContain(
    "99.6%",
  );
  expect(view.querySelector("a")).toBeNull();
});

test("distinguishes unlimited resources, zero usage at a zero limit, and full meters", () => {
  const view = render(
    {
      ram_quota: "-1",
      cpu_limit: { max: 0, used: 0 },
      net_limit: { max: "1024", used: "1024" },
    },
    true,
  );
  expect(view.querySelector('[data-resource="RAM"]')?.textContent).toContain(
    "Unlimited",
  );
  expect(
    view.querySelector('[data-resource="RAM"] .resource-track:empty'),
  ).toBeTruthy();
  expect(view.querySelector('[data-resource="CPU"]')?.textContent).toContain(
    "0%",
  );
  expect(
    view.querySelector('[aria-label="CPU usage"]')?.getAttribute("value"),
  ).toBe("0");
  expect(view.querySelectorAll("meter")).toHaveLength(2);
  expect(view.querySelector('[data-resource="NET"]')?.textContent).toContain(
    "100%",
  );
  expect(view.querySelector("a")?.getAttribute("href")).toBe(
    "/wallet/resources",
  );
});

test("tolerates partial resource responses without inventing usage", () => {
  const view = render({
    ram_quota: 2000,
    ram_usage: "bad",
    cpu_limit: { max: -1 },
    net_limit: null,
  });
  expect(view.querySelector("meter")).toBeNull();
  expect(view.textContent).not.toMatch(/Limiting|%|NaN/);
  expect(view.textContent).toContain("CPUUnlimited");
});

test("preserves over-limit usage and bounds the meter", () => {
  const view = render({ cpu_limit: { used: 1500, max: 1000 } });
  const cpu = view.querySelector('[aria-label="CPU usage"]');
  expect(cpu?.getAttribute("value")).toBe("100");
  expect(cpu?.getAttribute("aria-valuetext")).toContain(
    "150% used, 1.5 ms / 1 ms",
  );
});
