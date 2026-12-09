import BlockchainApiManager from "../services/blockchainApiManager.js";
import FetchManager from "../services/fetchManager.js";
import config from "../config/config.js";
import logger from "../config/logger.js";
import { calculatedVoteWeight } from "../utils/converter.js";

interface ProducerRow {
  owner: string;
  is_active: number;
  total_votes: string | number;
  url: string;
}

interface GuildRow {
  producer: string;
  score: number;
  prv_score: number;
  balance: string;
  eligibility: string;
  autopay: boolean;
  retired: boolean;
}

interface GlobalState4 {
  active_producer_count: number;
  num_standby_slots?: number;
}

interface GlobalState6 {
  guilds_contract: string;
  bp_score_scaling_factor: number;
  bp_default_score: number;
  enable_weighted_voting: boolean;
}

interface ProducerData {
  org?: {
    candidate_name?: string;
    location?: { name?: string };
    branding?: { logo_256?: string; logo_1024?: string };
  };
}

const getProducers = async () => {
  let producers: ProducerRow[] = [];
  const params = {
    code: "eosio",
    scope: "eosio",
    table: "producers",
    lower_bound: null as string | null,
    upper_bound: null,
    json: true,
    limit: 100,
  };
  let more;
  do {
    const result = await BlockchainApiManager.getTableRows<ProducerRow>(
      params,
    ).catch((err) => {
      logger.warn({ err }, "producers getTableRows error");
    });
    if (result && result.rows) {
      producers = [...producers, ...result.rows];
      more = result.more || false;
      params.lower_bound = result.next_key || null;
    } else {
      more = false;
    }
  } while (more);
  return producers;
};

const getGlobalState4 = async () => {
  const result = await BlockchainApiManager.getTableRows<GlobalState4>({
    code: "eosio",
    scope: "eosio",
    table: "global4",
    limit: 1,
  }).catch((err) => {
    logger.warn({ err }, "global4 getTableRows error");
    throw err;
  });
  return (
    result?.rows?.[0] ?? { active_producer_count: 21, num_standby_slots: 0 }
  );
};

const getGlobalState6 = async () => {
  const result = await BlockchainApiManager.getTableRows<GlobalState6>({
    code: "eosio",
    scope: "eosio",
    table: "global.a",
    limit: 1,
  }).catch((err) => {
    logger.warn({ err }, "global.a getTableRows error");
    throw err;
  });
  return (
    result?.rows?.[0] ?? {
      guilds_contract: "guilds.oig",
      bp_score_scaling_factor: 1000,
      bp_default_score: 1000,
      enable_weighted_voting: false,
    }
  );
};

const getGuilds = async (guildsContract: string) => {
  let guilds: GuildRow[] = [];
  const params = {
    code: guildsContract,
    scope: guildsContract,
    table: "guilds",
    lower_bound: null as string | null,
    upper_bound: null,
    json: true,
    limit: 100,
  };
  let more;
  do {
    const result = await BlockchainApiManager.getTableRows<GuildRow>(
      params,
    ).catch((err) => {
      logger.warn({ err }, "guilds getTableRows error");
    });
    if (result && result.rows) {
      guilds = [...guilds, ...result.rows];
      more = result.more || false;
      params.lower_bound = result.next_key || null;
    } else {
      more = false;
    }
  } while (more);
  return guilds;
};

const getProducerData = async (producer: ProducerRow) => {
  if (!producer.url) return;
  return FetchManager.get<ProducerData>(`${producer.url}/bp.json`).catch(
    () => undefined,
  );
};

