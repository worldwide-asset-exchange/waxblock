import { useState, type FormEvent } from "react";
import { Helmet } from "react-helmet-async";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";

import { useTranslation } from "../../app/i18n";
import ProposalResults from "./proposal-results";
import { isName } from "./proposals";

type Status = "current" | "executed" | "cancelled";

function explorerPath(status: Status, scope: string, name: string) {
  const params = new URLSearchParams();
  if (status !== "current") params.set("status", status);
  if (name) params.set("name", name);
  return (
    "/msig" +
    (scope ? "/" + encodeURIComponent(scope) : "") +
    (params.size ? "?" + params : "")
  );
}

export default function Explorer() {
  const { t } = useTranslation();
  const { scope = "" } = useParams();
  const [search] = useSearchParams();
  const name = search.get("name") ?? "";
  const selected = search.get("status");
  const status =
    selected === "executed" || selected === "cancelled" ? selected : "current";
  const invalid =
    (scope !== "" && !isName(scope)) || (name !== "" && !isName(name));
  if (status === "current" && scope && name && !invalid)
    return <Navigate replace to={"/msig/" + scope + "/" + name} />;
  return (
    <section className="cont_sec chain-summary msig-panel">
      <Helmet>
        <title>{t("msig.msigBlockWaxExplorer")}</title>
      </Helmet>
      <div className="chain-heading">
        <h1>{t("navigation.msigExplorer")}</h1>
        {(scope || name) && (
          <Link to={explorerPath(status, "", "")}>
            {t("msig.allProposers")}
          </Link>
        )}
      </div>
      <nav className="msig-views" aria-label={t("common.status")}>
        {(["current", "executed", "cancelled"] as const).map((view) => (
          <Link
            key={view}
            aria-current={status === view ? "page" : undefined}
            to={explorerPath(view, scope, name)}
          >
            {t(`msig.${view}`)}
          </Link>
        ))}
      </nav>
      <p>
        {status === "current" ? t("msig.coverage") : t("msig.historyCoverage")}
      </p>
      <Search
        key={scope + "/" + name}
        scope={scope}
        name={name}
        status={status}
        initialInvalid={invalid}
      />
      {!invalid && (
        <ProposalResults scope={scope} name={name} status={status} />
      )}
    </section>
  );
}

function Search({
  scope,
  name,
  status,
  initialInvalid,
}: {
  scope: string;
  name: string;
  status: Status;
  initialInvalid: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [invalid, setInvalid] = useState(initialInvalid);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const proposer = String(fields.get("proposer")).trim().toLowerCase();
    const proposal = String(fields.get("proposal")).trim().toLowerCase();
    if ((proposer && !isName(proposer)) || (proposal && !isName(proposal))) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    void navigate(explorerPath(status, proposer, proposal));
  }
  return (
    <form
      onSubmit={submit}
      role="search"
      aria-label={t("navigation.msigExplorer")}
    >
      <div className="msig-fields">
        <label>
          {t("common.proposer")}
          <input
            name="proposer"
            defaultValue={scope}
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <label>
          {t("msig.proposalName")}
          <input
            name="proposal"
            defaultValue={name}
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <button className="chain-button" type="submit">
          {t("common.search")}
        </button>
      </div>
      <p>
        {status === "current" ? t("msig.searchHint") : t("msig.historyHint")}
      </p>
      {invalid && <p role="alert">{t("msig.invalidName")}</p>}
    </form>
  );
}
