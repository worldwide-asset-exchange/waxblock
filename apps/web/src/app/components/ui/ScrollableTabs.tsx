import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactElement } from "react";

import { useTranslation } from "../../i18n";

import "./scrollable-tabs.css";

type ScrollableTabsProps = {
  label: string;
  activeTab: string;
  children: ReactElement[];
  id?: string;
};

export default function ScrollableTabs({
  label,
  activeTab,
  children,
  id,
}: ScrollableTabsProps) {
  const { t, i18n } = useTranslation();

  const navRef = useRef<HTMLElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const updateArrows = () => {
      // RTL scrollLeft starts at zero on the right and decreases toward the left.
      const range = nav.scrollWidth - nav.clientWidth;
      const left = nav.scrollLeft + (nav.matches(":dir(rtl)") ? range : 0);
      setCanScrollLeft(left > 1);
      setCanScrollRight(range - left > 1);
    };
    const observer = new ResizeObserver(() => {
      const current = nav.querySelector<HTMLElement>("[aria-current]");
      if (current && nav.scrollWidth > nav.clientWidth) {
        nav.scrollTo({
          left:
            current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2,
          behavior: "instant",
        });
      }
      updateArrows();
    });
    observer.observe(nav);
    // Mobile tab padding changes with the viewport, even when the text width stays the same.
    for (const tab of nav.children)
      observer.observe(tab, { box: "border-box" });
    nav.addEventListener("scroll", updateArrows);
    return () => {
      observer.disconnect();
      nav.removeEventListener("scroll", updateArrows);
    };
  }, [activeTab, children.length, i18n.language]);

  const scrollTabs = (direction: number) => {
    const nav = navRef.current;
    if (nav) nav.scrollBy({ left: (direction * nav.clientWidth) / 2 });
  };

  return (
    <div className="scrollable-tabs">
      {canScrollLeft && (
        <button
          type="button"
          className="scroll-left"
          aria-label={t("common.scrollLeft", { label })}
          onClick={() => scrollTabs(-1)}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
      )}
      <nav ref={navRef} id={id} aria-label={label}>
        {children}
      </nav>
      {canScrollRight && (
        <button
          type="button"
          className="scroll-right"
          aria-label={t("common.scrollRight", { label })}
          onClick={() => scrollTabs(1)}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
