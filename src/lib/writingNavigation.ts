import type { MouseEvent } from "react";

export function openWritingArea(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const editor = document.getElementById("writing-area");
  if (!editor || event.currentTarget.pathname !== window.location.pathname) return;

  event.preventDefault();
  if (window.location.hash !== "#writing-area") {
    window.history.pushState(null, "", "#writing-area");
  }
  editor.focus({ preventScroll: true });
  editor.scrollIntoView({ block: "start", behavior: "instant" });
}
