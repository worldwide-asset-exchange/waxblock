import { Link, useLocation } from "react-router";

import ScrollableTabs from "../../../app/components/ui/ScrollableTabs";

type WalletTabsProps = {
  label: string;
  base: string;
  tabs: [string, string][];
};

export default function WalletTabs({ label, base, tabs }: WalletTabsProps) {
  const { pathname } = useLocation();
  const activeTab = pathname === base ? base + "/" + tabs[0][0] : pathname;
  return (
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
  );
}
