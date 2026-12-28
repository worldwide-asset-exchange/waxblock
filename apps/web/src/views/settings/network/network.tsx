import { Select } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import { useCallback, use, useEffect, useRef, useState } from "react";

import { i18n, translate, useTranslation } from "../../../app/i18n";

import "./network.css";

import config from "../../../app/config";
import { WalletContext } from "../../../app/contexts/wallet-context";
import {
  checkEndpointHealth,
  ensureHealthyEndpoint,
  type EndpointHealth,
} from "../../../app/services/endpointHealth";
import {
  ENDPOINT_CHANGE_EVENT,
  endpointSettings,
  getEndpointLists,
  loadIndex,
  resolveNetworkEndpoints,
  selectEndpoint,
  type EndpointSetting,
} from "../../../app/utilities/network-endpoints";

const EndpointLabel = ({
  endpoint,
  health,
}: {
  endpoint: string;
  health?: EndpointHealth | null;
}) => (
  <span className="endpoint-summary">
    <span className="endpoint-identity">
      <span className="endpoint-name" title={endpoint}>
        {endpoint.replace(/^https?:\/\//, "").replace(/\/+$/, "")}
      </span>
      <span className="endpoint-details">
        {health?.dataSince !== undefined
          ? translate("settings.dataSince", {
              date: new Date(health.dataSince).toLocaleDateString(
                i18n.language,
                { year: "numeric", month: "short", day: "numeric" },
              ),
            })
          : endpoint}
      </span>
    </span>
    <span
      className={
        health?.ping === null
          ? "endpoint-metrics endpoint-unavailable"
          : "endpoint-metrics"
      }
    >
      <span>
        {health === null
          ? "—"
          : !health
            ? translate("settings.checking")
            : health.ping === null
              ? translate("common.unavailable")
              : `${health.ping} ms`}
      </span>
      {health?.coverage && (
        <span
          className={
            health.coverage === "partial"
              ? "endpoint-partial"
              : "endpoint-details"
          }
        >
          {health.coverage === "full"
            ? translate("settings.fullHistory")
            : health.coverage === "partial"
              ? translate("settings.partialHistory")
              : translate("settings.unknownCoverage")}
        </span>
      )}
    </span>
  </span>
);

const EndpointSelector = ({
  setting,
  endpoints,
}: {
  setting: EndpointSetting;
  endpoints: string[];
}) => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const [index, setIndex] = useState(() =>
    loadIndex(setting.storageKey, endpoints),
  );
  const [health, setHealth] = useState<Record<string, EndpointHealth>>({});
  const checkControllerRef = useRef<AbortController | null>(null);
  const checkEndpoints = useCallback(
    async (signal?: AbortSignal) => {
      await Promise.all(
        endpoints.map(async (endpoint) => {
          const result = await checkEndpointHealth(setting.key, endpoint);
          if (!signal?.aborted)
            setHealth((previous) => ({ ...previous, [endpoint]: result }));
        }),
      );
      if (!signal?.aborted) await ensureHealthyEndpoint(setting.key, signal);
    },
    [endpoints, setting],
  );

  useEffect(() => {
    const sync = () => setIndex(loadIndex(setting.storageKey, endpoints));
    window.addEventListener(ENDPOINT_CHANGE_EVENT, sync);
    const controller = new AbortController();
    checkControllerRef.current = controller;
    if (setting.key !== "ipfs")
      void checkEndpoints(controller.signal).catch(() => {});
    return () => {
      controller.abort();
      window.removeEventListener(ENDPOINT_CHANGE_EVENT, sync);
    };
  }, [checkEndpoints, endpoints, setting.key, setting.storageKey]);

  return (
    <div className="field_row">
      <div className="field_col">
        <label
          id={`${setting.key}-label`}
          htmlFor={`${setting.key.toLowerCase()}-endpoint`}
        >
          {t(setting.labelKey)}
        </label>
      </div>
      <div className="field_col">
        <Select.Root
          value={endpoints.length ? index : null}
          modal={false}
          disabled={!endpoints.length}
          onOpenChange={(open) => {
            if (open)
              void checkEndpoints(checkControllerRef.current?.signal).catch(
                () => {},
              );
          }}
          onValueChange={(selected) => {
            if (selected === null) return;
            selectEndpoint(setting.key, endpoints[selected]);
            wallet?.setNetworkEndpoints(resolveNetworkEndpoints());
          }}
        >
          <Select.Trigger
            id={`${setting.key.toLowerCase()}-endpoint`}
            className="endpoint-trigger"
            aria-labelledby={`${setting.key}-label`}
            aria-describedby={`${setting.key}-status`}
          >
            <Select.Value className="endpoint-value">
              {(selected: number | null) =>
                selected !== null && endpoints[selected] ? (
                  <EndpointLabel
                    endpoint={endpoints[selected]}
                    health={
                      health[endpoints[selected]] ??
                      (setting.key === "ipfs" ? null : undefined)
                    }
                  />
                ) : (
                  t("settings.noEndpointsConfigured")
                )
              }
            </Select.Value>
            <Select.Icon>
              <ChevronsUpDown size={16} aria-hidden="true" />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner
              sideOffset={6}
              alignItemWithTrigger={false}
              className="endpoint-positioner"
            >
              <Select.Popup className="endpoint-popup">
                <Select.List>
                  {endpoints.map((endpoint, i) => (
                    <Select.Item
                      key={endpoint}
                      value={i}
                      label={endpoint}
                      className="endpoint-option"
                    >
                      <Select.ItemText className="endpoint-value">
                        <EndpointLabel
                          endpoint={endpoint}
                          health={health[endpoint]}
                        />
                      </Select.ItemText>
                      <Select.ItemIndicator className="endpoint-check">
                        <Check size={16} aria-hidden="true" />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
        <p
          role="status"
          id={`${setting.key}-status`}
          className="endpoint-status"
        >
          {endpoints.length > 0 &&
          endpoints.every((endpoint) => health[endpoint]?.ping === null)
            ? t("settings.noHealthyEndpointsAvailable")
            : health[endpoints[index]]?.ping === null
              ? t("settings.findingAHealthyEndpoint")
              : ""}
        </p>
      </div>
    </div>
  );
};

const Network = () => {
  const { t } = useTranslation();

  const [lists] = useState(getEndpointLists);
  if (config.network_type === "localnet")
    return (
      <div className="form_box active">
        <h1 className="page-heading">
          {t("settings.networkSettingsAreNotAvailableForLocalnet")}
        </h1>
      </div>
    );
  return (
    <div className="form_box active">
      <h1 className="page-heading">{t("settings.networkSettings")}</h1>
      <form>
        {endpointSettings.map((setting) => (
          <EndpointSelector
            key={setting.key}
            setting={setting}
            endpoints={lists[setting.key]}
          />
        ))}
      </form>
    </div>
  );
};

export default Network;
