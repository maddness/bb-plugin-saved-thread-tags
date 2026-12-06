import { type ReactNode, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, Tag01Icon } from "@hugeicons/core-free-icons";
import { projectMonogramColor, projectMonogramLetter } from "./project-monogram";

// Adapted from BB Sidebar 0.3.11. See LICENSE in this directory.
export function TagShelf({ label, count, expanded, onToggle, children }: {
  label: string; count: number; expanded: boolean; onToggle: () => void; children: ReactNode;
}) {
  return <section aria-label={label}>
    <div className="relative">
      <button type="button" onClick={onToggle} aria-expanded={expanded}
        className="mt-3 flex w-full items-center gap-2 px-2.5 pb-1 text-left">
        <span className="flex min-w-0 items-center gap-1.5 text-2xs font-medium text-muted-foreground/70">
          <HugeiconsIcon icon={Tag01Icon} className="size-3.5 shrink-0" aria-hidden="true"/>
          <span className="stt-tag-caption"><span className="stt-tag-name">{label}</span><span> ({count})</span></span>
        </span>
        <span aria-hidden="true" className="h-px flex-1 bg-sidebar-border"/>
        <span className="flex size-3.5 shrink-0 items-center justify-center">
          <HugeiconsIcon icon={ArrowDown01Icon} data-icon="ChevronDown" className="size-3 text-muted-foreground/70 transition-transform duration-150 ease-out motion-reduce:transition-none" aria-hidden="true"/>
        </span>
      </button>
    </div>
    {children}
  </section>;
}

export function ProjectBadge({ name, projectId, iconsEnabled }: { name: string; projectId: string; iconsEnabled: boolean }) {
  const [failedUrl, setFailedUrl] = useState("");
  const url = iconsEnabled ? "/api/v1/plugins/bb-sidebar/http/project-icon?" + new URLSearchParams({ projectId, revision: "0" }) : "";
  if (url && url !== failedUrl) {
    return <img alt="" src={url} className="size-3 shrink-0 rounded-sm object-contain" onError={() => setFailedUrl(url)}/>;
  }
  return <span aria-hidden="true" data-letter={projectMonogramLetter(name)}
    className={"bb-sidebar-monogram size-3 shrink-0 rounded-sm text-center text-[8px] font-semibold leading-3 bb-sidebar-monogram-" + projectMonogramColor(name)}/>;
}
