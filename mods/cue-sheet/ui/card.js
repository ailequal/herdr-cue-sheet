// One prompt in the list: its text and the row of buttons under it, or the
// edit box in place of the whole card. A long prompt shows its start only,
// until it is selected.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { ICONS } from "../config.js";
import { preview } from "../lib/preview.js";
import { markedLines, matchRanges } from "../lib/search.js";
import { dragOver, startDrag } from "../pane/drag.js";
import { isMac, isSubmitKey } from "../pane/env.js";
import { cancelEdit, markDone, remove, saveEdit, startEdit, togglePin } from "../pane/prompts.js";
import { copy, paste } from "../pane/terminal.js";
import { dropLine, iconButton, textButton, textareaFrame } from "./controls.js";

export function renderCard(view, t, prompt, section) {
  const id = prompt.id;
  if (view.editing === id) return renderEditing(view, t, prompt);
  return v_flex()
    .id(`slot-${id}`)
    .flex_none()
    .gap(4)
    .on_mouse_move((_e, cx) => dragOver(view, id, section, cx))
    .when(view.over === id, (el) => el.child(dropLine(t)))
    .child(
      v_flex()
        .id(`prompt-${id}`)
        .p(8)
        .gap(6)
        .rounded(8)
        .border_1()
        .border_color(view.selected === id && view.handle.is_focused() ? t.accent : t.raised)
        .bg(t.raised)
        .on_click((_e, cx) => {
          view.selected = id;
          view.handle.focus();
          cx.notify();
        })
        .when(view.drag === id, (el) => el.opacity(0.5))
        .child(renderText(view, t, prompt, view.selected === id ? prompt.text : preview(prompt.text).text))
        .child(renderActions(view, t, prompt, section)),
    );
}

/** A text longer than this is drawn without marks: each marked word is an element of its own. */
const MARK_LIMIT = 4000;

// The prompt's text. During a search, the words that match are marked.
function renderText(view, t, prompt, text) {
  const ranges = view.query !== "" && text.length <= MARK_LIMIT ? matchRanges(text, view.query) : [];
  const box = div().when(prompt.done, (el) => el.text_color(t.muted));
  if (ranges.length === 0) return box.child(text);
  // Plain text cannot color a part of itself. So the text is drawn word
  // by word, in rows that wrap, with a background behind the marked parts.
  const mark = t.accent.length === 7 ? `${t.accent}55` : t.accent;
  const rows = markedLines(text, ranges).map((words) => {
    if (words.length === 0) return div().child("\u00a0");
    return h_flex()
      .flex_wrap()
      .children(
        words.map((pieces) =>
          h_flex()
            .flex_none()
            .whitespace_nowrap()
            .children(pieces.map((piece) => (piece.mark ? div().bg(mark).child(piece.text) : piece.text))),
        ),
      );
  });
  return box.child(v_flex().children(rows));
}

function renderEditing(view, t, prompt) {
  return (
    v_flex()
      .id(`editing-${prompt.id}`)
      .flex_none()
      .p(8)
      .gap(6)
      .rounded(8)
      .bg(t.raised)
      // The box keeps its clicks: a click on the pane would take its keyboard.
      .on_click((_e, cx) => cx.stop_propagation())
      .on_key_down((e, cx) => {
        if (e.key === "escape") cancelEdit(view, cx);
        else if (isSubmitKey(e)) saveEdit(view, cx);
        else return;
        cx.stop_propagation();
      })
      .child(textareaFrame(t, view.edit, view.focused.edit))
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
              .child(`${isMac() ? "Cmd" : "Ctrl"}+Enter to save, Esc to cancel`),
          )
          .child(
            h_flex()
              .flex_none()
              .gap(6)
              .child(textButton(t, `edit-cancel-${prompt.id}`, "Cancel", "plain", (_e, cx) => cancelEdit(view, cx)))
              .child(
                textButton(t, `edit-save-${prompt.id}`, "Save", "primary", (_e, cx) => saveEdit(view, cx, "button")),
              ),
          ),
      )
  );
}

// The row under a prompt's text.
function renderActions(view, t, prompt, section) {
  const id = prompt.id;
  const trash = iconButton(t, `delete-${id}`, "trash", "Delete", (_e, cx) => remove(view, id, cx));
  // A button that turns into a check right after it did its job.
  const flashing = (kind, label, onClick) => {
    const on = view.flash === `${kind}:${id}`;
    return iconButton(t, `${kind}-${id}`, on ? "check" : kind, label, onClick, on);
  };
  const copyButton = flashing("copy", "Copy", (_e, cx) => copy(view, prompt, cx));

  if (prompt.done) {
    const restore = iconButton(t, `restore-${id}`, "restore", "Back to the list", (_e, cx) =>
      markDone(view, prompt, false, cx),
    );
    return h_flex()
      .items_center()
      .justify_between()
      .child(copyButton)
      .child(h_flex().gap(2).child(restore).child(trash));
  }

  const pin = iconButton(
    t,
    `pin-${id}`,
    "pin",
    prompt.pinned ? "Unpin" : "Pin to the top",
    (_e, cx) => togglePin(view, prompt, cx),
    prompt.pinned,
  );
  return h_flex()
    .items_center()
    .justify_between()
    .child(
      h_flex()
        .gap(2)
        .child(renderGrip(view, t, id, section))
        .child(flashing("paste", "Paste into the terminal", (_e, cx) => paste(view, prompt, cx)))
        .child(copyButton),
    )
    .child(
      h_flex()
        .gap(2)
        .child(pin)
        .child(iconButton(t, `done-${id}`, "check", "Mark as done", (_e, cx) => markDone(view, prompt, true, cx)))
        .child(iconButton(t, `edit-${id}`, "edit", "Edit", (_e, cx) => startEdit(view, prompt, cx)))
        .child(trash),
    );
}

// The handle a drag starts from.
function renderGrip(view, t, id, section) {
  return div()
    .id(`grip-${id}`)
    .size(22)
    .flex()
    .flex_none()
    .items_center()
    .justify_center()
    .rounded(6)
    .text_color(t.dim)
    .cursor_grab()
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip("Drag to reorder")
    .on_mouse_down("left", (_e, cx) => {
      startDrag(view, id, section, cx);
      cx.stop_propagation();
    })
    .child(svg(`${ICONS}/grip.svg`).size(13));
}
