import globals = require("node-global-storage");
import BlockchainApiManager = require("../services/blockchainApiManager");
import moment = require("moment");
import type { ChainBlock, ChainTransaction } from "../types/chain";
import type { DappActivity } from "../types/state";

let lastBlockId: number | null | undefined = null; //last processed block id,set to null
const maxBlocks = 5; //max blocks to be processed in a loop

const getActions = ({ trx }: ChainTransaction) =>
    typeof trx === "object" ? trx?.transaction?.actions : undefined;

const processBlocks = (blocks: ChainBlock[]) => {
    const io = globals.get("io");
    const blocksStatistics = [];

    blocks.forEach(function (block) {
        const blockStatistics = {
            block_num: block.block_num,
            producer: block.producer,
            timestamp: block.timestamp,
            statistics: {
                transactions_count: 0,
                transactions_actions_count: 0,
                total_cpu: 0,
                total_net: 0,
            },
        };
        const transactions: ChainTransaction[] = [];
        block.transactions.forEach(function (transaction) {
            transactions.push(transaction);

            blockStatistics.statistics.transactions_count++;
            blockStatistics.statistics.transactions_actions_count += getActions(transaction)?.length ?? 0;

            blockStatistics.statistics.total_cpu += transaction.cpu_usage_us;
            blockStatistics.statistics.total_net += transaction.net_usage_words;
        });
        blocksStatistics.push(blockStatistics);
        io.to("transactions").emit("transactions", transactions);

        processTopDapps(transactions);
    });
};

const topDapps: DappActivity[] = [];
const processTopDapps = (transactions: ChainTransaction[]) => {
    transactions.forEach(function (transaction) {
        getActions(transaction)?.forEach(function (action) {

            let topDapp = topDapps.find(function (topDapp) {
                //return topDapp.account === action.account;
                if (topDapp.accounts.includes(action.account))
                    return true;

                return false;
            });

            if (!topDapp) {
                topDapp = {
                    name: action.account,
                    accounts: [action.account],
                    count: 1,
                };
                topDapps.push(topDapp);
            } else {
                topDapp.accounts = [...new Set([...topDapp.accounts, action.account])];
                topDapp.count++;
            }
        });
    });
    topDapps.sort(function (a, b) {
        return b.count - a.count;
    });
    const topDappsSliced = topDapps.slice(0, 5);

    globals.set("topDapps", topDappsSliced);
    //io.emit("topDapps", topDappsSliced);
};

const topPerSecondDapps: Record<string, DappActivity[]> = {};
const txsPerSecond: Record<string, number> = {};
const processBlocksPerSecond = (blocks: ChainBlock[]) => {
    blocks.forEach(function (block) {
        const previousTimestamp = Object.keys(topPerSecondDapps).pop();
        const timestamp = moment(block.timestamp).format("YYYY-MM-DDTHH:mm:ss");
        // console.log(block.timestamp, timestamp)
        if (!topPerSecondDapps[timestamp]) {
            topPerSecondDapps[timestamp] = [];
        }
        if (!txsPerSecond[timestamp]) {
            txsPerSecond[timestamp] = 0;
        }
        txsPerSecond[timestamp] += block.transactions.length;


        block.transactions.forEach(function (transaction) {
            getActions(transaction)?.forEach(function (action) {

                let topPerSecondDapp = topPerSecondDapps[timestamp].find(function (
                        topPerSecondDapp
                        ) {
                    if (topPerSecondDapp.accounts.includes(action.account))
                        return true;

                    return false;
                });

                if (!topPerSecondDapp) {
                    topPerSecondDapp = {
                        name: action.account,
                        accounts: [action.account],
                        count: 1,
                    };
                    topPerSecondDapps[timestamp].push(topPerSecondDapp);
                } else {
                    topPerSecondDapp.accounts = [
                        ...new Set([...topPerSecondDapp.accounts, action.account]),
                    ];
                    topPerSecondDapp.count++;
                }
            });
        });
        topPerSecondDapps[timestamp].sort(function (a, b) {
            return b.count - a.count;
        });
        const topPerSecondDappsSliced = topPerSecondDapps[timestamp].slice(0, 5);
        topPerSecondDapps[timestamp] = topPerSecondDappsSliced;

        //Remove Old Entries
        if (Object.keys(topPerSecondDapps).length > 60) {
            const deleteTimestamp = Object.keys(topPerSecondDapps).shift();
            if (deleteTimestamp !== undefined) delete topPerSecondDapps[deleteTimestamp];
        }

        if (previousTimestamp != timestamp) {
            //console.log(timestamp, previousTimestamp);
            globals.set("topPerSecondDapps", topPerSecondDapps);
            globals.set("txsPerSecond", txsPerSecond);
        }
    });
};

export = async function () {
    const cacheData = globals.get("cacheData");
    const currentBlockId = cacheData.chainInfo?.head_block_num;
    const pendingBlocks = Number(currentBlockId) - Number(lastBlockId);
    const limitBlocks = pendingBlocks > maxBlocks ? maxBlocks : pendingBlocks;
    lastBlockId = Number(currentBlockId) - limitBlocks;
    // console.log(lastBlockId + " " + currentBlockId);

    const promises: Promise<ChainBlock | void>[] = [];
    if (lastBlockId && currentBlockId !== undefined && lastBlockId < currentBlockId) {
        for (let i = 0; i < limitBlocks; i++) {
            lastBlockId++;
            const promise = BlockchainApiManager.getBlock(lastBlockId).catch((err) => console.log('last getBlock promise error', err));
            promises.push(promise);
        }
    } else {
        lastBlockId = currentBlockId;
        const promise = BlockchainApiManager.getBlock(currentBlockId).catch((err) => console.log('current getBlock promise error', err));
        promises.push(promise);
    }

    Promise.all(promises).then(function (datas) {
        const blocks = datas.filter((data): data is ChainBlock => data !== undefined);
        processBlocks(blocks);
        processBlocksPerSecond(blocks);
    }).catch((err) => console.log('getBlocks promises error', err));
};
