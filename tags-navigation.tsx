import { type MouseEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  experimental_useRpcQuery, experimental_useSidebarNavigation, useBbNavigate, useRpc,
  type PluginThreadListProps,
} from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { contract } from "./contract";
import { TagShelves } from "./tag-shelves";

export const ALL_TAGS_LABEL = "All Tags";

function report(error: unknown) {
  toast.error(error instanceof Error ? error.message : String(error));
}

type Surface = "sidebar" | "entry" | "entry-sidebar";
function TagsList({ surface, activeThreadId = null, onNavigate }: {
  surface: Surface; activeThreadId?: string | null; onNavigate?: () => void;
}) {
  const query = experimental_useRpcQuery({ contract, method: "library", input: null });
  const rpc = useRpc<typeof contract>();
  const navigate = useBbNavigate();
  const home = experimental_useSidebarNavigation().actions;
  const [switching, setSwitching] = useState(false);
  const lastClick = useRef(0);
  useEffect(() => () => { ++lastClick.current; }, []);

  const open = async (event: MouseEvent<HTMLAnchorElement>, threadId: string) => {
    if (surface === "sidebar") {
      // BB routes the actual thread href and owns the pane and split behavior.
      onNavigate?.();
      return;
    }
    event.preventDefault();
    const click = ++lastClick.current;
    try { await rpc.call("setGrouping", "tags"); } catch (error) { report(error); }
    if (click === lastClick.current) navigate.toThread(threadId);
  };
  async function byStatus() {
    setSwitching(true);
    try {
      await rpc.call("setGrouping", "status");
      if (surface === "entry-sidebar") home.goHome();
    } catch (error) { report(error); }
    finally { setSwitching(false); }
  }
  return <section className="stt-page stt-list" aria-label={ALL_TAGS_LABEL} data-stt-surface={surface}>
    {surface !== "entry" && <div className="stt-list-heading shrink-0 px-2 pb-1">
      <div className="relative flex items-center">
        <h2 className="flex min-h-7 min-w-0 flex-1 items-center px-1.5 py-1 text-xs font-medium text-muted-foreground">
          <span>{ALL_TAGS_LABEL}</span>
        </h2>
        <button type="button" disabled={switching} onClick={byStatus}>By status</button>
      </div>
    </div>}
    {query.error && <p role="alert">{query.error.message} <button onClick={() => void query.refetch()}>Retry</button></p>}
    {!query.data && !query.error && <p role="status">Loading tags…</p>}
    {query.data && <TagShelves library={query.data} activeThreadId={activeThreadId} onOpen={open}/>}
  </section>;
}

export function TagsThreadList({ activeThreadId, onNavigate }: PluginThreadListProps) {
  return <TagsList surface="sidebar" activeThreadId={activeThreadId} onNavigate={onNavigate}/>;
}

// The nav panel owns a section sidebar until a thread is picked. Its main
// pane doubles as the picker when the sidebar or mobile drawer is closed.
const visibleSidebars = new Set<Element>();
const watchers = new Set<() => void>();
function subscribe(notify: () => void) {
  watchers.add(notify);
  return () => { watchers.delete(notify); };
}
function markVisible(element: Element, visible: boolean) {
  if (visibleSidebars.has(element) === visible) return;
  if (visible) visibleSidebars.add(element); else visibleSidebars.delete(element);
  for (const notify of watchers) notify();
}
export function TagsRouteSidebar() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!element) return;
    const update = () => markVisible(element, element.getClientRects().length > 0 &&
      !element.closest('[inert], [hidden], [role="dialog"][data-state="closed"], [data-side="left"][data-state="collapsed"]'));
    // A collapsed desktop rail can retain its full layout width while clipped.
    // BB marks the hidden body inert as soon as the user toggles it.
    const visibility = new MutationObserver(update);
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      visibility.observe(ancestor, { attributes: true, attributeFilter: ["inert", "hidden", "data-state"] });
    }
    const size = new ResizeObserver(update);
    size.observe(element);
    update();
    return () => { visibility.disconnect(); size.disconnect(); markVisible(element, false); };
  }, [element]);
  return <div ref={setElement} className="stt-route-sidebar"><TagsList surface="entry-sidebar"/></div>;
}
export function TagsPage() {
  const visible = useSyncExternalStore(subscribe, () => visibleSidebars.size > 0);
  return visible ? <p className="stt-pick-thread">Choose a thread from {ALL_TAGS_LABEL}.</p> : <TagsList surface="entry"/>;
}
