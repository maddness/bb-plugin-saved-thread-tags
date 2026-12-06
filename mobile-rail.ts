import { useEffect } from "react";
import { useBbNavigate, useRpc } from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import type { contract } from "./contract";

const rail = '[role="dialog"][data-state="open"][aria-label="Sidebar"] nav[data-sidebar-navigation-placement="rail"]';
const tagItem = '[data-nav-rail-item="saved-thread-tags/tags"]';

// Use the app overlay's navigation context. BB attaches a close-drawer
// callback to navigation originating in the sidebar, even for section pages.
export function useMobileRail() {
  const navigate = useBbNavigate();
  const rpc = useRpc<typeof contract>();
  useEffect(() => {
    function activate(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      const nav = button?.closest(rail);
      if (!button || !nav || button.disabled || button.getAttribute("aria-busy") === "true") return;
      if (button.closest(tagItem)) {
        event.preventDefault();
        event.stopPropagation();
        button.focus({ preventScroll: true });
        if (button.getAttribute("aria-current") !== "page") navigate.toPluginPanel("tags");
      } else if (button.getAttribute("aria-label") === "Home" &&
          nav.closest('[role="dialog"]')?.querySelector('[data-stt-surface="entry-sidebar"], [data-stt-surface="sidebar"]')) {
        // Home should bring back the user's previous status list, also when a
        // tagged conversation had selected Tags as the native list provider.
        void rpc.call("setGrouping", "status").catch(error =>
          toast.error(error instanceof Error ? error.message : String(error)));
      }
    }
    document.addEventListener("click", activate, true);
    return () => document.removeEventListener("click", activate, true);
  }, [navigate, rpc]);
}
