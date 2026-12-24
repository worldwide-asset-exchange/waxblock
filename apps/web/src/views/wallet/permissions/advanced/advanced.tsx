import { use, useState } from "react";
import { Helmet } from "react-helmet-async";

import { WalletContext } from "../../../../app/contexts/wallet-context";
import type {
  ChainAction,
  WalletTransaction,
} from "../../../../app/types/blockchain";
import {
  buildSortedAuthority,
  EditableAuthority,
  normalizePublicKey,
  parseAuthorization,
} from "../../../../app/utilities/authority";
import WalletInput from "../../components/wallet-input";
import { useWalletForm, accountError } from "../../use-wallet-form";
import PermissionReview from "../permission-review";

type AdvancedFormData = {
  current_permission: string;
  permission: string;
  parent: string;
  threshold: string | number;
  authorities: (EditableAuthority & { rowId: string })[];
  authorized_by: string;
};

type PermissionFormProps = {
  formData: AdvancedFormData;
  setFormData: React.Dispatch<React.SetStateAction<AdvancedFormData>>;
};
const Advanced = () => {
  const wallet = use(WalletContext);
  const { session } = wallet;
  const { account } = wallet.walletAccount;
  const [review, setReview] = useState<WalletTransaction | null>(null);
  const [authorityError, setAuthorityError] = useState("");
  const [formData, setFormData] = useState<AdvancedFormData>({
    current_permission: "",
    permission: "",
    parent: "active",
    threshold: 1,
    authorities: [],
    authorized_by: "",
  });

  const buildPermissionFormData = (
    current_permission: string,
  ): AdvancedFormData => {
    const selectedPermission = account?.permissions?.find(
      (permission) => permission.perm_name === current_permission,
    );

    const authorities: (EditableAuthority & { rowId: string })[] = [];
    if (selectedPermission) {
      selectedPermission.required_auth.keys?.forEach((authority) => {
        authorities.push({
          rowId: crypto.randomUUID(),
          type: "key",
          authority: normalizePublicKey(authority.key),
          weight: authority.weight,
        });
      });
      selectedPermission.required_auth.accounts?.forEach((authority) => {
        authorities.push({
          rowId: crypto.randomUUID(),
          type: "account",
          authority:
            authority.permission.actor + "@" + authority.permission.permission,
          weight: authority.weight,
        });
      });
      selectedPermission.required_auth.waits?.forEach((authority) => {
        authorities.push({
          rowId: crypto.randomUUID(),
          type: "wait",
          authority: authority.wait_sec,
          weight: authority.weight,
        });
      });
    }

    return {
      current_permission,
      permission: selectedPermission ? selectedPermission.perm_name : "",
      parent: selectedPermission ? selectedPermission.parent : "active",
      threshold: selectedPermission
        ? selectedPermission.required_auth.threshold
        : 1,
      authorities,
      authorized_by: formData.authorized_by,
    };
  };

  const addAuthority = () => {
    setFormData({
      ...formData,
      authorities: [
        ...formData.authorities,
        { rowId: crypto.randomUUID(), type: "key", authority: "", weight: 1 },
      ],
    });
  };

  const removeAuthority = (index) => {
    setFormData({
      ...formData,
      authorities: formData.authorities.filter(
        (_, authorityIndex) => authorityIndex !== index,
      ),
    });
  };

  const { field, onSubmit } = useWalletForm(
    {
      permission:
        accountError(formData.permission) && "Enter a valid permission name.",
      parent:
        formData.permission === "owner"
          ? formData.parent
            ? "Owner must have no parent."
            : undefined
          : accountError(formData.parent) ||
              formData.parent === formData.permission
            ? "Enter a different, valid parent permission."
            : undefined,
      threshold:
        Number.isInteger(Number(formData.threshold)) &&
        Number(formData.threshold) > 0
          ? undefined
          : "Enter a positive whole number.",
    },
    () => {
      const walletTransaction: WalletTransaction = {
        type: "updateauth",
        actions: [],
      };

      let action: ChainAction;
      try {
        action = {
          account: "eosio",
          name: "updateauth",
          data: {
            account: session ? session.actor.toString() : null,
            permission: formData.permission,
            parent: formData.parent,
            auth: buildSortedAuthority(
              formData.threshold,
              formData.authorities,
            ),
          },
        };

        if (formData.authorized_by.trim() !== "") {
          action.authorization = [parseAuthorization(formData.authorized_by)];
        }
      } catch (error) {
        setAuthorityError(
          error instanceof Error ? error.message : "Invalid authority.",
        );
        return;
      }

      walletTransaction.actions.push(action);

      setReview(walletTransaction);
    },
  );

  const handleDeleteAuth = (permission) => {
    setReview({
      type: "deleteauth",
      actions: [
        {
          account: "eosio",
          name: "deleteauth",
          data: {
            account: session ? session.actor.toString() : null,
            permission: permission,
          },
        },
      ],
    });
  };

  return (
    <>
      <Helmet>
        <title>Advanced Permissions | Wallet - WAX Explorer</title>
      </Helmet>

      <form
        id="advanced"
        className="forms_type active"
        noValidate
        onSubmit={onSubmit}
        onChange={() => setAuthorityError("")}
      >
        <div className="field_row">
          <div className="field_col">
            <label htmlFor="change-permission">Change permission</label>
            <select
              id="change-permission"
              className="cars"
              value={formData.current_permission}
              onChange={(event) =>
                setFormData(buildPermissionFormData(event.target.value))
              }
            >
              <option value="">--New--</option>
              {account?.permissions?.map((permission) => (
                <option key={permission.perm_name} value={permission.perm_name}>
                  {permission.perm_name}
                </option>
              ))}
            </select>
          </div>
          {!["", "owner", "active"].includes(formData.current_permission) ? (
            <>
              <div className="field_col">
                <input
                  type="button"
                  className="delete_pubkey"
                  value={`Review deletion of ${formData.current_permission}`}
                  onClick={() => {
                    handleDeleteAuth(formData.current_permission);
                  }}
                />
              </div>
            </>
          ) : null}
        </div>
        <PermissionFields
          field={field}
          formData={formData}
          setFormData={setFormData}
        />
        <AuthorityFields
          formData={formData}
          setFormData={setFormData}
          removeAuthority={removeAuthority}
        />

        <div className="field_row">
          <input
            type="button"
            className="clone_perm"
            value="Add authority +"
            onClick={() => {
              addAuthority();
            }}
          />
        </div>
        <div className="field_row1">
          {authorityError && (
            <p role="alert" className="wallet-error">
              {authorityError}
            </p>
          )}
          <input type="submit" value="Review permission changes" />
        </div>
      </form>
      {review && (
        <PermissionReview transaction={review} cancel={() => setReview(null)} />
      )}
    </>
  );
};

