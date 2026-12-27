import { Suspense, type ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { translate } from "../i18n";

const ChartBoundary = ({
  children,
  loading,
}: {
  children: ReactNode;
  loading: ReactNode;
}) => (
  <ErrorBoundary
    fallback={<p role="status">{translate("common.chartUnavailable")}</p>}
  >
    <Suspense fallback={loading}>{children}</Suspense>
  </ErrorBoundary>
);

export default ChartBoundary;
