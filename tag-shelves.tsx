import { type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  experimental_useRpcQuery, experimental_useSidebarThreads,
  experimental_ThreadActionsContextMenu as ThreadMenu, ThreadTitle, useBbNavigate, type PluginSidebarThread,
} from "@get-bb/plugin-sdk/app";
import { z } from "zod";
import { TagShelf, ProjectBadge } from "./sidebar-ui/shelf";
import { projectColorsById, projectColorStyle } from "./sidebar-ui/project-colors";
import type { contract } from "./contract";

type Library = z.infer<typeof contract.library.output>;
type Link = Library["links"][number];
type OpenThread = (event: MouseEvent<HTMLAnchorElement>, id: string) => void;

const sidebar = {
  getProjectColors: { input: z.object({}), output: z.object({ colors: z.record(z.string(), z.string()) }) },
  getSidebarSettings: {
    input: z.object({}), output: z.object({
      projectColorsEnabled: z.boolean(), projectColorDisplay: z.string(),
    }),
  },
};
function TaggedCard({ link, thread, project, color, stripe, selected, iconsEnabled, onOpen }: {
  link: Link; thread?: PluginSidebarThread; project: string; color?: string;
  stripe: boolean; selected: boolean; iconsEnabled: boolean; onOpen?: OpenThread;
}) {
  const navigate = useBbNavigate();
  const projectId = thread?.projectId ?? link.projectId;
  const emphasis = thread?.isUnread ? "unread" : thread?.indicator === "none" ? "read-idle" : "active";
  return <li className="stt-thread"><ThreadMenu thread={{ id: link.threadId }}>
    <div data-bb-sidebar-root="">
      <div data-parent-card="" style={color ? projectColorStyle(color) : undefined}
        className="stt-card relative rounded-md px-2.5 py-2 hover:bg-sidebar-accent/60">
        {stripe && color && <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 left-0.5 top-1.5 w-0.5 rounded-full bb-sidebar-project-stripe"/>}
        {/* The link opens a native thread. Omit the status list's badge hook so
            external decorators leave this project-and-title card alone. */}
        <a className="stt-card-link absolute inset-0 touch-pan-y rounded-md"
          href={thread?.href ?? navigate.experimental_threadHref(link.threadId)}
          aria-current={selected ? "page" : undefined} aria-label={thread?.displayTitle ?? link.title}
          onClick={event => {
            if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) onOpen?.(event, link.threadId);
          }}/>
        <div className="pointer-events-none relative flex h-5 min-w-0 items-center gap-1.5">
          <span data-settle-fade="" className="flex min-w-0 flex-1 items-center gap-1.5 text-2xs font-medium text-muted-foreground">
            <ProjectBadge name={project} projectId={projectId} iconsEnabled={iconsEnabled}/>
            <span className={"stt-project-name min-w-0 truncate" + (color ? " bb-sidebar-project-name" : "")}>{project}</span>
          </span>
        </div>
        <div data-row-emphasis={emphasis} className={"pointer-events-none relative mt-0.5 truncate text-sm " +
          (emphasis === "read-idle" ? "text-muted-foreground" : "text-foreground") + (thread?.isUnread ? " font-medium" : "")}>
          {thread ? <ThreadTitle threadId={thread.id}/> : link.title}
        </div>
      </div>
    </div>
  </ThreadMenu></li>;
}

export function TagShelves({ library, activeThreadId, onOpen }: {
  library: Library; activeThreadId: string | null; onOpen?: OpenThread;
}) {
  const [expandedByTag, setExpandedByTag] = useState(() => new Map<string, boolean>());
  const isExpanded = (key: string) => expandedByTag.get(key) ?? true;
  const { threads, projects } = experimental_useSidebarThreads();
  const live = new Map(threads.map(t => [t.id, t]));
  const projectNames = new Map(projects.map(p => [p.id, p.name]));
  const byTag = useMemo(() => {
    const groups = new Map<string, Link[]>();
    for (const link of library.links) {
      const group = groups.get(link.tag);
      if (group) group.push(link); else groups.set(link.tag, [link]);
    }
    return groups;
  }, [library.links]);
  const hasOpenTags = library.tags.some(tag => isExpanded(tag.key));
  const settings = experimental_useRpcQuery({ pluginId: "bb-sidebar", contract: sidebar, method: "getSidebarSettings", input: {}, enabled: hasOpenTags && library.hasSidebar });
  const overrides = experimental_useRpcQuery({ pluginId: "bb-sidebar", contract: sidebar, method: "getProjectColors", input: {},
    enabled: hasOpenTags && library.hasSidebar && settings.data?.projectColorsEnabled === true });
  const colors = useMemo(() => settings.data?.projectColorsEnabled
    ? projectColorsById(projects.map(p => p.id), overrides.data?.colors ?? {}) : undefined, [projects, overrides.data, settings.data]);
  // The sidebar publishes changes on its own plugin channel. Reconcile
  // its cross-plugin reads while this window is actually displaying cards.
  const refresh = useRef(() => {});
  useEffect(() => {
    refresh.current = () => {
      void settings.refetch();
      if (settings.data?.projectColorsEnabled) void overrides.refetch();
    };
  }, [settings, overrides]);
  useEffect(() => {
    if (!hasOpenTags || !library.hasSidebar) return;
    function tick() {
      if (document.hidden) return;
      refresh.current();
    }
    const clock = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(clock); document.removeEventListener("visibilitychange", tick); };
  }, [hasOpenTags, library.hasSidebar]);
  function toggle(key: string) {
    setExpandedByTag(previous => {
      const next = new Map(previous);
      next.set(key, !(previous.get(key) ?? true));
      return next;
    });
  }
  if (!library.tags.length) return <p className="stt-empty">No tags yet. Choose <strong>Add Tag</strong> in a thread’s menu.</p>;
  return <div className="stt-shelves">
    {library.tags.map(tag => {
      const links = byTag.get(tag.key) ?? [];
      const open = isExpanded(tag.key);
      return <TagShelf key={tag.key} label={tag.name} count={links.length} expanded={open} onToggle={() => toggle(tag.key)}>
        {open && <ul className="stt-cards">{links.map(link => {
          const thread = live.get(link.threadId);
          const projectId = thread?.projectId ?? link.projectId;
          const stripeMode = settings.data?.projectColorDisplay;
          return <TaggedCard key={link.threadId} link={link} thread={thread} project={projectNames.get(projectId) ?? projectId}
            iconsEnabled={library.hasSidebar} selected={activeThreadId === link.threadId} onOpen={onOpen} color={colors?.get(projectId)}
            stripe={stripeMode === "all" || stripeMode === "full"}/>;
        })}</ul>}
      </TagShelf>;
    })}
  </div>;
}