export default Advanced;

function AuthorityFields({
  formData,
  setFormData,
  removeAuthority,
}: PermissionFormProps & { removeAuthority: (index: number) => void }) {
  return (
    <>
      {formData.authorities.map((authority, index) => (
        <div className="field_row no-space" key={authority.rowId}>
          <div className="field_row_inner del_row1">
            <div className="field_col">
              <div className="field_row">
                <div className="field_col">
                  <label htmlFor={`authority-${index}-type`}>Type</label>
                  <select
                    id={`authority-${index}-type`}
                    className="cars"
                    value={authority.type}
                    onChange={(event) => {
                      setFormData({
                        ...formData,
                        authorities: formData.authorities.map(
                          (authority, authorityIndex) =>
                            authorityIndex === index
                              ? {
                                  ...authority,
                                  type: event.target
                                    .value as EditableAuthority["type"],
                                  authority: "",
                                }
                              : authority,
                        ),
                      });
                    }}
                  >
                    <option value="key">Key</option>
                    <option value="account">Account</option>
                    <option value="wait">Wait secs</option>
                  </select>
                </div>
                {authority.type === "key" ? (
                  <div className="field_col">
                    <label htmlFor={`authority-${index}-public-key`}>
                      Public key
                    </label>
                    <input
                      id={`authority-${index}-public-key`}
                      type="text"
                      value={authority.authority}
                      onChange={(event) => {
                        setFormData({
                          ...formData,
                          authorities: formData.authorities.map(
                            (authority, authorityIndex) =>
                              authorityIndex === index
                                ? {
                                    ...authority,
                                    authority: event.target.value,
                                  }
                                : authority,
                          ),
                        });
                      }}
                    />
                  </div>
                ) : null}
                {authority.type === "account" ? (
                  <div className="field_col">
                    <label htmlFor={`authority-${index}-actor-permission`}>
                      Actor@permission
                    </label>
                    <input
                      id={`authority-${index}-actor-permission`}
                      type="text"
                      value={authority.authority}
                      onChange={(event) => {
                        setFormData({
                          ...formData,
                          authorities: formData.authorities.map(
                            (authority, authorityIndex) =>
                              authorityIndex === index
                                ? {
                                    ...authority,
                                    authority: event.target.value,
                                  }
                                : authority,
                          ),
                        });
                      }}
                    />
                  </div>
                ) : null}
                {authority.type === "wait" ? (
                  <div className="field_col">
                    <label
                      htmlFor={`authority-${index}-time-in-seconds-to-wait`}
                    >
                      Time in seconds to wait
                    </label>
                    <input
                      id={`authority-${index}-time-in-seconds-to-wait`}
                      type="number"
                      value={authority.authority}
                      onChange={(event) => {
                        setFormData({
                          ...formData,
                          authorities: formData.authorities.map(
                            (authority, authorityIndex) =>
                              authorityIndex === index
                                ? {
                                    ...authority,
                                    authority: event.target.value,
                                  }
                                : authority,
                          ),
                        });
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </div>
            <div className="field_col">
              <div className="field_row">
                <div className="field_col">
                  <label htmlFor={`authority-${index}-weight`}>Weight</label>
                  <input
                    id={`authority-${index}-weight`}
                    type="number"
                    value={authority.weight}
                    onChange={(event) => {
                      setFormData({
                        ...formData,
                        authorities: formData.authorities.map(
                          (authority, authorityIndex) =>
                            authorityIndex === index
                              ? {
                                  ...authority,
                                  weight: event.target.value,
                                }
                              : authority,
                        ),
                      });
                    }}
                  />
                </div>
                <div className="field_col del_col">
                  <input
                    type="button"
                    className="delete_pubkey"
                    value="Delete"
                    onClick={() => {
                      removeAuthority(index);
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

function PermissionFields({
  field,
  formData,
  setFormData,
}: PermissionFormProps & { field: ReturnType<typeof useWalletForm>["field"] }) {
  return (
    <div className="field_row no-space">
      <div className="field_col">
        <div className="field_row">
          <div className="field_col">
            <WalletInput
              {...field("permission")}
              label="Permission name"
              type="text"
              value={formData.permission}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  permission: event.target.value,
                })
              }
            />
          </div>
          <div className="field_col">
            <WalletInput
              {...field("parent")}
              label="Parent"
              type="text"
              value={formData.parent}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  parent: event.target.value,
                })
              }
            />
          </div>
        </div>
      </div>
      <div className="field_col">
        <div className="field_row">
          <div className="field_col">
            <WalletInput
              {...field("threshold")}
              label="Threshold"
              type="number"
              value={formData.threshold}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  threshold: event.target.value,
                })
              }
            />
          </div>
          <div className="field_col">
            <WalletInput
              {...field("authorized_by")}
              label="Authorized by (optional)"
              type="text"
              value={formData.authorized_by}
              onChange={(event) =>
                setFormData({
                  ...formData,
                  authorized_by: event.target.value,
                })
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
