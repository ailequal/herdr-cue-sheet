// The keys of the list ("normal mode"). The key map itself is in
// lib/keys.js; this file runs what it asks for. A text box reads its own
// keys: see ui/parts.js and ui/card.js.

import { HELP_LINES, afterRemoval, headerOf, keyToken, neighbor, promptRows, scrollTarget, step } from "../lib/keys.js";
import { clearDoneList, markDone, moveSelected, remove, startEdit, togglePin, undo } from "./prompts.js";
import { clearSearch, openSearch } from "./search.js";
import { closePane, copy, leave, paste } from "./terminal.js";

export function onKey(view, e, cx) {
  if (!view.handle.is_focused()) return;
  const token = keyToken(e);
  if (!token) return;
  cx.stop_propagation();
  view.claim();
  if (view.help) {
    onHelpKey(view, token);
    cx.notify();
    return;
  }
  const { pending, action } = step(view.pending, token);
  view.unknown = action || pending || view.pending ? null : token;
  view.pending = pending;
  cx.notify();
  if (action) act(view, action, cx);
}

// Clear removes every done prompt. Its button shows while the Done section
// is unfolded and no search hides some of them, so the keys ask for the same.
function clearDone(view, cx) {
  if (view.query !== "") return view.say("Close the search with Esc to clear the done prompts.", cx);
  if (view.folded.done) return view.say("Unfold Done with Enter to clear it.", cx);
  clearDoneList(view, cx);
}

/**
 * Shows or hides the key list. While it shows, the list has the keyboard,
 * so the keys that scroll and close the key list reach it.
 */
export function toggleHelp(view, cx) {
  view.help = !view.help;
  view.helpAt = 0;
  view.pending = "";
  if (view.help) view.handle.focus();
  cx.notify();
}

// The key list reads the keys that close it and the ones that move the
// list: the arrows, `j` `k`, `gg` and `G`. They scroll it.
function onHelpKey(view, token) {
  if (token === "escape" || token === "?" || token === "q") {
    view.help = false;
    view.pending = "";
    return;
  }
  const { pending, action } = step(view.pending, token);
  view.pending = pending === "g" ? pending : "";
  if (action !== "down" && action !== "up" && action !== "first" && action !== "last") return;
  const scroll = view.helpScroll;
  view.helpAt = scrollTarget(action, {
    at: view.helpAt,
    lines: HELP_LINES,
    offset: scroll.offset().y,
    viewport: scroll.viewport_size().height,
    content: scroll.content_size().height,
  });
  scroll.scroll_to_item(view.helpAt);
}

/** Runs one action of the key map. tests/keys.test.js checks every action has a case here. */
export function act(view, action, cx) {
  // While the file cannot be read, there is no list and no text box: the
  // keys that leave the pane are the only ones that do something.
  if (!view.store && action !== "close" && action !== "leave") return;
  const prompt = view.promptOf(view.selected);
  const header = headerOf(view.selected);
  switch (action) {
    case "down":
      return view.select(neighbor(view.rows, view.selected, 1), cx);
    case "up":
      return view.select(neighbor(view.rows, view.selected, -1), cx);
    case "first":
      return view.select(view.rows[0], cx);
    case "last":
      return view.select(view.rows[view.rows.length - 1], cx);
    case "new":
      return view.input.focus();
    case "close":
      return closePane(view);
    case "search":
      return openSearch(view, cx);
    case "leave":
      // One step out: a search is closed first, then the pane is left.
      return view.query !== "" ? clearSearch(view, cx) : leave(view);
    case "help":
      return toggleHelp(view, cx);
    case "undo":
      return undo(view, cx);
    case "fold":
    case "unfold": {
      // The section of the selected row: the one a title names, or the one a prompt is in.
      const section = header ?? (prompt ? (prompt.done ? "done" : prompt.pinned ? "pinned" : "queue") : null);
      if (section) view.foldSection(section, action === "fold", cx);
      return;
    }
    case "activate":
      if (header) return view.toggleSection(header, cx);
      if (prompt) paste(view, prompt, cx);
      return;
    case "delete":
      // On the Done title, the keys that delete do what its Clear button
      // does, and only while that button shows. The other sections have
      // no Clear, so a slip cannot empty them.
      if (header === "done") return clearDone(view, cx);
      if (header) return view.say("Only Done can be cleared at once. Delete these prompts one by one.", cx);
  }
  if (!prompt) return;
  switch (action) {
    case "paste":
      return paste(view, prompt, cx);
    case "copy":
      return copy(view, prompt, cx);
    case "delete":
      return remove(view, prompt.id, cx);
    case "done":
      view.selected = afterRemoval(promptRows(view.rows), prompt.id);
      return markDone(view, prompt, !prompt.done, cx);
  }
  // A done prompt has no button for these, and the keys say why they do nothing.
  if (prompt.done) {
    const what = { edit: "edited", pin: "pinned", "move-down": "moved", "move-up": "moved" }[action];
    if (what) view.say(`A done prompt cannot be ${what}. Put it back with x first.`, cx);
    return;
  }
  switch (action) {
    case "edit":
      return startEdit(view, prompt, cx);
    case "pin":
      return togglePin(view, prompt, cx);
    case "move-down":
      return moveSelected(view, 1, cx);
    case "move-up":
      return moveSelected(view, -1, cx);
  }
}
