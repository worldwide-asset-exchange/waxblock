import { PrivateKey } from "@wharfkit/antelope";
import { useState } from "react";
import { Helmet } from "react-helmet-async";

import { formatPublicKey } from "../../../../app/utilities/keys";
import WalletInput from "../../components/wallet-input";

const FormatKeys = () => {
  const [formData, setFormData] = useState({
    public_key: "",
    private_key: "",
  });

  const [invalid, setInvalid] = useState("");
  const formatKey = (type: "public" | "private") => {
    setInvalid("");
    try {
      switch (type) {
        case "public": {
          const format_key = formatPublicKey(formData.public_key);

          if (format_key)
            setFormData((formData) => ({
              ...formData,
              public_key: format_key,
            }));
          else setInvalid(type);
          break;
        }
        case "private": {
          const private_key = formData.private_key;
          const privateKey = PrivateKey.from(private_key);
          const privateFormatKey = private_key.startsWith("PVT_K1_")
            ? privateKey.toWif()
            : privateKey.toString();

          if (privateFormatKey)
            setFormData((formData) => ({
              ...formData,
              private_key: privateFormatKey,
            }));
          break;
        }
      }
    } catch {
      setInvalid(type);
    }
  };

  return (
    <>
      <Helmet>
        <title>Format Keys | Wallet - WAX Explorer</title>
      </Helmet>

      <form id="format-keys" className="forms_type active">
        <div className="field_row1">
          <WalletInput
            id="format-public"
            label="Public key"
            autoComplete="off"
            error={
              invalid === "public" ? "Enter a valid public key." : undefined
            }
            placeholder="New Public Key (PUB_K1)"
            value={formData.public_key}
            onChange={(event) => {
              setInvalid("");
              setFormData({ ...formData, public_key: event.target.value });
            }}
          />
        </div>
        <div className="field_row1">
          <input
            type="button"
            value="Format public key"
            onClick={() => formatKey("public")}
          />
        </div>
        <div className="field_row1">
          <WalletInput
            id="format-private"
            label="Private key"
            autoComplete="off"
            error={
              invalid === "private" ? "Enter a valid private key." : undefined
            }
            placeholder="New Private Key (PVT_K1)"
            value={formData.private_key}
            onChange={(event) => {
              setInvalid("");
              setFormData({ ...formData, private_key: event.target.value });
            }}
          />
        </div>
        <div className="field_row1">
          <input
            type="button"
            value="Format private key"
            onClick={() => formatKey("private")}
          />
        </div>
      </form>
    </>
  );
};

export default FormatKeys;
