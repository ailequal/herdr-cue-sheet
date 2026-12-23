// Small building blocks shared by the parts of the pane. They take the
// theme `t` and know nothing about prompts.

import { div, svg } from "gpui-kit";
import { Textarea, h_flex } from "gpui-base";
import { ICONS } from "../config.js";

/** The frame around a text box. Its border shows whether it has the keyboard. */
export function textareaFrame(t, state, focused) {
  return Textarea.new(state)
    .w_full()
    .p(8)
    .rounded(8)
    .border_1()
    .border_color(focused ? t.accent : t.input)
    .bg(t.background)
    .text_size(13)
    .text_color(t.foreground);
}

/**
 * A small square button with an icon. A press on it never starts a drag,
 * and its click does not reach the card under it.
 */
export function iconButton(t, id, icon, label, onClick, active = false) {
  return div()
    .id(id)
    .size(22)
    .flex()
    .flex_none()
    .items_center()
    .justify_center()
    .rounded(6)
    .text_color(active ? t.accent : t.dim)
    .cursor_pointer()
    .hover((s) => s.bg(t.hover).text_color(active ? t.accent : t.foreground))
    .tooltip(label)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click((e, cx) => {
      onClick(e, cx);
      cx.stop_propagation();
    })
    .child(svg(`${ICONS}/${icon}.svg`).size(13));
}

/** A button with a word on it. `kind` is "primary", "danger" or "plain". */
export function textButton(t, id, label, kind, onClick) {
  const solid = kind === "primary";
  return h_flex()
    .id(id)
    .h(24)
    .px(9)
    .flex_none()
    .items_center()
    .rounded(6)
    .text_size(12)
    .bg(solid ? t.solid : t.surface)
    .text_color(solid ? t.solid_foreground : kind === "danger" ? t.blocked : t.foreground)
    .cursor_pointer()
    .hover((s) => s.opacity(0.85))
    .on_click((e, cx) => {
      onClick(e, cx);
      cx.stop_propagation();
    })
    .child(label);
}

/** The line where a dragged prompt would land. */
export function dropLine(t) {
  return div().flex_none().h(2).rounded(1).bg(t.accent);
}

/** One line of text for the person, such as an error. */
export function message(text, color) {
  return div().flex_none().text_size(12).text_color(color).child(text);
}
