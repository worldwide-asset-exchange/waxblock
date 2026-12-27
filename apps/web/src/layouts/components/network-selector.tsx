import { Popover } from "@base-ui/react/popover";
import type { RefObject } from "react";

import Icon from "../../app/components/ui/Icon";
import config from "../../app/config";
import { translate, useTranslation } from "../../app/i18n";

const NetworkOptionList = () => (
  <ul className="network_list">
    <li>
      <a
        href="https://waxblock.io"
        target="_blank"
        rel="noopener noreferrer"
        className={config.network_type === "mainnet" ? "active" : ""}
      >
        <div className="network_info">
          <img src="/common/images/wax_icon.png" alt="" />
          <h4>{translate("navigation.waxMainnet")}</h4>
        </div>
        {config.network_type === "mainnet" && (
          <span className="check_icon">
            <Icon name="check" />
          </span>
        )}
      </a>
    </li>
    <li>
      <a
        href="https://testnet.waxblock.io"
        target="_blank"
        rel="noopener noreferrer"
        className={config.network_type === "testnet" ? "active" : ""}
      >
        <div className="network_info">
          <img src="/common/images/wax_icon.png" alt="" />
          <h4>{translate("navigation.waxTestnet")}</h4>
        </div>
        {config.network_type === "testnet" && (
          <span className="check_icon">
            <Icon name="check" />
          </span>
        )}
      </a>
    </li>
    <li>
      <a
        href="https://local.waxblock.io"
        target="_blank"
        rel="noopener noreferrer"
        className={config.network_type === "localnet" ? "active" : ""}
      >
        <div className="network_info">
          <img src="/common/images/wax_icon.png" alt="" />
          <h4>{translate("navigation.localTestnet")}</h4>
        </div>
        {config.network_type === "localnet" && (
          <span className="check_icon">
            <Icon name="check" />
          </span>
        )}
      </a>
    </li>
  </ul>
);

type NetworkSelectorProps = {
  className?: string;
  id?: string;
  portalContainer?: RefObject<HTMLDialogElement | null>;
  side?: "bottom" | "top";
};

const NetworkSelector = ({
  className = "",
  id = "network_selector",
  portalContainer,
  side = "bottom",
}: NetworkSelectorProps) => {
  const { t } = useTranslation();

  const activeNetwork =
    config.network_type === "mainnet"
      ? t("navigation.waxMainnet")
      : config.network_type === "localnet"
        ? t("navigation.localTestnet")
        : t("navigation.waxTestnet");

  const popup = (
    <Popover.Positioner
      side={side}
      sideOffset={8}
      className="network-positioner"
    >
      <Popover.Popup className="network_detail">
        <NetworkOptionList />
      </Popover.Popup>
    </Popover.Positioner>
  );

  return (
    <Popover.Root>
      <div className={`network_box ${className}`}>
        <Popover.Trigger className="network" id={id}>
          <img
            src="/common/images/wax_icon.png"
            alt=""
            className="network_icon"
          />
          {activeNetwork}
        </Popover.Trigger>
        <Popover.Portal container={portalContainer}>{popup}</Popover.Portal>
      </div>
    </Popover.Root>
  );
};

export default NetworkSelector;
