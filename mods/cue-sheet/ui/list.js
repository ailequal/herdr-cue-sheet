// The list: its sections, Pinned, Queue and Done, each under a title line
// that folds it. Which lines it has is decided in lib/rows.js; this file
// draws them, and tells the view which rows are on screen.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { END, ICONS, SECTIONS } from "../config.js";
import { listLines, rowsOf } from "../lib/rows.js";
import { filterSections } from "../lib/search.js";
import { sections } from "../lib/store.js";
import { dragOver } from "../pane/drag.js";
import { clearDoneList } from "../pane/prompts.js";
import { renderCard } from "./card.js";
import { dropLine, textButton } from "./controls.js";

const ORDER = SECTIONS.map((section) => section.id);
const TITLES = Object.fromEntries(SECTIONS.map((section) => [section.id, section.title]));

export function renderList(view, t) {
  // A search keeps the prompts that match, in their sections, and unfolds
  // every section.
  const searching = view.query !== "";
  const lists = filterSections(sections(view.store), view.query);
  const lines = listLines(lists, view.folded, searching, ORDER);
  // The selection is settled before anything is drawn, so every row shows
  // it as it is.
  view.listRows({ pinned: lists.pinned, queue: lists.queue }, rowsOf(lines));

  // The list's children, and for the rows a key can select, their place
  // among the children.
  const children = [];
  const at = {};
  const quiet = (text) => div().flex_none().text_color(t.muted).child(text);
  lines.forEach((line, index) => {
    if (line.kind === "title") {
      at[line.row] = children.length;
      children.push(renderTitle(view, t, line, TITLES[line.section], searching, children.length === 0));
    } else if (line.kind === "prompt") {
      at[line.row] = children.length;
      children.push(renderCard(view, t, line.prompt, line.section));
      // Below a section's last prompt, the place where a drag can end.
      const next = lines[index + 1];
      const last = next?.kind !== "prompt" || next.section !== line.section;
      if (last && view.drag && view.sectionOf[view.drag] === line.section)
        children.push(renderEnd(view, t, line.section));
    } else if (line.kind === "empty") {
      children.push(quiet(`${line.done ? "The queue is empty." : "No prompts yet."} Write one above, or press o.`));
    } else {
      children.push(quiet("No prompt matches. Esc closes the search."));
    }
  });
  view.rowAt = at;

  return v_flex()
    .id("prompts")
    .flex_1()
    .min_h(0)
    .gap(6)
    .overflow_y_scrollbar()
    .track_scroll(view.scroll)
    .children(children);
}

// The place below a section's prompts where a drag can end.
function renderEnd(view, t, section) {
  const end = `${END}${section}`;
  return v_flex()
    .id(`slot-${end}`)
    .flex_none()
    .h(16)
    .on_mouse_move((_e, cx) => dragOver(view, end, section, cx))
    .when(view.over === end, (el) => el.child(dropLine(t)));
}

// A section's title line: an arrow, the name and how many prompts it has.
// A click folds or unfolds the section. Only Done has Clear, so a slip
// cannot empty the other sections.
function renderTitle(view, t, { section, count, open, row }, title, searching, first) {
  const toggle = h_flex()
    .id(`title-${section}`)
    .h(24)
    .px(4)
    .gap(4)
    .items_center()
    .rounded(6)
    .text_size(12)
    .text_color(t.muted)
    .cursor_pointer()
    .when(view.selected === row && view.handle.is_focused(), (el) => el.bg(t.selected))
    .hover((s) => s.bg(t.hover))
    .when(section === "done", (el) => el.tooltip("Done prompts are removed after 8 hours"))
    .on_click((_e, cx) => view.toggleSection(section, cx))
    .child(svg(`${ICONS}/chevron-${open ? "down" : "right"}.svg`).size(12))
    .child(`${title} (${count})`);
  return (
    h_flex()
      .id(`header-${section}`)
      .flex_none()
      .h(26)
      .when(!first, (el) => el.mt(4))
      .items_center()
      .justify_between()
      .child(toggle)
      // Clear removes every done prompt, also the ones a search hides.
      .when(section === "done" && open && !searching, (el) =>
        el.child(textButton(t, "done-clear", "Clear", "plain", (_e, cx) => clearDoneList(view, cx))),
      )
  );
}
