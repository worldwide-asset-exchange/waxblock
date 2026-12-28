import {
  Activity,
  ArrowLeftRight,
  Blocks,
  BriefcaseBusiness,
  Calculator,
  Coins,
  Gavel,
  Layers,
  ListChecks,
  Users,
  Vote,
} from "lucide-react";

import config from "../../app/config";

export const moreMenuGroups = (
  [
    {
      title: "navigation.explore",
      links: [
        {
          label: "common.transactions",
          to: "/transactions",
          icon: ArrowLeftRight,
          description: "navigation.transactionHint",
        },
        {
          label: "common.tokens",
          to: "/tokens",
          icon: Coins,
          description: "navigation.tokensHint",
        },
        {
          label: "common.nameBids",
          to: "/namebids",
          icon: Gavel,
          description: "navigation.bidsHint",
        },
      ],
    },
    {
      title: "navigation.analytics",
      links: [
        {
          label: "analytics.title",
          to: "/analytics",
          icon: Activity,
          description: "navigation.networkAnalyticsHint",
        },
        {
          label: "navigation.chain",
          to: "/chain",
          icon: Blocks,
          description: "navigation.chainHint",
        },
        {
          label: "home.guilds",
          to: "/#guilds",
          icon: Users,
          description: "navigation.guildsHint",
        },
      ],
    },
    {
      title: "navigation.tools",
      links: [
        {
          label: "portfolio.title",
          to: "/portfolio",
          icon: BriefcaseBusiness,
          description: "navigation.portfolioHint",
        },
        {
          label: "calculator.title",
          to: "/resources",
          icon: Calculator,
          description: "navigation.calculatorHint",
        },
      ],
    },
    {
      title: "navigation.governance",
      links: [
        {
          label: "navigation.msigExplorer",
          to: "/msig",
          icon: ListChecks,
          description: "navigation.msigHint",
        },
        {
          label: "common.vote",
          to: "/vote",
          icon: Vote,
          description: "navigation.voteHint",
        },
        {
          label: "common.protocolFeatures",
          to: "/protocol-features",
          icon: Layers,
          description: "navigation.protocolHint",
        },
      ],
    },
  ] as const
).map((group) => ({
  ...group,
  links: group.links.filter(
    ({ to }) =>
      config.network_type !== "localnet" ||
      (to !== "/transactions" && to !== "/analytics"),
  ),
}));
