// BB Sidebar 0.3.x renders its own Radix menu instead of rendering registered
// thread actions. Its row anchors identify the target even when another chat is open.
const linkSelector = "a[data-child-thread-id], a[data-sidebar-thread-id]";
const customMenu = '[data-bb-plugin="bb-sidebar"][role="menu"][aria-label="Thread actions"][data-state="open"]';

function targetId(element: Element): string | undefined {
  if (!element.closest("[data-bb-sidebar-root]")) return;
  const row = element.closest("[data-child-thread-row], [data-parent-card], li");
  const link = element.closest<HTMLElement>(linkSelector) ?? row?.querySelector<HTMLElement>(linkSelector);
  return link?.dataset.childThreadId ?? link?.dataset.sidebarThreadId;
}

export function installSidebarMenu(open: (id: string) => void, signal: AbortSignal) {
  let timer: ReturnType<typeof setTimeout>;
  let scheduled = 0;
  let threadId: string | undefined;
  let item: HTMLButtonElement | undefined;
  const observer = new MutationObserver(insert);

  function stopWatching() {
    clearTimeout(timer);
    observer.disconnect();
    threadId = undefined;
  }
  function insert() {
    const menu = document.querySelector<HTMLElement>(customMenu);
    if (!menu || !threadId) return;
    const items = [...menu.querySelectorAll<HTMLElement>(':scope > [role="menuitem"]')];
    const reference = items.find(row => row.textContent?.trim() === "Rename");
    if (!reference) return;
    if (items.some(row => row !== item && row.textContent?.trim() === "Add Tag")) {
      stopWatching();
      return;
    }
    const target = threadId;
    stopWatching();
    if (item?.isConnected && item.parentElement === menu) item.remove();
    item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitem");
    item.className = reference.className + " stt-menu-item";
    item.textContent = "Add Tag";
    const choose = () => {
      menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
      // Let the menu release its focus trap before mounting the editor.
      scheduled = requestAnimationFrame(() => { if (!signal.aborted) open(target); });
    };
    item.onclick = choose;
    item.onpointermove = event => {
      if (event.pointerType === "mouse") item?.focus({ preventScroll: true });
    };
    reference.before(item);
  }
  function arm(event: Event) {
    if (!(event.target instanceof Element)) return;
    const target = targetId(event.target);
    if (!target) return;
    stopWatching();
    threadId = target;
    observer.observe(document.body, { childList: true, subtree: true });
    timer = setTimeout(stopWatching, 2200);
  }
  function pointerDown(event: PointerEvent) {
    if (event.pointerType !== "mouse" || event.button === 2 || event.ctrlKey) arm(event);
  }
  document.addEventListener("pointerdown", pointerDown, { capture: true, signal });
  document.addEventListener("contextmenu", arm, { capture: true, signal });
  return () => {
    stopWatching();
    cancelAnimationFrame(scheduled);
    item?.remove();
  };
}
