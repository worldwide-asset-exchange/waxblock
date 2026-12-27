import { useQuery } from "@tanstack/react-query";
import { use, useState, type FormEvent } from "react";
import { Helmet } from "react-helmet-async";

import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import BlockchainApiManager from "../../../../app/services/blockchainApiManager";
import type { WalletTransaction } from "../../../../app/types/blockchain";
import WalletInput from "../../components/wallet-input";
import { accountError } from "../../use-wallet-form";
import PermissionReview from "../permission-review";

type Contract = { code: string; action: string };

function ContractRow({
  contract,
  index,
  update,
  remove,
  submitted,
}: {
  contract: Contract;
  index: number;
  update: (value: Contract) => void;
  remove: () => void;
  submitted: boolean;
}) {
  const { t } = useTranslation();

  const { code, action } = contract;
  const id = `contract-${index}`;
  const { data: suggestions } = useQuery({
    queryKey: ["linkauth-contracts", code],
    enabled: Boolean(code),
    queryFn: () =>
      BlockchainApiManager.getTableByScope({
        code: "eosio",
        table: "userres",
        lower_bound: code,
        upper_bound: code.padEnd(12, "z"),
        limit: 10,
      }),
    retry: false,
  });
  const { data: abi } = useQuery({
    queryKey: ["linkauth-abi", code],
    enabled: !accountError(code),
    queryFn: () => BlockchainApiManager.getAbi(code),
    retry: false,
  });

  return (
    <div className="field_row_inner del_row">
      <div className="field_col">
        <WalletInput
          label={t("permissions.contractName")}
          id={id}
          required
          error={submitted ? accountError(code) : undefined}
          list={id + "-names"}
          value={code}
          onChange={(event) =>
            update({ code: event.target.value.toLowerCase(), action: "" })
          }
        />
        <datalist id={id + "-names"}>
          {suggestions?.rows?.map((row) => (
            <option key={row.scope} value={row.scope} />
          ))}
        </datalist>
      </div>
      <div className="field_col">
        <label htmlFor={id + "-action"}>
          {t("permissions.contractAction")}
        </label>
        <select
          aria-label={t("permissions.contractAction")}
          className="cars"
          id={id + "-action"}
          required
          value={action}
          onChange={(event) => update({ code, action: event.target.value })}
          aria-invalid={submitted && !action}
          aria-describedby={
            submitted && !action ? id + "-action-error" : undefined
          }
        >
          <option value="">{t("permissions.selectAction")}</option>
          <option value="All">{t("permissions.allActions")}</option>
          {abi?.abi?.actions?.map((item) => (
            <option key={item.name} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
        {submitted && !action && (
          <p className="wallet-error" id={id + "-action-error"} role="alert">
            {t("permissions.chooseAContractAction")}
          </p>
        )}
      </div>
      {index > 0 && (
        <div className="field_col del_col">
          <input
            type="button"
            className="delete_req"
            value={t("permissions.remove")}
            onClick={remove}
          />
        </div>
      )}
    </div>
  );
}

const LinkAuth = () => {
  const { t } = useTranslation();

  const { session, walletAccount } = use(WalletContext);
  const [permission, setPermission] = useState("");
  const [contracts, setContracts] = useState<(Contract & { rowId: string })[]>([
    { rowId: "initial", code: "", action: "" },
  ]);
  const [review, setReview] = useState<WalletTransaction | null>(null);
  const [submitted, setSubmitted] = useState<"linkauth" | "unlinkauth" | null>(
    null,
  );

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name =
      (event.nativeEvent as SubmitEvent).submitter?.id === "unlinkauth"
        ? "unlinkauth"
        : "linkauth";
    setSubmitted(name);
    const invalid = contracts.findIndex(
      ({ code, action }) => accountError(code) || !action,
    );
    if (name === "linkauth" && !permission) {
      event.currentTarget
        .querySelector<HTMLElement>("#link-permission")
        ?.focus();
      return;
    }
    if (invalid !== -1) {
      const suffix = accountError(contracts[invalid].code) ? "" : "-action";
      event.currentTarget
        .querySelector<HTMLElement>(`#contract-${invalid}${suffix}`)
        ?.focus();
      return;
    }
    setReview({
      type: name,
      actions: contracts.map(({ code, action }) => ({
        account: "eosio",
        name,
        data: {
          account: session.actor.toString(),
          code,
          type: action === "All" ? "*" : action,
          ...(name === "linkauth" ? { requirement: permission } : {}),
        },
      })),
    });
  }

  const missingPermission = submitted === "linkauth" && !permission;
  return (
    <>
      <Helmet>
        <title>{t("permissions.linkAuthPermissionsWalletWaxExplorer")}</title>
      </Helmet>
      <form
        id="linkAuth"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
      >
        <div className="field_row1">
          <label htmlFor="link-permission">
            {t("permissions.permissionOnlyNeededForLinking")}
          </label>
          <select
            id="link-permission"
            className="cars"
            value={permission}
            onChange={(event) => setPermission(event.target.value)}
            aria-invalid={missingPermission}
            aria-describedby={missingPermission ? "link-error" : undefined}
          >
            <option value="">{t("permissions.selectPermission")}</option>
            {walletAccount.account?.permissions?.map((item) => (
              <option key={item.perm_name} value={item.perm_name}>
                {item.perm_name}
              </option>
            ))}
          </select>
          {missingPermission && (
            <p role="alert" id="link-error" className="wallet-error">
              {t("permissions.chooseAPermissionToLink")}
            </p>
          )}
        </div>
        {contracts.map((contract, index) => (
          <ContractRow
            key={contract.rowId}
            index={index}
            contract={contract}
            submitted={Boolean(submitted)}
            update={(value) =>
              setContracts(
                contracts.map((row, i) =>
                  i === index ? { ...row, ...value } : row,
                ),
              )
            }
            remove={() => setContracts(contracts.filter((_, i) => i !== index))}
          />
        ))}
        <div className="field_row">
          <input
            type="button"
            className="clone_perm"
            value={t("permissions.addContract")}
            onClick={() =>
              setContracts([
                ...contracts,
                { rowId: crypto.randomUUID(), code: "", action: "" },
              ])
            }
          />
        </div>
        <div className="field_row">
          <input
            type="submit"
            id="linkauth"
            value={t("permissions.reviewLink")}
          />
          <input
            type="submit"
            id="unlinkauth"
            value={t("permissions.reviewUnlink")}
          />
        </div>
      </form>
      {review && (
        <PermissionReview transaction={review} cancel={() => setReview(null)} />
      )}
    </>
  );
};
export default LinkAuth;
