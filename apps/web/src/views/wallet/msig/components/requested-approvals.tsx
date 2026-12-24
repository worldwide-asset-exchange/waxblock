import PermissionFields from "./permission-fields";

const RequestedApprovals = ({ formData, setFormData }) => {
  const addRequested = () => {
    const entry = {
      rowId: crypto.randomUUID(),
      actor: "",
      permission: "",
    };
    setFormData((prev) => ({ ...prev, requested: [...prev.requested, entry] }));
  };

  const removeRequested = (index) => {
    setFormData((prev) => ({
      ...prev,
      requested: prev.requested.filter((_, i) => i !== index),
    }));
  };

  return (
    <>
      <div className="field_row req_appr">
        <span>Request Approvals</span>
        {formData.requested &&
          formData.requested.map((requested, index) => (
            <div className="field_row_inner del_row" key={requested.rowId}>
              <PermissionFields
                entry={requested}
                required
                update={(entry) =>
                  setFormData((prev) => ({
                    ...prev,
                    requested: prev.requested.map((row) =>
                      row.rowId === requested.rowId ? entry : row,
                    ),
                  }))
                }
              />
              <div className="field_col del_col">
                <input
                  type="button"
                  className="delete_req"
                  value="Delete"
                  onClick={() => removeRequested(index)}
                />
              </div>
            </div>
          ))}
        <input
          type="button"
          className="clone_req"
          value="Add NEW +"
          onClick={addRequested}
        />
      </div>
    </>
  );
};

export default RequestedApprovals;
