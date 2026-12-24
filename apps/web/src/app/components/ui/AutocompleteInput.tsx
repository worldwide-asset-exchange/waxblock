import { Autocomplete } from "@base-ui/react/autocomplete";
import type { ReactNode, Ref } from "react";

export type AutocompleteItem = {
  value: string;
  label?: string;
  description?: string;
};

type AutocompleteInputProps = {
  id?: string;
  name?: string;
  label?: string;
  placeholder?: string;
  value: string;
  items: AutocompleteItem[];
  defaultItems?: AutocompleteItem[];
  showDefaultItems?: boolean;
  modal?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  status?: string;
  inputRef?: Ref<HTMLInputElement>;
  children?: ReactNode;
  positioner?: {
    className: string;
    positionMethod: "fixed" | "absolute";
    sideOffset: number;
  };
  popupClassName?: string;
  onValueChange: (value: string) => void;
  onSelect: (item: AutocompleteItem) => void;
  onSubmit?: (value: string) => void;
};

const itemToString = (item: AutocompleteItem) => item.label || item.value;

const AutocompleteInput = ({
  id,
  name,
  label,
  placeholder,
  value,
  items,
  defaultItems = [],
  showDefaultItems = false,
  modal = false,
  open,
  onOpenChange,
  status,
  inputRef,
  children,
  positioner,
  popupClassName = "autocomplete-items",
  onValueChange,
  onSelect,
  onSubmit,
}: AutocompleteInputProps) => {
  const visibleItems =
    showDefaultItems && value === "" && items.length === 0
      ? defaultItems
      : items;

  return (
    <Autocomplete.Root
      items={visibleItems}
      value={value}
      modal={modal}
      open={open}
      onOpenChange={onOpenChange}
      onValueChange={(nextValue, eventDetails) => {
        if (eventDetails.reason === "item-press") {
          const selectedItem = visibleItems.find(
            (item) => itemToString(item) === nextValue,
          );
          if (selectedItem) onSelect(selectedItem);
          return;
        }
        onValueChange(nextValue);
      }}
      itemToStringValue={itemToString}
      mode="list"
      filter={null}
      autoHighlight={false}
      openOnInputClick
    >
      <Autocomplete.InputGroup
        className="autocomplete"
        style={{ width: "100%" }}
      >
        <Autocomplete.Input
          ref={inputRef}
          id={id}
          name={name}
          aria-label={label}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint={onSubmit ? "search" : undefined}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !onSubmit) return;
            if (event.nativeEvent.isComposing || event.keyCode === 229) {
              event.preventBaseUIHandler();
              return;
            }
            // Base UI commits highlighted options through item-press.
            if (event.currentTarget.hasAttribute("aria-activedescendant"))
              return;
            event.preventBaseUIHandler();
            event.preventDefault();
            onSubmit(value);
          }}
        />
        {children}
      </Autocomplete.InputGroup>
      {visibleItems.length > 0 || status ? (
        <Autocomplete.Portal>
          <Autocomplete.Positioner
            sideOffset={positioner?.sideOffset}
            positionMethod={positioner?.positionMethod}
            className={["autocomplete-positioner", positioner?.className]
              .filter(Boolean)
              .join(" ")}
          >
            <Autocomplete.Popup className={popupClassName}>
              <Autocomplete.Status>{status}</Autocomplete.Status>
              <Autocomplete.List>
                {visibleItems.map((item, index) => (
                  <Autocomplete.Item
                    key={item.value}
                    index={index}
                    value={item}
                  >
                    <span className="dropdown-item">{itemToString(item)}</span>
                    {item.description && <span>{item.description}</span>}
                  </Autocomplete.Item>
                ))}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      ) : null}
    </Autocomplete.Root>
  );
};

export default AutocompleteInput;
