// Reordering prompts with the mouse. A drag starts on a prompt's handle,
// stays inside the prompt's section, and ends wherever the button goes up.

import { END } from "../config.js";
import { movePrompt } from "../lib/store.js";
import { movesBlocked } from "./search.js";

export function startDrag(view, id, section, cx) {
  if (movesBlocked(view, cx)) return;
  view.drag = id;
  view.over = null;
  view.sectionOf[id] = section;
  cx.notify();
}

/** The pointer is over a prompt, or over the end of a section: `target`. */
export function dragOver(view, target, section, cx) {
  if (!view.drag || view.drag === target || view.over === target) return;
  if (view.sectionOf[view.drag] !== section) return;
  view.over = target;
  cx.notify();
}

/** Ends the drag without moving anything. Returns what was dragged where. */
export function endDrag(view, cx) {
  if (!view.drag) return null;
  const moved = { id: view.drag, over: view.over };
  view.drag = null;
  view.over = null;
  cx.notify();
  return moved;
}

/** Ends the drag and moves the prompt before the one it was over, or to the end of its section. */
export function drop(view, cx) {
  const moved = endDrag(view, cx);
  if (!moved?.over) return;
  const { id, over } = moved;
  if (!over.startsWith(END)) {
    view.change(cx, (store) => movePrompt(store, id, over, "before"));
    return;
  }
  const list = view.lists[over.slice(END.length)] ?? [];
  const last = list[list.length - 1];
  if (last) view.change(cx, (store) => movePrompt(store, id, last.id, "after"));
}
