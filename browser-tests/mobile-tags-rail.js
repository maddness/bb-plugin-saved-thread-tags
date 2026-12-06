// Run in a bb browser-automation session whose main page is already on bb.
const page = await browser.getPage("main");
await page.setViewport({ width: 320, height: 680, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(new URL("/", page.url()).href);
const sidebar = '[role="dialog"][aria-label="Sidebar"]';
const openSidebar = sidebar + '[data-state="open"]';
const rail = openSidebar + ' nav[data-sidebar-navigation-placement="rail"]';
const tags = rail + ' [data-nav-rail-item="saved-thread-tags/tags"] button';
const daily = rail + ' [data-nav-rail-item="daily-usage/timeline"] button';

await page.waitForSelector('button[aria-label^="Toggle sidebar"]');
if (!await page.$(openSidebar)) await page.tap('button[aria-label^="Toggle sidebar"]');
await page.waitForSelector(tags, { visible: true });

// Observe the original drawer through the *actual* tap. Reopening it after
// navigation would yield the same final state but lose focus during the switch.
const drawer = await page.$(openSidebar);
await drawer.evaluate(node => {
  node.__tagsTestClosed = false;
  node.__tagsTestObserver = new MutationObserver(records => {
    if (node.dataset.state !== "open" || records.some(record => record.oldValue === "closed")) {
      node.__tagsTestClosed = true;
    }
  });
  node.__tagsTestObserver.observe(node, { attributes: true, attributeOldValue: true, attributeFilter: ["data-state"] });
});
try {
  await page.tap(tags);
  const list = openSidebar + ' [data-stt-surface="entry-sidebar"]';
  await page.waitForSelector(list, { visible: true });
  await page.waitForFunction((tags, list) => {
    const button = document.querySelector(tags);
    const section = document.querySelector(list);
    if (!button || !section || button !== document.activeElement) return false;
    const rect = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) &&
      section.getBoundingClientRect().left >= rect.right;
  }, {}, tags, list);
  if (!await drawer.evaluate(node => node.isConnected && !node.__tagsTestClosed)) {
    throw new Error("The Tags tap closed or replaced the navigation drawer");
  }
} finally {
  await drawer.evaluate(node => {
    node.__tagsTestObserver.disconnect();
    delete node.__tagsTestObserver;
    delete node.__tagsTestClosed;
  });
}
await page.tap(daily);
await page.waitForSelector(sidebar + '[data-state="closed"]');
await page.waitForFunction(() => location.pathname === "/plugins/daily-usage/timeline");
"passed"
