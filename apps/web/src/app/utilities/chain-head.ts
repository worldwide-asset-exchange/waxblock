// Both legacy and current providers can repeat a cached head on every tick.
export function advancingHead(
  head: { head_block_num?: unknown } | null | undefined,
  previous: number,
) {
  const value = head?.head_block_num;
  const height =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof height === "number" &&
    Number.isSafeInteger(height) &&
    height > previous
    ? height
    : null;
}
