import { Helmet } from "react-helmet-async";
import { Outlet, useParams } from "react-router";

import { useTranslation } from "../../app/i18n";

import "./tokens.css";

const Tokens = () => {
  const { t } = useTranslation();
  const { key } = useParams();
  const title = t("tokens.waxTokens");
  return (
    <>
      <Helmet>
        <title>{key ? `${key} | ${title}` : title}</title>
      </Helmet>
      <Outlet />
    </>
  );
};

export default Tokens;
