import { beforeAll, beforeEach, vi } from "vitest";

const { getTableRows, fetchMetadata } = vi.hoisted(() => ({
  getTableRows: vi.fn<(params: { table?: string }) => Promise<unknown>>(),
  fetchMetadata: vi.fn(),
}));

let producerHelper: typeof import("../src/helpers/producer").default;

vi.mock("../src/services/blockchainApiManager", () => ({
  default: { getTableRows },
}));
vi.mock("../src/services/fetchManager", () => ({
  default: { get: fetchMetadata },
}));
vi.mock("../src/utils/converter", () => ({
  calculatedVoteWeight: () => 1_000_000_000_000,
}));

beforeAll(async () => {
  ({ default: producerHelper } = await import("../src/helpers/producer"));
});

beforeEach(() => {
  getTableRows.mockReset();
  fetchMetadata.mockReset().mockResolvedValue(null);
});

export { getTableRows, producerHelper };
