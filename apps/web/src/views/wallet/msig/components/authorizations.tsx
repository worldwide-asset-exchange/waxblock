import { useTranslation } from "../../../../app/i18n";
import BlockchainApiManager from "../../../../app/services/blockchainApiManager";
import PermissionFields from "./permission-fields";

const Authorizations = ({ formData, setFormData, actionIndex }) => {
  const { t } = useTranslation();

  const updateAuthorizations = (update) =>
    setFormData((prev) => ({
      ...prev,
      actions: prev.actions.map((row, i) =>
        i === actionIndex
          ? { ...row, authorization: update(row.authorization ?? []) }
          : row,
      ),
    }));
  const loadRequestedApprovals = async (actionIndex, index) => {
    const actor = formData.actions[actionIndex].authorization[index].actor;
    const permission =
      formData.actions[actionIndex].authorization[index].permission;

    if (!actor || !permission) return;

    const account = await BlockchainApiManager.getAccount(actor);
    if (!account) return;

    for (const accountPermission of account.permissions) {
      if (accountPermission.perm_name !== permission) continue;

      for (const requiredAuthAccount of accountPermission.required_auth
        .accounts) {
        const accountSub = await BlockchainApiManager.getAccount(
          requiredAuthAccount.permission.actor,
        );
        if (!accountSub) return;

        for (const accountSubPermission of accountSub.permissions) {
          if (accountSubPermission.perm_name !== permission) continue;

          for (const requiredAuthAccountSub of accountSubPermission
            .required_auth.accounts) {
            const { actor, permission } = requiredAuthAccountSub.permission;
            const entry = { rowId: crypto.randomUUID(), actor, permission };
            setFormData((prev) =>
              prev.requested.some(
                (row) => row.actor === actor && row.permission === permission,
              )
                ? prev
                : { ...prev, requested: [...prev.requested, entry] },
            );
          }
        }
      }
    }
  };

  return (
    <>
      <span>{t("msig.authorizations")}</span>
      {formData.actions[actionIndex].authorization &&
        formData.actions[actionIndex].authorization.map(
          (authorization, index) => (
            <div className="field_row_inner del_row" key={authorization.rowId}>
              <PermissionFields
                entry={authorization}
                update={(entry) =>
                  updateAuthorizations((rows) =>
                    rows.map((row) =>
                      row.rowId === authorization.rowId ? entry : row,
                    ),
                  )
                }
                onBlur={() => loadRequestedApprovals(actionIndex, index)}
              />
              <div className="field_col del_col">
                <input
                  type="button"
                  className="delete_auth"
                  value={t("common.delete")}
                  onClick={() =>
                    updateAuthorizations((rows) =>
                      rows.filter((row) => row.rowId !== authorization.rowId),
                    )
                  }
                />
              </div>
            </div>
          ),
        )}
      <input
        type="button"
        className="clone_author"
        value={t("msig.addNew")}
        onClick={() => {
          const entry = {
            rowId: crypto.randomUUID(),
            actor: "",
            permission: "",
          };
          updateAuthorizations((rows) => [...rows, entry]);
        }}
      />
    </>
  );
};

export default Authorizations;
