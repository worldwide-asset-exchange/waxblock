import type { ReactNode } from "react";

export default function WalletSuggestion({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onMouseDown={(event) => {
        // WebKit blurs the input without focusing the button, closing the list before click.
        event.preventDefault();
        event.currentTarget.focus();
      }}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
