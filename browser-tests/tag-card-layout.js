// Run on a populated All Tags page in bb browser-automation, with BB Sidebar enabled.
const page = await browser.getPage("main");
await page.waitForSelector(".stt-card", { visible: true });
await page.evaluate(() => {
  const cards = [...document.querySelectorAll(".stt-card")].filter(card => card.getClientRects().length);
  if (!cards.length) throw new Error("No visible tagged threads");
  for (const card of cards) {
    const box = card.getBoundingClientRect();
    const project = card.querySelector(".stt-project-name").getBoundingClientRect();
    const title = card.querySelector(".stt-card-title").getBoundingClientRect();
    const link = card.querySelector(".stt-card-link").getBoundingClientRect();
    const style = getComputedStyle(card);
    const left = box.left + parseFloat(style.paddingLeft);
    const right = box.right - parseFloat(style.paddingRight);
    if (title.top < project.bottom || Math.abs(title.left - left) > 1 || Math.abs(title.right - right) > 1) {
      throw new Error("Thread title must span the card below the project");
    }
    if (card.scrollWidth > card.clientWidth || link.left !== box.left || link.top !== box.top ||
        link.width !== box.width || link.height !== box.height) {
      throw new Error("Thread card overflows or its link does not cover the card");
    }
  }
  return cards.length;
});
