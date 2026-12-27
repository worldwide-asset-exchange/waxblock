import type { Session } from "@wharfkit/session";

import config from "../config";
import {
  chainInteger,
  type TransactionAlert,
  type WalletTransaction,
} from "../types/blockchain";
import BlockchainApiManager from "./blockchainApiManager";

type Report = (alert: TransactionAlert) => void;

export function blocksSubmission(alert: TransactionAlert) {
  return Boolean(
    alert?.stage &&
    !["failed", "rejected", "irreversible"].includes(alert.stage),
  );
}

const failedReceipts = new Set([
  "not_executed",
  "hard_fail",
  "soft_fail",
  "expired",
]);

const unknownStatus = (transactionId?: string): TransactionAlert => ({
  stage: "unknown",
  type: "warning",
  message:
    "The transaction may have gone through. Check your wallet history before submitting again.",
  transactionId,
});

function transactionError(
  error: unknown,
  session: Session,
  transactionId?: string,
): TransactionAlert {
  const failure = error as {
    error?: {
      code?: number;
      name?: string;
      what?: string;
      details?: { message?: string }[];
    };
    message?: string;
  };
  const chainError = failure?.error;
  const message = String(
    chainError?.details?.[0]?.message ||
      chainError?.what ||
      failure?.message ||
      (typeof error === "string" ? error : ""),
  ).replace(/^Error: /, "");
  if (transactionId) {
    // Transport errors and duplicate responses don't rule out prior inclusion.
    if (
      !chainError?.name ||
      chainError.name === "tx_duplicate" ||
      chainError.code === 3040008 ||
      /duplicate transaction/i.test(message)
    )
      return unknownStatus(transactionId);
  } else if (
    message.startsWith("AnchorRequestCancelledError: ") ||
    (session.walletPlugin?.id === "anchor" &&
      message === session.ui?.getTranslate("anchor")("error.cancelled")) ||
    (session.walletPlugin?.id === "cloudwallet" &&
      message === session.ui?.getTranslate("cloudwallet")("error.closed")) ||
    /\b(cancell?ed|declined|user (rejected|denied)|request (was )?rejected|rejected by (the )?user|wallet was closed)\b/i.test(
      message,
    )
  ) {
    // Closing the copy-only cleos prompt says nothing about external execution.
    if (session.walletPlugin?.id === "cleos") return unknownStatus();
    return {
      stage: "rejected",
      type: "warning",
      message: message.replace(/^AnchorRequestCancelledError: /, ""),
    };
  }
  return {
    stage: "failed",
    type: "error",
    message: message || "The wallet could not complete the transaction.",
    transactionId,
  };
}

export async function sendWalletTransaction(
  session: Session,
  transaction: WalletTransaction,
  signal: AbortSignal,
  report: Report,
) {
  report({
    type: "info",
    stage: "signing",
    message: "Waiting for wallet approval…",
  });
  let candidateBlock: number | undefined;
  let transactionId: string | undefined;
  try {
    const actor = session.actor.toString();
    const permission = session.permission.toString();
    const owner = transaction.actions.some(
      (action) =>
        action.name === "updateauth" && action.data?.permission === "owner",
    );
    const authorization = [{ actor, permission: owner ? "owner" : permission }];
    const result = await session.transact(
      {
        actions: transaction.actions.map((action) => ({
          account: action.account,
          name: action.name,
          authorization: action.authorization ?? authorization,
          data: action.data,
        })),
      },
      // Keep nodeos errors intact. Session.transact flattens RPC failures to text.
      { broadcast: false },
    );
    if (signal.aborted) return;
    const signedTransaction = result.resolved?.transaction;
    if (!signedTransaction)
      throw new Error("The wallet did not return a transaction.");
    if (!result.signatures.length) {
      report(unknownStatus());
      return;
    }
    transactionId = signedTransaction.id.toString();
    report({
      stage: "broadcasting",
      type: "info",
      message: "Signed. Sending to the network…",
      transactionId,
    });
    const response = await session.client.v1.chain.send_transaction2({
      ...signedTransaction,
      signatures: result.signatures,
    });
    if (signal.aborted) return;
    const id = response?.transaction_id || response?.processed?.id;
    const status = response?.processed?.receipt?.status;
    if (typeof id !== "string" || id.trim() !== transactionId) {
      report(unknownStatus(transactionId));
    } else if (failedReceipts.has(status)) {
      report({
        stage: "failed",
        type: "error",
        transactionId,
        message: "The network could not execute the transaction.",
      });
      return;
    } else {
      if (status === "executed")
        candidateBlock = chainInteger(response.processed.block_num);
      report({
        type: "info",
        stage: "submitted",
        message: "Broadcast complete. Waiting for confirmation…",
        transactionId,
      });
    }
  } catch (error) {
    if (signal.aborted) return;
    const alert = transactionError(error, session, transactionId);
    report(alert);
    if (alert.stage !== "unknown") return;
  }

  if (transactionId && !signal.aborted)
    trackTransaction(transactionId, candidateBlock, signal, report);
}

