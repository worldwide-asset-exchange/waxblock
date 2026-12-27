//import { ErrorBoundary } from "react-error-boundary";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

import { useTranslation } from "../i18n";

function ErrorFallback({
  error,
  resetErrorBoundary,
}: {
  error: Error;
  resetErrorBoundary: () => void;
}) {
  const { t } = useTranslation();

  const { pathname } = useLocation();
  const originalPathnameRef = useRef(pathname);

  useEffect(() => {
    if (pathname !== originalPathnameRef.current) {
      resetErrorBoundary();
    }
  }, [pathname, resetErrorBoundary]);

  const refreshPage = () => {
    window.location.reload();
  };
  return (
    <div
      className="d-flex align-items-center justify-content-center"
      style={{ height: "350px" }}
    >
      <div role="alert">
        <p>{t("common.somethingWentWrong")}</p>
        <pre>{error.message}</pre>
        <button onClick={refreshPage} className="btn btn-primary">
          {t("common.tryRefresh")}
        </button>
      </div>
    </div>
  );
}

export default ErrorFallback;
