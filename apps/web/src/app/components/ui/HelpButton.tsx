import { Popover } from "@base-ui/react/popover";
import { useId, type ReactNode } from "react";

import Icon from "./Icon";

type HelpButtonProps = {
  label: string;
  description: string;
  descriptionId?: string;
  children?: ReactNode;
};

export default function HelpButton({
  label,
  description,
  descriptionId,
  children,
}: HelpButtonProps) {
  const id = useId();
  return (
    <Popover.Root>
      <span hidden id={descriptionId ?? id}>
        {description}
      </span>
      <Popover.Trigger
        className="help_button"
        aria-label={label}
        aria-describedby={descriptionId ?? id}
        openOnHover
      >
        {children ?? <Icon name="info" />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="wb-tooltip-positioner" sideOffset={6}>
          <Popover.Popup className="wb-tooltip" aria-label={label}>
            {description}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