function trackTransaction(
  transactionId: string,
  candidateBlock: number | undefined,
  signal: AbortSignal,
  report: Report,
) {
  const chainId = config.chain_id;
  const reads = new AbortController();
  // Time out individual attempts so FetchManager can try a healthy endpoint.
  const options = { signal: reads.signal, timeout: 4000, retries: 1 };
  let block: number | undefined;
  let replacedBlock: number | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let deadline = setTimeout(expire, 60_000);

  function stop() {
    clearTimeout(timer);
    clearTimeout(deadline);
    reads.abort();
    signal.removeEventListener("abort", stop);
  }

  function expire() {
    stop();
    report(
      block
        ? {
            stage: "finalityUnknown",
            type: "warning",
            transactionId,
            message: `Confirmed in block ${block}, but irreversibility could not be verified. Check the transaction before submitting again.`,
          }
        : unknownStatus(transactionId),
    );
  }

  function executed(status: string) {
    if (failedReceipts.has(status)) {
      stop();
      report({
        stage: "failed",
        type: "error",
        transactionId,
        message: "The transaction was not executed.",
      });
      return;
    }
    return status === "executed";
  }

  async function historyBlock() {
    const tx = await BlockchainApiManager.getTransaction(
      transactionId,
      options,
    ).catch(() => null);
    if (reads.signal.aborted || tx?.id !== transactionId) return;
    if (
      executed(tx.trx?.receipt?.status) &&
      Number.isSafeInteger(tx.block_num) &&
      tx.block_num > 0
    ) {
      return tx.block_num;
    }
  }

  async function included(height: number) {
    const data = await BlockchainApiManager.getBlock(height, options);
    if (
      reads.signal.aborted ||
      chainInteger(data?.block_num) !== height ||
      !Array.isArray(data.transactions)
    )
      return;
    const receipt = data.transactions.find(
      (entry) => (entry.trx?.id ?? entry.trx) === transactionId,
    );
    if (!receipt) return false;
    if (executed(receipt.status)) return true;
  }

  function confirmed(height: number) {
    block = height;
    report({
      stage: "confirmed",
      type: "success",
      transactionId,
      message: `Executed in block ${height}. Waiting for irreversibility…`,
    });
  }

  async function check() {
    try {
      if (!block) {
        let height = await historyBlock();
        if (reads.signal.aborted) return;
        // The broadcast height is only a hint. Verify inclusion if history lags.
        if (
          !height &&
          candidateBlock > 0 &&
          !replacedBlock &&
          (await included(candidateBlock))
        )
          height = candidateBlock;
        if (!height || height === replacedBlock || reads.signal.aborted) return;
        if (!replacedBlock) {
          clearTimeout(deadline);
          deadline = setTimeout(expire, 240_000);
        }
        confirmed(height);
      }

      const info = await BlockchainApiManager.getInfo(options);
      const lib = chainInteger(info?.last_irreversible_block_num);
      const head = chainInteger(info?.head_block_num);
      if (
        reads.signal.aborted ||
        !chainId ||
        info?.chain_id !== chainId ||
        !lib ||
        !head ||
        head < lib ||
        lib < block
      )
        return;

      // History can still show an orphaned block after the chain has finalized.
      const verified = await included(block);
      if (verified === undefined || reads.signal.aborted) return;
      if (!verified) {
        replacedBlock = block;
        block = undefined;
        report(unknownStatus(transactionId));
        return;
      }
      stop();
      report({
        stage: "irreversible",
        type: "success",
        transactionId,
        message: `Final in block ${block}.`,
      });
    } catch {
      // Indexing lag and unavailable providers aren't execution failures.
    } finally {
      if (!reads.signal.aborted)
        timer = setTimeout(check, block ? 5_000 : 2_000);
    }
  }

  signal.addEventListener("abort", stop, { once: true });
  timer = setTimeout(check, 1_000);
}
