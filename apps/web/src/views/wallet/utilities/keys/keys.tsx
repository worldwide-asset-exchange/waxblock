import { PrivateKey } from "@wharfkit/antelope";
import { useRef, useState } from "react";
import { Helmet } from "react-helmet-async";

import Icon from "../../../../app/components/ui/Icon";
import { Trans, useTranslation } from "../../../../app/i18n";

const createKeyPair = () => {
  const privateKey = PrivateKey.generate("K1");

  return {
    public_key: privateKey.toPublic().toString(),
    private_key: privateKey.toString(),
  };
};

const Keys = () => {
  const { t } = useTranslation();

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
    label: string,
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
      setCopyStatus(t("utilities.copyFailed", { label: label.toLowerCase() }));
      return;
    }
    if (request === copyRequestRef.current && input.isConnected) {
      setCopyStatus(t("utilities.copied", { label }));
    }
  };

  return (
    <>
      <Helmet>
        <title>{t("utilities.keyGeneratorWalletWaxExplorer")}</title>
      </Helmet>

      <div className="info-box">
        <Icon name="info" />
        <Trans
          i18nKey="utilities.keyWarning"
          components={{ emphasis: <strong /> }}
        />
      </div>

      <form id="keys" className="forms_type active">
        <div className="field_row1">
          <label htmlFor="generated-public-key">
            {t("utilities.publicKey")}
          </label>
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
              aria-label={t("utilities.copyPublicKey")}
              onClick={() =>
                copyToClipboard(
                  t("common.publicKey"),
                  publicKeyInputRef.current,
                )
              }
            >
              <Icon name="clipboard" />
            </button>
          </div>
        </div>
        <div className="field_row1">
          <label htmlFor="generated-private-key">
            {t("utilities.privateKey")}
          </label>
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
              aria-label={t("utilities.copyPrivateKey")}
              onClick={() =>
                copyToClipboard(
                  t("common.privateKey"),
                  privateKeyInputRef.current,
                )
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
            {t("utilities.keyStorageWarning")}
          </span>
        </div>
        <div className="field_row1">
          <input
            type="button"
            value={t("utilities.generateNewKeys")}
            onClick={() => generateNewKeys()}
          />
        </div>
      </form>
    </>
  );
};

export default Keys;
