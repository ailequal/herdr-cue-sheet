// The search line at the bottom of the pane: `/` opens it, and the list
// shows only the prompts that match while it is open. What matches is in
// lib/search.js.

import { filterSections } from "../lib/search.js";
import { sections } from "../lib/store.js";

/** Opens the search line, or goes back into it, with the cursor after its text. */
export function openSearch(view, cx) {
  view.searchOpen = true;
  const length = view.search.value().length;
  view.search.set_selected_range({ start: length, end: length });
  view.search.focus();
  cx.notify();
  // The line is drawn after this call. Should the box not have the keyboard
  // by then, it asks again: the keys typed must never reach the list.
  cx.timer.after(80, (cx) => {
    if (!view.searchOpen || view.focused.search || !view.handle.is_focused()) return;
    view.search.focus();
    cx.notify();
  });
}

/** Enter in the search line: the matches stay and the list takes the keyboard. An empty search closes. */
export function keepSearch(view, cx) {
  if (view.query === "") closeSearch(view);
  view.toList(cx);
}

/** Esc: closes the search, shows every prompt again and gives the keyboard to the list. */
export function clearSearch(view, cx) {
  closeSearch(view);
  view.toList(cx);
}

/**
 * Closes the search. The keyboard stays where it is, unless the search line
 * has it: that line goes away, so the list takes the keyboard.
 */
export function closeSearch(view) {
  view.searchOpen = false;
  if (view.search.value() !== "") view.search.set_value("");
  if (view.focused.search) view.handle.focus();
}

/** Says why a prompt cannot be moved while the list shows only matches. Returns whether a search is on. */
export function movesBlocked(view, cx) {
  if (view.query === "") return false;
  view.say("Clear the search with Esc to move prompts.", cx);
  return true;
}

const count = (lists) => lists.pinned.length + lists.queue.length + lists.done.length;

/** How many prompts the search shows, and how many there are. */
export function found(view) {
  if (!view.store) return { shown: 0, total: 0 };
  const all = sections(view.store);
  return { shown: count(filterSections(all, view.query)), total: count(all) };
}
