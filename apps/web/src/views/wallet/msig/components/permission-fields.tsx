import { useTranslation } from "../../../../app/i18n";

type Permission = { actor: string; permission: string };
export default function PermissionFields({
  entry,
  update,
  onBlur,
  required = false,
}: {
  entry: Permission;
  update: (entry: Permission) => void;
  onBlur?: () => void;
  required?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <>
      <div className="field_col autocomplete">
        <input
          type="text"
          name="actor"
          aria-label={t("common.actor")}
          placeholder={t("common.actor")}
          required={required}
          value={entry.actor}
          onChange={(event) =>
            update({ ...entry, actor: event.target.value.toLowerCase() })
          }
          onBlur={onBlur}
        />
      </div>
      <div className="field_col">
        <input
          type="text"
          name="permission"
          aria-label={t("common.permission")}
          placeholder={t("common.permission")}
          required={required}
          value={entry.permission}
          onChange={(event) =>
            update({ ...entry, permission: event.target.value })
          }
          onBlur={onBlur}
        />
      </div>
    </>
  );
}