const generateProducersRank = async () => {
  // Fetch all required data
  const rows = await getProducers();
  const globalState4 = await getGlobalState4().catch((): GlobalState4 => ({
    active_producer_count: 21,
  }));
  const globalState6 = await getGlobalState6().catch(() => ({
    guilds_contract: "guilds.oig",
    bp_score_scaling_factor: 1000,
    bp_default_score: 1000,
    enable_weighted_voting: false,
  }));

  // Fetch guilds table if weighted voting is enabled
  const guildsMap = new Map<string, GuildRow>();
  if (globalState6.enable_weighted_voting) {
    const guilds = await getGuilds(globalState6.guilds_contract).catch(
      () => [],
    );
    guilds.forEach((guild) => {
      guildsMap.set(guild.producer, guild);
    });
  }

  const producers = [];
  for (const producer of rows.filter((row) => row.is_active === 1)) {
    const producerData = await getProducerData(producer).catch(() => undefined);

    // Calculate actual_votes from total_votes (unmodified - the "actual" votes cast)
    const actual_votes =
      Number(producer.total_votes) /
      calculatedVoteWeight() /
      Math.pow(10, config.token_precision);

    const producerOrg =
      producerData && producerData.org ? producerData.org : {};

    const candidate_name = producerOrg.candidate_name || producer.owner;

    const location_name =
      producerOrg.location && producerOrg.location.name
        ? producerOrg.location.name
        : "";

    let logo = null;
    if (producerOrg.branding && producerOrg.branding.logo_256) {
      logo = producerOrg.branding.logo_256;
    } else if (producerOrg.branding && producerOrg.branding.logo_1024) {
      logo = producerOrg.branding.logo_1024;
    }

    // Calculate guild weight multiplier
    let guild_score = globalState6.bp_default_score;
    let guild_data = null;
    const guild = guildsMap.get(producer.owner);
    if (guild) {
      guild_score = guild.score;
      guild_data = {
        score: guild.score,
        prv_score: guild.prv_score,
        balance: guild.balance,
        eligibility: guild.eligibility,
        autopay: guild.autopay,
        retired: guild.retired,
      };
    }

    const weight_multiplier =
      globalState6.bp_score_scaling_factor > 0
        ? guild_score / globalState6.bp_score_scaling_factor
        : 1.0;

    // Calculate weighted votes (raw value for ordering)
    const weighted_votes_raw = globalState6.enable_weighted_voting
      ? parseFloat(String(producer.total_votes)) * weight_multiplier
      : parseFloat(String(producer.total_votes));

    // Convert weighted votes to human-readable format (for display)
    const weighted_votes =
      weighted_votes_raw /
      calculatedVoteWeight() /
      Math.pow(10, config.token_precision);

    producers.push(
      Object.assign(producer, {
        actual_votes,
        candidate_name,
        location_name,
        logo,
        guild_score,
        weight_multiplier,
        weighted_votes,
        weighted_votes_raw,
        guild_data,
      }),
    );
  }

  // Sort by weighted votes raw (descending), with producer name as tie-breaker
  producers.sort(function (a, b) {
    if (a.weighted_votes_raw === b.weighted_votes_raw) {
      return a.owner < b.owner ? -1 : 1; // Deterministic tie-breaker
    }
    return b.weighted_votes_raw - a.weighted_votes_raw;
  });

  // Assign ranks and classify producers
  const active_producer_count = globalState4.active_producer_count || 21;
  const num_standby_slots = globalState4.num_standby_slots || 0;

  const rankedProducers = producers.map((producer, index) => {
    const active = index < active_producer_count;
    return Object.assign(producer, {
      rank: index + 1,
      status: active
        ? "active"
        : index < active_producer_count + num_standby_slots
          ? "standby"
          : "inactive",
      is_in_schedule: active,
    });
  });

  // Create result object with metadata
  return {
    producers: rankedProducers,
    active_producer_count: active_producer_count,
    num_standby_slots: num_standby_slots,
    weighted_voting_enabled: globalState6.enable_weighted_voting,
    guilds_contract: globalState6.guilds_contract,
    bp_score_scaling_factor: globalState6.bp_score_scaling_factor,
  };
};

export default { generateProducersRank };
