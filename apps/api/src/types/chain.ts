export interface ChainInfo {
  head_block_num: number;
  head_block_time: string;
}

export interface ChainTransaction {
  cpu_usage_us: number;
  net_usage_words: number;
  trx: string | { transaction?: { actions: { account: string }[] } } | null;
}

export interface ChainBlock {
  block_num: number;
  producer: string;
  timestamp: string;
  transactions: ChainTransaction[];
}
