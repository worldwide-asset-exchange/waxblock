import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { useId, type ReactElement, type ReactNode } from "react";

type TooltipProps = {
  content: ReactNode;
  children: ReactNode;
};

const Tooltip = ({ content, children }: TooltipProps) => {
  const id = useId();

  return (
    <BaseTooltip.Provider>
      <BaseTooltip.Root>
        <BaseTooltip.Trigger
          aria-describedby={id}
          render={children as ReactElement}
        />
        <BaseTooltip.Portal keepMounted>
          <BaseTooltip.Positioner
            className="wb-tooltip-positioner"
            sideOffset={6}
          >
            <BaseTooltip.Popup id={id} role="tooltip" className="wb-tooltip">
              {content}
            </BaseTooltip.Popup>
          </BaseTooltip.Positioner>
        </BaseTooltip.Portal>
      </BaseTooltip.Root>
    </BaseTooltip.Provider>
  );
};

export default Tooltip;
