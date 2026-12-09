import { useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import Icon from "../../../../app/components/ui/Icon";
import { PrivateKey } from "@wharfkit/antelope";

const createKeyPair = () => {
  const privateKey = PrivateKey.generate("K1");

  return {
    public_key: privateKey.toPublic().toString(),
    private_key: privateKey.toString(),
  };
};

const Keys = () => {
  const [formData, setFormData] = useState(createKeyPair);
  const [copyStatus, setCopyStatus] = useState("");
  const copyRequest = useRef(0);

  const generateNewKeys = () => {
    copyRequest.current++;
    setCopyStatus("");
    setFormData(createKeyPair());
  };

  const copyToClipboard = async (key: keyof typeof formData) => {
    const request = ++copyRequest.current;
    setCopyStatus("");

    const label = key === "public_key" ? "Public key" : "Private key";
    let message: string;
    try {
      await navigator.clipboard.writeText(formData[key]);
      message = `${label} copied.`;
    } catch {
      message = `Could not copy the ${label.toLowerCase()}. Select and copy it manually.`;
    }
    if (request === copyRequest.current) setCopyStatus(message);
  };

  return (
    <>
      <Helmet>
        <title>Key Generator | Wallet - WAX Explorer</title>
      </Helmet>

      <div className="info-box">
        <Icon name="info" />
        This tool generates a new pair of public and private keys. These keys
        are generated locally in your browser and are <strong>not</strong>{" "}
        automatically linked to any account. To use them, you must manually
        assign them to an account.
      </div>

      <form id="keys" className="forms_type active">
        <div className="field_row1">
          <label>Public Key:</label>
          <div className="clipboard">
            <input type="text" value={formData.public_key} readOnly />
            <button
              className="copy_btn"
              type="button"
              aria-label="Copy public key"
              onClick={() => copyToClipboard("public_key")}
            >
              <Icon name="clipboard" />
            </button>
          </div>
        </div>
        <div className="field_row1">
          <label>Private Key:</label>
          <div className="clipboard">
            <input type="text" value={formData.private_key} readOnly />
            <button
              className="copy_btn"
              type="button"
              aria-label="Copy private key"
              onClick={() => copyToClipboard("private_key")}
            >
              <Icon name="clipboard" />
            </button>
          </div>
        </div>
        <div className="field_row1">
          <div role="status">{copyStatus}</div>
          <span className="alert">
            <Icon name="alert" />
            Please save and safely store your private keys.
          </span>
        </div>
        <div className="field_row1">
          <input
            type="button"
            defaultValue="Generate New Keys"
            onClick={() => generateNewKeys()}
          />
        </div>
      </form>
    </>
  );
};

export default Keys;
