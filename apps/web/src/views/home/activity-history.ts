export const historySeconds = 30;
// Allow for a three-second batch, an interrupted slide and the curve's neighbors.
const bufferSeconds = 6;
export type History<T> = [time: number, value: T | null][];

// Older providers can skip idle seconds. Preserve real zeroes and leave gaps
// for seconds we didn't observe, even when a batch arrives after a long pause.
export function appendSample<T>(
  history: History<T>,
  time: number | null,
  value: T,
): History<T> | null {
  if (time === null) return [];
  const last = history[history.length - 1]?.[0] ?? time - 1000;
  if (time <= last) return null;
  const start = time - (historySeconds + bufferSeconds - 1) * 1000;
  const next = history.filter(([x]) => x >= start);
  for (let x = Math.max(start, last + 1000); x < time; x += 1000) {
    next.push([x, null]);
  }
  next.push([time, value]);
  return next;
}

const markers = [
  "circle",
  "diamond",
  "square",
  "triangle",
  "triangle-down",
] as const;
const palette = [
  "#49c9ff",
  "#ff68c6",
  "#59e2ae",
  "#ffb548",
  "#af91ff",
  "#7c9aff",
  "#ff708c",
  "#b1e95e",
  "#ffe078",
  "#de90ff",
];

export function contractSeries(
  history: History<Map<string, number>>,
  latest: Map<string, number>,
  styles: Map<string, number>,
) {
  // Rank by observed actions over the window so the chart doesn't reshuffle
  // every time the provider's per-second top five changes.
  const totals = new Map<string, number>();
  for (const [, counts] of history.slice(-historySeconds)) {
    counts?.forEach((value, name) =>
      totals.set(name, (totals.get(name) ?? 0) + value),
    );
  }
  const ranked = history.length ? totals : latest;
  for (const name of styles.keys()) {
    if (!ranked.has(name)) styles.delete(name);
  }
  // Include every reported contract, even those outside the displayed top five.
  const reported = Array.from(ranked.values()).reduce(
    (sum, count) => sum + count,
    0,
  );
  const leaders = Array.from(ranked, ([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, markers.length);
  // Reserve a returning contract's style for as long as it has history.
  const used = new Set(styles.values());
  const visible = new Set<number>();
  for (const { name } of leaders) {
    const slot = styles.get(name);
    if (slot !== undefined) visible.add(slot % markers.length);
  }
  return leaders.map(({ name, total }) => {
    let slot = styles.get(name);
    if (slot === undefined) {
      slot = 0;
      while (used.has(slot) || visible.has(slot % markers.length)) slot++;
      styles.set(name, slot);
      used.add(slot);
      visible.add(slot % markers.length);
    }
    const symbol = markers[slot % markers.length];
    const color = palette[slot] ?? `hsl(${(slot * 137) % 360}, 85%, 70%)`;
    // A missing provider update is different from a contract omitted from a
    // received ranking. Connect across missing updates without plotting zero.
    const points: History<number> = [];
    for (const [time, counts] of history) {
      if (counts) points.push([time, counts.get(name) ?? null]);
    }
    const share = reported ? total / reported : 0;
    return { name, total, share, color, symbol, points };
  });
}
