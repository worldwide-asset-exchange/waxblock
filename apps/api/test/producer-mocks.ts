import { beforeAll, beforeEach, vi } from "vitest";

const { getTableRows, fetchMetadata } = vi.hoisted(() => ({
  getTableRows: vi.fn<(params: { table?: string }) => Promise<unknown>>(),
  fetchMetadata: vi.fn(),
}));

let producerHelper: typeof import("../src/helpers/producer.js").default;

vi.mock("../src/services/blockchainApiManager.js", () => ({
  default: { getTableRows },
}));
vi.mock("../src/services/fetchManager.js", () => ({
  default: { get: fetchMetadata },
}));
vi.mock("../src/utils/converter.js", () => ({
  calculatedVoteWeight: () => 1_000_000_000_000,
}));

beforeAll(async () => {
  ({ default: producerHelper } = await import("../src/helpers/producer.js"));
});

beforeEach(() => {
  getTableRows.mockReset();
  fetchMetadata.mockReset().mockResolvedValue(null);
});

export { getTableRows, producerHelper };
