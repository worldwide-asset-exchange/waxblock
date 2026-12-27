import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import ReactDOM from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { SkeletonTheme } from "react-loading-skeleton";
import { BrowserRouter } from "react-router";

import App from "./App";
import { initializeLanguage } from "./app/i18n";

import "react-loading-skeleton/dist/skeleton.css";

import { WalletContextProvider } from "./app/contexts/wallet-provider";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
  queryCache: new QueryCache({}),
});

const root = ReactDOM.createRoot(document.getElementById("root")!);
// The shell and homepage include English. A slow language download must not block the app.
void initializeLanguage();
root.render(
  // <React.StrictMode>
  <QueryClientProvider client={queryClient}>
    <SkeletonTheme baseColor="#424e5a" highlightColor="#7b838c">
      <HelmetProvider>
        <BrowserRouter>
          <WalletContextProvider>
            <App />
          </WalletContextProvider>
        </BrowserRouter>
      </HelmetProvider>
    </SkeletonTheme>
  </QueryClientProvider>,
  // </React.StrictMode>
);
