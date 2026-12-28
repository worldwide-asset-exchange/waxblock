import { useCallback, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  className: string;
  id?: string;
  label: string;
};

export default function ScrollableTable({
  children,
  className,
  id,
  label,
}: Props) {
  const [scrollable, setScrollable] = useState(false);

  const ref = useCallback((container: HTMLDivElement | null) => {
    if (!container) return;
    const resize = new ResizeObserver(() => {
      setScrollable(
        container.scrollWidth > container.clientWidth &&
          ["auto", "scroll"].includes(getComputedStyle(container).overflowX),
      );
    });
    // Lazy tables can replace a loading placeholder without resizing the container.
    const observe = () => {
      resize.disconnect();
      resize.observe(container);
      for (const child of container.children) resize.observe(child);
    };
    observe();
    const changes = new MutationObserver(observe);
    changes.observe(container, { childList: true });
    return () => {
      changes.disconnect();
      resize.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      id={id}
      role={scrollable ? "region" : undefined}
      aria-label={scrollable ? label : undefined}
      tabIndex={scrollable ? 0 : undefined}
    >
      {children}
    </div>
  );
}
