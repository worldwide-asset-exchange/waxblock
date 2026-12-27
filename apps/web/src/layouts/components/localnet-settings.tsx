import { use, useCallback, useEffect, useRef, useState } from "react";
import {
  createSearchParams,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";

import config from "../../app/config";
import {
  WalletContext,
  type WalletContextType,
} from "../../app/contexts/wallet-context";
import { useTranslation } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";
import type { ChainInfo } from "../../app/types/blockchain";

const LocalnetSettings = () => {
  const wallet = use(WalletContext);
  return wallet ? <ExplorerSettings wallet={wallet} /> : null;
};

function ExplorerSettings({ wallet }: { wallet: WalletContextType }) {
  const { t } = useTranslation();

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [settings, setSettings] = useState({
    nodeUrl: searchParams.get("nodeUrl") || "http://localhost:8888", //"http://localhost:8888",
    hyperionUrl: searchParams.get("hyperionUrl") || "",
    symbol: searchParams.get("coreSymbol") || "WAX",
    precision: searchParams.get("corePrecision") || 8,
  });

  const startExplorer = useCallback(async () => {
    config.endpoints.default = settings.nodeUrl;
    if (settings.hyperionUrl) {
      config.endpoints.historyV2[settings.hyperionUrl] = 100;
    }

    config.token_symbol = settings.symbol;
    config.token_precision = Number(settings.precision);

    const chainInfo = (await BlockchainApiManager.getInfo()) as ChainInfo;
    if (chainInfo && chainInfo.chain_id) {
      config.chain_id = chainInfo.chain_id;
    }

    const queryParams: Record<string, string> = {
      nodeUrl: settings.nodeUrl,
      coreSymbol: settings.symbol,
      corePrecision: String(settings.precision),
      hyperionUrl: settings.hyperionUrl,
    };

    Object.keys(queryParams).forEach((key) => {
      if (queryParams[key] === null || queryParams[key] === "") {
        delete queryParams[key];
      }
    });

    wallet.setGlobalQueryParams(queryParams);

    navigate(
      `${location.pathname}?${createSearchParams(queryParams).toString()}`,
    );
  }, [location.pathname, navigate, settings, wallet]);

  const didAutoStartRef = useRef(false);

  useEffect(() => {
    if (didAutoStartRef.current) return;
    if (
      !searchParams.get("nodeUrl") &&
      !searchParams.get("coreSymbol") &&
      !searchParams.get("corePrecision") &&
      !searchParams.get("hyperionUrl")
    ) {
      return;
    }

    didAutoStartRef.current = true;
    void startExplorer();
  }, [searchParams, startExplorer]);

  return (
    <>
      {/*Tabbing Sec*/}
      <div className="mid_sec">
        <div className="form_sec local_setting">
          {/*FormBox 4*/}
          <div className="form_box active">
            <div className="logo_bar">
              <a href="#" className="site_logo">
                <img
                  src="/common/images/wax-block-header-logo.png"
                  alt={t("navigation.waxBlockLogo")}
                />
              </a>
            </div>
            <form>
              <div className="field_row1">
                <label htmlFor="nodeos-url">{t("navigation.nodeosUrl")}</label>
                <input
                  id="nodeos-url"
                  type="text"
                  value={settings.nodeUrl}
                  onChange={(event) =>
                    setSettings({ ...settings, nodeUrl: event.target.value })
                  }
                />
              </div>
              <div className="field_row1">
                <label htmlFor="hyperion-url">
                  {t("navigation.hyperionUrlOptionalHistoryApi")}
                </label>
                <input
                  id="hyperion-url"
                  type="text"
                  placeholder={t("navigation.hyperionUrlPlaceholder")}
                  value={settings.hyperionUrl}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      hyperionUrl: event.target.value,
                    })
                  }
                />
              </div>
              <div className="field_row1">
                <label htmlFor="core-symbol">
                  {t("navigation.coreSymbol")}
                </label>
                <input
                  id="core-symbol"
                  type="text"
                  value={settings.symbol}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      symbol: event.target.value,
                    })
                  }
                />
              </div>
              <div className="field_row1">
                <label htmlFor="core-precision">
                  {t("navigation.corePrecision")}
                </label>
                <input
                  id="core-precision"
                  type="text"
                  value={settings.precision}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      precision: event.target.value,
                    })
                  }
                />
              </div>
              <div className="field_row1 text_center">
                <input
                  type="button"
                  value={t("navigation.startExplorer")}
                  onClick={startExplorer}
                />
              </div>
              {config.chain_id}
            </form>
          </div>
        </div>
      </div>
      {/*Tabbing Sec*/}
    </>
  );
}

export default LocalnetSettings;
