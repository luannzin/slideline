import "@fontsource-variable/inter";
import "./index.css";
import { Analytics } from "@vercel/analytics/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import { ToastProvider } from "./components/ui/toast";
import { TooltipProvider } from "./components/ui/tooltip";

// Offline once visited, and installable with Slideline as an app for decks (public/sw.js).
// Not in development, where it would keep stale modules.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

// biome-ignore lint/style/noNonNullAssertion: index.html always has #root
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider position="top-center">
      <TooltipProvider>
        <div className="isolate">
          <App />
        </div>
      </TooltipProvider>
    </ToastProvider>
    {/* Page views, with the address cut at the `#`: the remote link's secret never leaves the page */}
    <Analytics beforeSend={(e) => ({ ...e, url: e.url.split("#")[0] })} />
  </StrictMode>,
);
