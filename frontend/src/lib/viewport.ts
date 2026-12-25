// iOS draws the keyboard over the page and pans it instead of resizing the layout.
export function trackViewport(element: HTMLElement | null) {
  const viewport = window.visualViewport;
  if (!element || !viewport) return;

  const update = () => {
    // Pinch zoom also shrinks the visual viewport, but must not resize the app.
    const zoomed = viewport.scale !== 1;
    const top = zoomed ? 0 : viewport.offsetTop;
    const height = zoomed ? window.innerHeight : viewport.height;
    element.style.setProperty("--viewport-top", `${top}px`);
    element.style.setProperty("--viewport-height", `${height}px`);
    element.style.setProperty("--keyboard-inset", `${Math.max(0, window.innerHeight - top - height)}px`);
  };
  update();
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
  return () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
  };
}
