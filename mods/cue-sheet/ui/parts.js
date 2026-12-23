// The parts of the pane around the list: the project header, the box for a
// new prompt, the key list and the mode line at the bottom.

import { div } from "gpui-kit";
import { Input, h_flex, v_flex } from "gpui-base";
import { HELP } from "../lib/keys.js";
import { isMac, isSubmitKey } from "../pane/env.js";
import { toggleHelp } from "../pane/keyboard.js";
import { add, dropDraft } from "../pane/prompts.js";
import { clearSearch, found, openSearch } from "../pane/search.js";
import { textareaFrame } from "./controls.js";

/**
 * The project's name and folder. `project` is undefined while Git has not
 * answered; `gitError` says why Git failed, when it did.
 */
export function renderHeader(t, project, gitError) {
  let title = "";
  let detail = "";
  if (gitError) {
    title = "Git did not answer";
    detail = `${gitError} Close this pane and try again.`;
  } else if (project) {
    title = project.name;
    detail = project.folder;
  } else if (project === null) {
    title = "Not a Git repository";
    detail = "Open the cue sheet from a terminal inside a Git repository.";
  }
  return v_flex()
    .flex_none()
    .gap(2)
    .child(div().font_semibold().truncate().child(title))
    .child(div().text_size(11.5).text_color(t.dim).truncate().child(detail));
}

/** The box for a new prompt, with its Add button. */
export function renderEditor(view, t) {
  const empty = view.input.value().trim() === "";
  return (
    v_flex()
      .id("editor")
      .flex_none()
      .gap(6)
      // The box keeps its clicks: a click on the pane would take its keyboard.
      .on_click((_e, cx) => cx.stop_propagation())
      .on_key_down((e, cx) => {
        if (e.key === "escape") dropDraft(view, cx);
        else if (isSubmitKey(e)) add(view, cx);
        else return;
        cx.stop_propagation();
      })
      .child(textareaFrame(t, view.input, view.focused.input))
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .gap(8)
          .child(
            div()
              .flex_1()
              .min_w(0)
              .truncate()
              .text_size(11)
              .text_color(t.dim)
              .child(`${isMac() ? "Cmd" : "Ctrl"}+Enter to add, Esc to clear`),
          )
          .child(
            h_flex()
              .id("add")
              .flex_none()
              .h(26)
              .px(10)
              .items_center()
              .rounded(7)
              .text_size(12)
              .bg(empty ? t.raised : t.solid)
              .text_color(empty ? t.dim : t.solid_foreground)
              .when(!empty, (el) => el.cursor_pointer().hover((s) => s.opacity(0.88)))
              .on_click((_e, cx) => add(view, cx, "button"))
              .child("Add"),
          ),
      )
  );
}

/** The list of keys, shown for `?` in place of the prompts. The README holds the same list: see HELP in lib/keys.js. */
export function renderHelp(view, t) {
  const other = isMac() ? "Ctrl+Enter" : "Cmd+Enter";
  const rows = [];
  for (const group of HELP) {
    rows.push(
      div()
        .flex_none()
        .when(rows.length > 0, (el) => el.mt(8))
        .font_semibold()
        .text_color(t.foreground)
        .child(group.title),
    );
    for (const [keys, what] of group.rows) {
      rows.push(
        h_flex()
          .id(`help-${rows.length}`)
          .flex_none()
          .items_start()
          .gap(8)
          .child(
            div()
              .w(132)
              .flex_none()
              .text_color(t.accent)
              .child(keys.filter((key) => key !== other).join("  ")),
          )
          .child(div().flex_1().min_w(0).text_color(t.muted).child(what)),
      );
    }
  }
  return v_flex()
    .id("help")
    .flex_1()
    .min_h(0)
    .gap(4)
    .overflow_y_scrollbar()
    .track_scroll(view.helpScroll)
    .text_size(12)
    .children(rows);
}

/**
 * The bottom line: which mode has the keyboard, the key in progress, and a
 * key that did nothing. Its hints are buttons too, so the search and the
 * key list open with the mouse. While a search is open it holds the search
 * line, as in vim, and how many prompts match.
 */
export function renderMode(view, t) {
  const normal = view.handle.is_focused();
  const typing = view.focused.input || view.focused.edit;
  const mode = view.focused.search ? "SEARCH" : typing ? "INSERT" : normal ? "NORMAL" : "";
  const detail = view.pending || (view.unknown ? `no action: ${view.unknown}` : "");
  const label = div().flex_none().text_color(t.accent).child(mode);
  const line = h_flex()
    .id("mode-line")
    .flex_none()
    .min_h(16)
    .items_center()
    .gap(8)
    .text_size(11)
    .text_color(t.dim)
    // The line keeps its clicks. A click on the pane gives the keyboard to
    // the list, which would close a search that has no text yet.
    .on_click((_e, cx) => cx.stop_propagation());
  // Without prompts to show there is nothing to search and no key to list.
  if (!view.store) return line.child(label);

  const keys = (text) => hint(t, "hint-keys", text, "Show or hide the keys", (cx) => toggleHelp(view, cx));
  if (view.searchOpen) {
    const { shown, total } = found(view);
    return line
      .child(label)
      .child(renderSearch(view, t))
      .child(
        div()
          .flex_none()
          .child(detail || `${shown} of ${total}`),
      )
      .child(hint(t, "hint-search-close", "×", "Close the search", (cx) => clearSearch(view, cx)))
      .child(keys("?"));
  }
  const search = hint(t, "hint-search", "/ search", "Search the prompts", (cx) => {
    view.help = false;
    openSearch(view, cx);
  });
  return line
    .justify_between()
    .child(h_flex().gap(8).child(label).child(div().child(detail)))
    .child(
      view.help
        ? h_flex().flex_none().gap(4).child(div().child("j k scroll")).child(keys("Esc closes"))
        : h_flex().flex_none().gap(4).child(search).child(keys("? keys")),
    );
}

// A hint on the bottom line that is also a button. Its click does not
// reach the pane, which would give the keyboard to the list.
function hint(t, id, text, tip, onClick) {
  return div()
    .id(id)
    .flex_none()
    .px(4)
    .rounded(4)
    .cursor_pointer()
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip(tip)
    .on_click((_e, cx) => {
      onClick(cx);
      cx.stop_propagation();
    })
    .child(text);
}

// The search line: a slash, then the box, without a frame of its own.
function renderSearch(view, t) {
  return (
    h_flex()
      .id("search")
      .flex_1()
      .min_w(0)
      .items_center()
      .gap(2)
      // The box keeps its clicks: a click on the pane would take its keyboard.
      .on_click((_e, cx) => cx.stop_propagation())
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        clearSearch(view, cx);
        cx.stop_propagation();
      })
      .child(div().flex_none().text_color(t.foreground).child("/"))
      .child(
        Input.new(view.search)
          .flex_1()
          .min_w(0)
          .h(18)
          .px(0)
          .py(0)
          .border_0()
          .bg(t.surface)
          .text_size(11)
          .text_color(t.foreground),
      )
  );
}
