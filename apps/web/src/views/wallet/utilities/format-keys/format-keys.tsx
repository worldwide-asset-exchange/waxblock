import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { PrivateKey } from "@wharfkit/antelope";
import { formatPublicKey } from "../../../../app/utilities/keys";

const FormatKeys = () => {
  const [formData, setFormData] = useState({
    public_key: "",
    private_key: "",
  });

  const formatkeys = async (type) => {
    switch (type) {
      case "public": {
        const format_key = formatPublicKey(formData.public_key);

        if (format_key)
          setFormData((formData) => ({
            ...formData,
            public_key: format_key,
          }));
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
      default:
        break;
    }
  };

  return (
    <>
      <Helmet>
        <title>Format Keys | Wallet - WAX Explorer</title>
      </Helmet>

      <form id="format-keys" className="forms_type active">
        <div className="field_row1">
          <label>Public Key (PUB_K1) to Old Format:</label>
          <input
            type="text"
            placeholder="New Public Key (PUB_K1)"
            value={formData.public_key}
            onChange={(event) =>
              setFormData({ ...formData, public_key: event.target.value })
            }
          />
        </div>
        <div className="field_row1">
          <input
            type="button"
            defaultValue="Format"
            onClick={() => formatkeys("public")}
          />
        </div>
        <div className="field_row1">
          <label>Private Key (PVT_K1) to Old Format:</label>
          <input
            type="text"
            placeholder="New Private Key (PVT_K1)"
            value={formData.private_key}
            onChange={(event) =>
              setFormData({ ...formData, private_key: event.target.value })
            }
          />
        </div>
        <div className="field_row1">
          <input
            type="button"
            defaultValue="Format"
            onClick={() => formatkeys("private")}
          />
        </div>
        {/* <div className="field_row1">
            <label>Mnemonic to Private Key:</label>
            <input type="text" placeholder="New Private Key (PVT_K1)" />
          </div>
          <div className="field_row1">
            <input
              type="button"
              defaultValue="Format"
              onClick={() => formatkeys()}
            />
          </div> */}
      </form>
    </>
  );
};

export default FormatKeys;
