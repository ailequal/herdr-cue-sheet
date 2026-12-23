// The whole pane: where its keys, clicks and drags are caught, and the
// order of its parts from top to bottom.

import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { checking } from "herdr";
import { drop, endDrag } from "../pane/drag.js";
import { onKey } from "../pane/keyboard.js";
import { message, textButton } from "./controls.js";
import { renderList } from "./list.js";
import { palette } from "./palette.js";
import { renderEditor, renderHeader, renderHelp, renderMode } from "./parts.js";

export function renderPane(view) {
  const t = palette();
  const project = view.project;
  const ready = Boolean(project) && Boolean(view.store);
  return (
    v_flex()
      .id("cue-sheet")
      .track_focus(view.handle)
      .on_key_down((e, cx) => onKey(view, e, cx))
      .on_click((_e, cx) => view.clickPane(cx))
      .on_size_change((size, cx) => {
        view.size = size;
        cx.notify();
      })
      // A drag ends wherever the button is released, also outside the list.
      .on_window_mouse_up("left", (_e, cx) => drop(view, cx))
      .on_window_mouse_move((e, cx) => {
        if (view.drag && e.pressed_button !== "left") endDrag(view, cx);
      })
      .size_full()
      .min_h(0)
      .bg(t.surface)
      .p(12)
      .gap(10)
      .text_size(13)
      .text_color(t.foreground)
      .child(renderHeader(t, project, view.gitError))
      .when(Boolean(project) && Boolean(view.error), (el) =>
        el
          .child(message(view.error, t.blocked))
          .child(message(`Fix or remove ${project?.file}. Nothing is written until then.`, t.muted)),
      )
      .when(ready, (el) =>
        el
          .child(renderEditor(view, t))
          .when(Boolean(view.notice), (el) => el.child(renderNotice(view, t)))
          .child(view.help ? renderHelp(view, t) : renderList(view, t))
          // `herdr-app check` draws the key list too, so it is checked.
          .when(checking(), (el) => el.child(renderHelp(view, t))),
      )
      .when(project !== undefined, (el) => el.child(renderMode(view, t)))
  );
}

// A message for a few seconds, with its button when it has one, such as
// Undo after a delete.
function renderNotice(view, t) {
  const action = view.noticeAction;
  if (!action) return message(view.notice, t.blocked);
  return h_flex()
    .flex_none()
    .items_center()
    .justify_between()
    .gap(8)
    .child(div().flex_1().min_w(0).text_size(12).text_color(t.muted).child(view.notice))
    .child(textButton(t, "notice-action", action.label, "plain", (_e, cx) => action.run(cx)));
}
