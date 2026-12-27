import { Bytes } from "@wharfkit/antelope";
import { use, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";

import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import type { WalletTransaction } from "../../../../app/types/blockchain";
import { packContractAbi } from "./contract-abi";

const UploadContract = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session } = wallet;

  const wasmFileRef = useRef<HTMLInputElement>(null);
  const abiFileRef = useRef<HTMLInputElement>(null);

  const [reading, setReading] = useState(false);
  const uploadContract = async () => {
    if (reading) return;
    const walletTransaction: WalletTransaction = {
      type: "uploadContract",
      actions: [],
    };
    const account = session?.actor.toString() ?? "";
    const wasmFile = wasmFileRef.current?.files?.[0];
    const abiFile = abiFileRef.current?.files?.[0];

    if (!wasmFile && !abiFile) {
      wallet.setTransactionAlert({
        type: "error",
        message: t("utilities.selectContractFile"),
      });
      wasmFileRef.current?.focus();
      return;
    }
    setReading(true);
    try {
      if (wasmFile) {
        const code = Bytes.from(
          new Uint8Array(await wasmFile.arrayBuffer()),
        ).hexString.toUpperCase();
        walletTransaction.actions.push({
          account: "eosio",
          name: "setcode",
          data: { account, code, vmtype: 0, vmversion: 0 },
        });
      }
      if (abiFile) {
        const abiText = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsText(abiFile);
        });
        walletTransaction.actions.push({
          account: "eosio",
          name: "setabi",
          data: { account, abi: packContractAbi(abiText) },
        });
      }
    } catch (error) {
      wallet.setTransactionAlert({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : t("utilities.unableToReadContractFiles"),
      });
      return;
    } finally {
      setReading(false);
    }

    wallet.submitTransaction(walletTransaction);
  };

  return (
    <>
      <Helmet>
        <title>{t("utilities.uploadContractWalletWaxExplorer")}</title>
      </Helmet>

      <form id="upload-contract" className="forms_type active">
        <div className="field_row1">
          <label htmlFor="wasm_file">WASM</label>
          <input
            type="file"
            id="wasm_file"
            name="wasm_file"
            ref={wasmFileRef}
          />
        </div>
        <div className="field_row1">
          <label htmlFor="abi_file">ABI</label>
          <input type="file" id="abi_file" name="abi_file" ref={abiFileRef} />
        </div>
        <div className="field_row1">
          <input
            type="button"
            value={
              reading ? t("utilities.readingFiles") : t("utilities.upload")
            }
            disabled={reading}
            onClick={uploadContract}
          />
        </div>
      </form>
    </>
  );
};

export default UploadContract;
