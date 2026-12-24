import { useQuery } from "@tanstack/react-query";
import { addDays, format } from "date-fns";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";

import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import BlockchainApiManager from "../../../app/services/blockchainApiManager";
import { serializeProposalActions } from "../../../app/utilities/multisig";
import { convertToBoolean } from "../../../app/utilities/utility";
import Actions from "./components/actions";
import RequestedApprovals from "./components/requested-approvals";

const parseRefBlock = (block_id) => {
  const block_num = block_id.substring(0, 8);
  const block_prefix = block_id.substring(16, 16 + 8);

  const ref_block_num = parseInt(block_num, 16);
  let str = "";
  for (let i = 0; i < block_prefix.length; i = i + 2) {
    const mid = block_prefix
      .substring(i, i + 2)
      .split("")
      .reverse()
      .join("");
    str += mid;
  }
  str = str.split("").reverse().join("");
  const ref_block_prefix = parseInt(str, 16);
  return {
    ref_block_prefix: ref_block_prefix,
    ref_block_num: ref_block_num & 0xffff,
  };
};

function generateProposalName(length) {
  const characters = "abcdefghijklmnopqrstuvwxyz";
  let result = "";
  const charactersLength = characters.length;
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
  }

  return result;
}
const Msig = () => {
  const wallet = use(WalletContext);
  const { transactionAlert, setTransactionAlert } = wallet;
  const requestedApprovalsDialogRef = useRef<HTMLDialogElement>(null);
  const [requestedApprovalsError, setRequestedApprovalsError] = useState("");
  const { session, multisig } = wallet;
  const sessionActor = session?.actor?.toString() ?? "";

  const { formData, setFormData } = useMultisigDraft(multisig);
  const { data: chaininfo } = useQuery({
    queryKey: [`chaininfo`, formData.settings.expiration],
    queryFn: () => BlockchainApiManager.getInfo(),
  });

  const chainRefBlock = useMemo(() => {
    if (!chaininfo?.last_irreversible_block_id) return null;
    return parseRefBlock(chaininfo.last_irreversible_block_id);
  }, [chaininfo]);

  const proposeMsig = async () => {
    if (
      formData.requested.length === 0 ||
      formData.requested.some(
        ({ actor, permission }) => !actor.trim() || !permission.trim(),
      )
    ) {
      setRequestedApprovalsError(
        "Actor and permission are required for every requested approval.",
      );
      if (!requestedApprovalsDialogRef.current?.open) {
        requestedApprovalsDialogRef.current?.showModal();
      }
      return;
    }

    setRequestedApprovalsError("");

    try {
      //Latest addition to handle boolean issue start
      formData.actions.forEach((action) => {
        if (action.actionStruct) {
          action.actionStruct.fields.forEach((field) => {
            const input = action.data[field.name];
            let value;
            try {
              value =
                typeof input === "string" &&
                /^-?\d+$/.test(input) &&
                !Number.isSafeInteger(Number(input))
                  ? input
                  : JSON.parse(input);
            } catch {
              value = input;
            }

            if (field.type === "bool") {
              value = convertToBoolean(input);
            }

            action.data[field.name] = typeof value !== "undefined" ? value : "";
          });
        }
      });
      //Latest addition to handle boolean issue end

      const serialized_actions = await serializeProposalActions(
        formData.actions.map(({ account, name, data, authorization }) => ({
          account,
          name,
          data,
          authorization: authorization?.map(({ actor, permission }) => ({
            actor,
            permission,
          })),
        })),
        config.endpoints.default,
      );

      wallet.submitTransaction({
        actions: [
          {
            account: "eosio.msig",
            name: "propose",
            data: {
              proposer: formData.proposer || sessionActor,
              proposal_name: formData.proposal_name,
              requested: formData.requested.map(({ actor, permission }) => ({
                actor,
                permission,
              })),
              trx: {
                actions: serialized_actions,
                delay_sec: Number(formData.settings.delay_sec),
                expiration: formData.settings.expiration,
                max_cpu_usage_ms: Number(formData.settings.max_cpu_usage_ms),
                max_net_usage_words: Number(
                  formData.settings.max_net_usage_words,
                ),
                ref_block_num:
                  formData.settings.ref_block_num ||
                  chainRefBlock?.ref_block_num ||
                  "",
                ref_block_prefix:
                  formData.settings.ref_block_prefix ||
                  chainRefBlock?.ref_block_prefix ||
                  "",
                context_free_actions: [],
                transaction_extensions: [],
              },
            },
          },
        ],
      });
    } catch (err) {
      setTransactionAlert({
        type: "error",
        message: err.message,
      });
    }
  };

  const submitted = transactionAlert?.walletTransaction?.actions[0];
  return (
    <>
      <Helmet>
        <title>MSIG | Wallet - WAX Explorer</title>
      </Helmet>

      <div className="form_box msig_form active">
        <h2>MSIG Propose</h2>
        <form>
          <Actions formData={formData} setFormData={setFormData} />

          <h2>Proposal Info</h2>
          <div className="field_row1">
            <label htmlFor="proposer">Proposer</label>
            <input
              id="proposer"
              type="text"
              value={formData.proposer || sessionActor}
              onChange={(event) =>
                setFormData((formData) => ({
                  ...formData,
                  proposer: event.target.value,
                }))
              }
            />
          </div>
          <div className="field_row1">
            <label htmlFor="proposal-name">Proposal Name</label>
            <input
              id="proposal-name"
              type="text"
              value={formData.proposal_name}
              onChange={(event) =>
                setFormData((formData) => ({
                  ...formData,
                  proposal_name: event.target.value,
                }))
              }
            />
          </div>
          <RequestedApprovals formData={formData} setFormData={setFormData} />
          {requestedApprovalsError ? (
            <p id="requested-approvals-error" className="alert" role="alert">
              {requestedApprovalsError}
            </p>
          ) : null}
          <dialog
            ref={requestedApprovalsDialogRef}
            className="msig_validation_dialog"
            aria-labelledby="msig-validation-title"
            aria-describedby="msig-validation-message"
          >
            <h2 id="msig-validation-title">Missing approval details</h2>
            <p id="msig-validation-message">
              Actor and permission are required for every requested approval.
            </p>
            <input
              type="button"
              value="Review fields"
              onClick={() => {
                requestedApprovalsDialogRef.current?.close();
                Array.from(
                  document.querySelectorAll<HTMLInputElement>(
                    ".req_appr input[name='actor'], .req_appr input[name='permission']",
                  ),
                )
                  .find((input) => !input.value.trim())
                  ?.focus();
              }}
            />
          </dialog>

          <TransactionSettings
            formData={formData}
            setFormData={setFormData}
            chainRefBlock={chainRefBlock}
          />

          <div className="field_row1">
            <input type="button" value="PROPOSE" onClick={proposeMsig} />
          </div>
        </form>

        {transactionAlert?.type === "success" &&
        submitted?.account === "eosio.msig" &&
        submitted.name === "propose" &&
        typeof submitted.data?.proposer === "string" &&
        typeof submitted.data.proposal_name === "string" ? (
          <>
            <div className="alert alert-success active">
              <p>
                Your new MSIG is successfully created, open{" "}
                <a
                  href={`/msig/${submitted.data.proposer}/${submitted.data.proposal_name}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: "underline" }}
                >
                  {submitted.data.proposal_name}
                </a>
              </p>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
};

export default Msig;

function TransactionSettings({ formData, setFormData, chainRefBlock }) {
  return (
    <>
      <div className="field_row1 short_space">
        <label>
          Transaction Settings
          <input
            type="button"
            className="side_btn toggle_settings"
            value={`${formData.settings.enabled ? "Hide" : "Show"}`}
            onClick={() => {
              setFormData((prev) => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  enabled: !prev.settings.enabled,
                },
              }));
            }}
          />
        </label>
      </div>
      {formData.settings.enabled ? (
        <div className="trans_set" id="trans_set" style={{ display: "block" }}>
          <div className="field_row1">
            <label htmlFor="max_net_usage_words">max_net_usage_words</label>
            <input
              id="max_net_usage_words"
              type="text"
              value={formData.settings.max_net_usage_words}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  settings: {
                    ...formData.settings,
                    max_net_usage_words: event.target.value,
                  },
                })
              }
            />
          </div>
          <div className="field_row1">
            <label htmlFor="max_cpu_usage_ms">max_cpu_usage_ms</label>
            <input
              id="max_cpu_usage_ms"
              type="text"
              value={formData.settings.max_cpu_usage_ms}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  settings: {
                    ...formData.settings,
                    max_cpu_usage_ms: event.target.value,
                  },
                })
              }
            />
          </div>
          <div className="field_row1">
            <label htmlFor="delay_sec">delay_sec</label>
            <input
              id="delay_sec"
              type="text"
              value={formData.settings.delay_sec}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  settings: {
                    ...formData.settings,
                    delay_sec: event.target.value,
                  },
                })
              }
            />
          </div>
          <div className="field_row1">
            <label htmlFor="expiration">expiration</label>
            <input
              id="expiration"
              type="text"
              value={formData.settings.expiration}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  settings: {
                    ...formData.settings,
                    expiration: event.target.value,
                  },
                })
              }
            />
          </div>
          <div className="field_row1">
            <label htmlFor="ref_block_num">ref_block_num</label>
            <input
              id="ref_block_num"
              type="text"
              value={
                formData.settings.ref_block_num ||
                chainRefBlock?.ref_block_num ||
                ""
              }
              onChange={(event) =>
                setFormData({
                  ...formData,
                  settings: {
                    ...formData.settings,
                    ref_block_num: event.target.value,
                  },
                })
              }
            />
          </div>
          <div className="field_row1">
            <label htmlFor="ref_block_prefix">ref_block_prefix</label>
            <input
              id="ref_block_prefix"
              type="text"
              value={
                formData.settings.ref_block_prefix ||
                chainRefBlock?.ref_block_prefix ||
                ""
              }
              onChange={(event) =>
                setFormData({
                  ...formData,
                  settings: {
                    ...formData.settings,
                    ref_block_prefix: event.target.value,
                  },
                })
              }
            />
          </div>
          <div className="field_row1">
            <label htmlFor="context_free_actions">context_free_actions</label>
            <input
              id="context_free_actions"
              type="text"
              value={formData.settings.context_free_actions}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  settings: {
                    ...formData.settings,
                    context_free_actions: event.target.value,
                  },
                })
              }
            />
          </div>
          <div className="field_row1">
            <label htmlFor="transaction_extensions">
              transaction_extensions
            </label>
            <input
              id="transaction_extensions"
              type="text"
              value={formData.settings.transaction_extensions}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  settings: {
                    ...formData.settings,
                    transaction_extensions: event.target.value,
                  },
                })
              }
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function useMultisigDraft(multisig) {
  const [formData, setFormData] = useState(() => ({
    proposer: "",
    proposal_name: generateProposalName(6),
    requested: [{ rowId: "initial", actor: "", permission: "" }],
    actions: [
      // {
      //   account: "",
      //   name: "",
      //   authorization: [{ actor: "", permission: "" }],
      //   data: {},
      // },
    ],
    settings: {
      enabled: false, //Toggle show hide
      delay_sec: "0",
      expiration: format(addDays(new Date(), 7), "yyyy-MM-dd'T'HH:mm:ss"),
      max_cpu_usage_ms: "0",
      max_net_usage_words: "0",
      ref_block_num: "",
      ref_block_prefix: "",
      context_free_actions: "",
      transaction_extensions: "",
    },
  }));
  const populatedFromMultisigRef = useRef(false);

  useEffect(() => {
    if (
      !multisig.mode ||
      !multisig.walletTransaction ||
      populatedFromMultisigRef.current
    ) {
      return;
    }

    const timeoutTimer = setTimeout(() => {
      populatedFromMultisigRef.current = true;
      const walletTransaction = multisig.walletTransaction;

      setFormData((formData) => {
        const requested = formData.requested.map((entry) => ({ ...entry }));

        walletTransaction.requested_approvals?.forEach(
          (requested_approval, index) => {
            const entry = {
              rowId: "approval-" + index,
              actor: requested_approval.level.actor,
              permission: requested_approval.level.permission,
            };

            if (requested[index]) {
              requested[index] = entry;
            } else {
              requested.push(entry);
            }
          },
        );

        return {
          ...formData,
          requested,
          actions: [
            ...formData.actions,
            ...walletTransaction.actions.map((action, i) => ({
              ...action,
              rowId: "action-" + i,
              authorization: action.authorization?.map((auth, j) => ({
                ...auth,
                rowId: "auth-" + j,
              })),
            })),
          ],
        };
      });
    }, 500);

    return () => {
      clearTimeout(timeoutTimer);
    };
  }, [multisig.mode, multisig.walletTransaction]);

  return { formData, setFormData };
}
