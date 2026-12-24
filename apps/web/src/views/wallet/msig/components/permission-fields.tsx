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
  return (
    <>
      <div className="field_col autocomplete">
        <input
          type="text"
          name="actor"
          aria-label="Actor"
          placeholder="Actor"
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
          aria-label="Permission"
          placeholder="Permission"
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
