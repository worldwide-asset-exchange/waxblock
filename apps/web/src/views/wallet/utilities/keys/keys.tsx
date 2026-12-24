import { PrivateKey } from "@wharfkit/antelope";
import { useRef, useState } from "react";
import { Helmet } from "react-helmet-async";

import Icon from "../../../../app/components/ui/Icon";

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
  const copyRequestRef = useRef(0);
  const publicKeyInputRef = useRef<HTMLInputElement>(null);
  const privateKeyInputRef = useRef<HTMLInputElement>(null);

  const generateNewKeys = () => {
    copyRequestRef.current++;
    setCopyStatus("");
    setFormData(createKeyPair());
  };

  const copyToClipboard = async (
    label: "Public key" | "Private key",
    input: HTMLInputElement | null,
  ) => {
    if (!input) return;
    const request = ++copyRequestRef.current;
    setCopyStatus("");

    try {
      await navigator.clipboard.writeText(input.value);
    } catch {
      if (request !== copyRequestRef.current || !input.isConnected) return;
      input.focus();
      input.select();
      setCopyStatus(
        `Could not copy the ${label.toLowerCase()}. Copy the selected key manually.`,
      );
      return;
    }
    if (request === copyRequestRef.current && input.isConnected) {
      setCopyStatus(`${label} copied.`);
    }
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
          <label htmlFor="generated-public-key">Public Key:</label>
          <div className="clipboard">
            <input
              id="generated-public-key"
              ref={publicKeyInputRef}
              type="text"
              value={formData.public_key}
              readOnly
            />
            <button
              className="copy_btn"
              type="button"
              aria-label="Copy public key"
              onClick={() =>
                copyToClipboard("Public key", publicKeyInputRef.current)
              }
            >
              <Icon name="clipboard" />
            </button>
          </div>
        </div>
        <div className="field_row1">
          <label htmlFor="generated-private-key">Private Key:</label>
          <div className="clipboard">
            <input
              id="generated-private-key"
              ref={privateKeyInputRef}
              type="text"
              value={formData.private_key}
              readOnly
            />
            <button
              className="copy_btn"
              type="button"
              aria-label="Copy private key"
              onClick={() =>
                copyToClipboard("Private key", privateKeyInputRef.current)
              }
            >
              <Icon name="clipboard" />
            </button>
          </div>
        </div>
        <div className="field_row1">
          <p role="status">{copyStatus}</p>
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
