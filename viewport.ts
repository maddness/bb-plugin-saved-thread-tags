import { useLayoutEffect, type RefObject } from "react";

// The soft keyboard can pan and shrink the visual viewport without resizing
// the layout viewport. Track its origin as well as its size (not just 100dvh).
export function useVisibleViewport(frame: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const node = frame.current;
    const viewport = window.visualViewport;
    if (!node || !viewport) return;
    let animation = 0;
    function measure() {
      if (!node || !viewport) return;
      node.style.setProperty("--stt-vtop", viewport.offsetTop + "px");
      node.style.setProperty("--stt-vleft", viewport.offsetLeft + "px");
      node.style.setProperty("--stt-vheight", viewport.height + "px");
      node.style.setProperty("--stt-vwidth", viewport.width + "px");
    }
    function update() {
      cancelAnimationFrame(animation);
      animation = requestAnimationFrame(measure);
    }
    measure();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(animation);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [frame]);
}
