import { Suspense, type ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";

const ChartBoundary = ({
  children,
  loading,
}: {
  children: ReactNode;
  loading: ReactNode;
}) => (
  <ErrorBoundary
    fallback={<p role="status">Chart unavailable. Reload the page to retry.</p>}
  >
    <Suspense fallback={loading}>{children}</Suspense>
  </ErrorBoundary>
);

export default ChartBoundary;
