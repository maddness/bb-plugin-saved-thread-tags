import { type ReactNode, useId, useRef, useState, useSyncExternalStore } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  definePluginApp, experimental_useRpcQuery, experimental_useSidebarThreads, useRpc,
} from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { contract, tagKey, type Tag } from "./contract";
import { installSidebarMenu } from "./sidebar-menu";
import { ALL_TAGS_LABEL, TagsPage, TagsRouteSidebar, TagsThreadList } from "./tags-navigation";
import { useVisibleViewport } from "./viewport";
import { useMobileRail } from "./mobile-rail";
import "./style.css";

type View = { kind: "edit"; threadId: string };
let view: View | null = null;
const listeners = new Set<() => void>();
function show(next: View | null) {
  view = next;
  for (const notify of listeners) notify();
}
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}
const edit = (threadId: string) => show({ kind: "edit", threadId });

function TagEditor({ threadId, tags, assigned }: { threadId: string; tags: Tag[]; assigned: Set<string> }) {
  const rpc = useRpc<typeof contract>();
  const [name, setName] = useState("");
  const [active, setActive] = useState(-1);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const [error, setError] = useState("");
  const listId = useId();
  const prefix = tagKey(name);
  const suggestions = prefix ? tags.filter(tag => tag.key.startsWith(prefix)) : tags.slice(0, 5);
  const completion = suggestions[active] ?? suggestions[0];
  async function save(value: string, remove = false) {
    if (busy.current || !value.trim()) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      await rpc.call(remove ? "detach" : "attach", { threadId, name: value.trim() });
      if (!remove) {
        toast.success(`Tag added · ${value.trim()}`);
        if (view?.kind === "edit" && view.threadId === threadId) show(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return <>
    <form onSubmit={event => {
      event.preventDefault();
      void save(suggestions[active]?.name ?? name);
    }}>
      <div className="stt-field">
        <input aria-label="Tag name" placeholder="Tag name" maxLength={100} role="combobox"
          autoComplete="off" autoCapitalize="none" spellCheck={false} aria-autocomplete="list"
          aria-expanded={suggestions.length > 0} aria-controls={listId}
          aria-activedescendant={suggestions[active] ? listId + "-" + active : undefined}
          value={name} onChange={event => { setName(event.target.value); setActive(-1); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (suggestions.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
              event.preventDefault();
              const next = event.key === "ArrowDown" ? (active + 1) % suggestions.length :
                (active <= 0 ? suggestions.length - 1 : active - 1);
              setActive(next);
              const option = document.getElementById(listId + "-" + next);
              const list = option?.parentElement;
              if (option && list) {
                const bounds = list.getBoundingClientRect();
                const box = option.getBoundingClientRect();
                list.scrollTop += Math.min(0, box.top - bounds.top) + Math.max(0, box.bottom - bounds.bottom);
              }
            } else if (event.key === "Tab" && !event.shiftKey && prefix && completion && completion.key !== prefix) {
              event.preventDefault();
              setName(completion.name);
              setActive(-1);
            }
          }} />
        <button className="stt-primary" disabled={pending || (!prefix && active < 0)}>Add</button>
      </div>
      {suggestions.length > 0 && <div className="stt-caption">{prefix ? "Matching tags" : "Recently used"}</div>}
      <div id={listId} role="listbox" aria-label="Suggested tags" className="stt-choices">
        {suggestions.map((tag, index) => <button key={tag.key} type="button" role="option" disabled={pending}
          id={listId + "-" + index} aria-selected={active === index} onClick={() => void save(tag.name)}>
          {tag.name}{assigned.has(tag.key) && <span aria-label="Already on this thread">✓</span>}
        </button>)}
      </div>
    </form>
    {assigned.size > 0 && <><div className="stt-caption">On this thread</div><div className="stt-chips">
      {tags.filter(tag => assigned.has(tag.key)).map(tag => <button key={tag.key} disabled={pending}
        aria-label={`Remove tag ${tag.name}`} onClick={() => void save(tag.name, true)}>{tag.name} ×</button>)}
    </div></>}
    {error && <p role="alert">{error}</p>}
  </>;
}

function ViewportFrame({ kind, children }: { kind: View["kind"]; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  useVisibleViewport(frame);
  return <div className={"stt-frame stt-frame-" + kind} ref={frame}>{children}</div>;
}

function TagDialog({ current }: { current: View }) {
  const query = experimental_useRpcQuery({ contract, method: "library", input: null });
  const { threads } = experimental_useSidebarThreads();
  const library = query.data;
  const targetThread = threads.find(thread => thread.id === current.threadId);
  const dialogRef = useRef<HTMLDivElement>(null);
  const content = <>
    <div className="stt-heading">
      <Dialog.Title>Add Tag</Dialog.Title>
      <Dialog.Close className="stt-icon" aria-label="Close">×</Dialog.Close>
    </div>
    <div className="stt-thread-title">{targetThread?.displayTitle ?? current.threadId}</div>
    {query.error && <p role="alert">{query.error.message} <button onClick={() => void query.refetch()}>Retry</button></p>}
    {!library && !query.error && <p role="status">Loading tags…</p>}
    <TagEditor threadId={current.threadId} tags={library?.tags ?? []}
      assigned={new Set(library?.links.filter(link => link.threadId === current.threadId).map(link => link.tag))}/>
  </>;
  return <Dialog.Root open onOpenChange={open => { if (!open) show(null); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="stt-shade"/>
      <ViewportFrame kind={current.kind}>
      <Dialog.Content className={"stt-dialog stt-dialog-" + current.kind} ref={dialogRef} aria-describedby={undefined}
        onOpenAutoFocus={event => {
          if (current.kind === "edit" && matchMedia("(pointer: coarse)").matches) {
            event.preventDefault();
            dialogRef.current?.focus({ preventScroll: true });
            return;
          }
          const field = dialogRef.current?.querySelector<HTMLInputElement>("input");
          if (field) { event.preventDefault(); field.focus({ preventScroll: true }); }
        }}>
        {content}
      </Dialog.Content>
      </ViewportFrame>
    </Dialog.Portal>
  </Dialog.Root>;
}
function Overlay() {
  useMobileRail();
  const current = useSyncExternalStore(subscribe, () => view);
  return current ? <TagDialog key={current.threadId} current={current}/> : null;
}
export default definePluginApp(app => {
  app.slots.experimental_appOverlay({ id: "tags", component: Overlay });
  app.slots.experimental_threadAction({
    id: "add-tag", title: "Add Tag", icon: "FileText", group: "organize",
    useData: () => null,
    item: ({ thread }) => ({ label: "Add Tag", icon: "FileText", run: () => edit(thread.id) }),
  });
  app.slots.experimental_threadList({ id: "tags", title: ALL_TAGS_LABEL, description: "Group conversations by tag.", component: TagsThreadList });
  app.slots.navPanel({ id: "tags", title: ALL_TAGS_LABEL, icon: "FileText", path: "tags", component: TagsPage, experimental_sidebar: TagsRouteSidebar });
  app.experimental_sidebarFooter.register({
    id: "tags", label: ALL_TAGS_LABEL, icon: "FileText", kind: "action",
    onActivate: async ({ sdk, composer, navigate }) => {
      if (!composer) { navigate.toPluginPanel("tags"); return; }
      try {
        await sdk.plugins.callRpc({ pluginId: "saved-thread-tags", method: "setGrouping", input: "tags", outputSchema: contract.setGrouping.output });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
      }
    },
  });
  app.contentScripts.register({ id: "bb-sidebar-menu", mount: ({ signal }) => installSidebarMenu(edit, signal) });
});
