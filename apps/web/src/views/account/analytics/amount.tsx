import { Popover } from "@base-ui/react/popover";

import config from "../../../app/config";
import { formatUnits } from "./format";

export default function Amount({
  units,
  signed = false,
  symbol = false,
}: {
  units: bigint;
  signed?: boolean;
  symbol?: boolean;
}) {
  const value = formatUnits(units, signed);
  const exact = formatUnits(units, signed, true);
  const label = value + (symbol ? " " + config.token_symbol : "");
  if (value === exact)
    return (
      <bdi className="analytics-amount" dir="ltr">
        {label}
      </bdi>
    );
  const full = exact + " " + config.token_symbol;
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        className="analytics-amount"
        openOnHover
        aria-description={full}
      >
        <bdi dir="ltr">{label}</bdi>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="wb-tooltip-positioner" sideOffset={6}>
          <Popover.Popup className="wb-tooltip" aria-label={full}>
            <bdi dir="ltr">{full}</bdi>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
