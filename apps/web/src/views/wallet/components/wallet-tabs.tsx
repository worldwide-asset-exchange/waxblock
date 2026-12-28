import { Link, useLocation } from "react-router";

import ScrollableTabs from "../../../app/components/ui/ScrollableTabs";

type WalletTabsProps = {
  label: string;
  heading?: string;
  base: string;
  tabs: [string, string][];
};

export default function WalletTabs({
  label,
  heading,
  base,
  tabs,
}: WalletTabsProps) {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/$/, "");
  const active = tabs.find(([slug]) => path === base + "/" + slug) ?? tabs[0];
  const activeTab = base + "/" + active[0];
  return (
    <>
      <h1 className={heading ? "page-heading" : "visually-hidden"}>
        {heading ?? label} <span className="visually-hidden">{active[1]}</span>
      </h1>
      <ScrollableTabs label={label} activeTab={activeTab}>
        {tabs.map(([slug, text]) => {
          const path = base + "/" + slug;
          return (
            <Link
              key={path}
              to={path}
              aria-current={activeTab === path ? "page" : undefined}
            >
              {text}
            </Link>
          );
        })}
      </ScrollableTabs>
    </>
  );
}
