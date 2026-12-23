// What the person does to the prompts: add, edit, delete, pin, mark as done,
// move and undo. Each function takes the pane's view first and saves through
// it.

import { UNDO_LIMIT } from "../config.js";
import { afterRemoval, promptRows } from "../lib/keys.js";
import {
  addPrompt,
  editPrompt,
  freshId,
  movePrompt,
  removePrompt,
  sections,
  setDone,
  setPinned,
  takeOut,
  undoStep,
} from "../lib/store.js";
import { sleep } from "./env.js";
import { closeSearch, movesBlocked } from "./search.js";

/** @typedef {import("../lib/store.js").Store} Store */
/** @typedef {import("../lib/store.js").Undo} Undo */
/** @typedef {Undo | { kind: "draft", text: string }} Step what `u` can undo: a change of the prompts, or a draft dropped with Esc */

/** What the pane says when the key that adds is pressed on an empty box. */
const EMPTY = "The prompt is empty. Nothing was added.";

/**
 * Adds the text of the new-prompt box as a prompt. `by` says what asked,
 * "key" or "button": see textOf in pane/pane.js.
 */
export function add(view, cx, by) {
  if (!view.store) return;
  // Without the line break the key that adds types at the cursor.
  const text = view.textOf("input", by);
  if (text.trim() === "") {
    if (view.input.value() !== "") view.setText("input", "");
    // Outside macOS the key can be reported twice. The second time finds
    // the box just emptied by the first, which is not worth a message.
    if (Date.now() - view.addedAt > 300) view.say(EMPTY, cx);
    return;
  }
  view.addedAt = Date.now();
  view.setText("input", "");
  view.fileJob(cx, async (cx) => {
    let id = null;
    const saved = await view.save(cx, (store) => {
      id = freshId(store);
      return addPrompt(store, { id, text, now: new Date() });
    });
    if (!saved) {
      // The text goes back to the box when it could not be saved.
      putBack(view, text);
      return;
    }
    // The new prompt is the selected one: Esc then Enter pastes it. A
    // search closes and the Queue unfolds, so nothing hides the prompt.
    closeSearch(view);
    view.folded.queue = false;
    await selectSoon(view, id, cx);
  });
}

/** Drops the draft in the new-prompt box and goes back to the list. `u`, or Undo in the message, puts it back. */
export function dropDraft(view, cx) {
  const text = view.input.value();
  view.setText("input", "");
  if (view.notice === EMPTY) view.notice = null;
  view.toList(cx);
  if (text.trim() === "") return;
  remember(view, { kind: "draft", text });
  view.say("Draft dropped. Press u to undo.", cx, { label: "Undo", run: (cx) => undo(view, cx) });
}

/** Puts text back in the new-prompt box, above what was typed since. */
function putBack(view, text) {
  const typed = view.input.value();
  view.setText("input", typed.trim() === "" ? text : `${text}\n${typed}`);
}

/** Puts a dropped draft back in the new-prompt box, and goes into the box. */
function restoreDraft(view, text, cx) {
  putBack(view, text);
  view.input.focus();
  cx.notify();
}

/**
 * Opens the edit box on a prompt. An edit already open on this prompt keeps
 * its text. One open on another prompt is dropped: only saveEdit saves.
 */
export function startEdit(view, prompt, cx) {
  if (view.editing !== prompt.id) view.setText("edit", prompt.text);
  view.editing = prompt.id;
  view.selected = prompt.id;
  view.edit.focus();
  cx.notify();
}

/**
 * Saves the text in the edit box and goes back to the list. An empty box
 * changes nothing, because deleting has its own button. When the save
 * fails, the pane says why and the edit stays open with its text. `u`, or
 * Undo in the message, gives the prompt its earlier text back.
 * `by`: as for add.
 */
export function saveEdit(view, cx, by) {
  const id = view.editing;
  if (!id) return;
  // Without the line break the key that saves types at the cursor.
  const text = view.textOf("edit", by);
  if (text.trim() === "") return closeEdit(view, id, cx);
  view.setText("edit", text);
  view.fileJob(cx, async (cx) => {
    // The text the edit replaced, for undo, or null when it changed nothing.
    let before = null;
    const saved = await view.save(cx, (store) => {
      const next = editPrompt(store, id, text);
      before = next === store ? null : (store.prompts.find((prompt) => prompt.id === id)?.text ?? null);
      return next;
    });
    if (!saved) return;
    // Closed meanwhile: by Esc, or because the prompt went away.
    if (view.editing === id) closeEdit(view, id, cx);
    if (before === null) return;
    remember(view, { kind: "edit", id, text: before });
    view.say("Prompt edited. Press u to undo.", cx, { label: "Undo", run: (cx) => undo(view, cx) });
  });
}

/** Drops the changes in the edit box and goes back to the list. */
export function cancelEdit(view, cx) {
  if (view.editing) closeEdit(view, view.editing, cx);
}

function closeEdit(view, id, cx) {
  view.editing = null;
  view.selected = id;
  view.handle.focus();
  cx.notify();
}

/** Deletes a prompt at once. `u`, or Undo in the message, puts it back. */
export function remove(view, id, cx) {
  if (view.editing === id) view.editing = null;
  if (view.selected === id) view.selected = afterRemoval(promptRows(view.rows), id);
  cx.notify();
  removeWithUndo(view, () => [id], "Prompt deleted.", cx);
}

/** Removes every done prompt at once. `u`, or Undo in the message, puts them back. */
export function clearDoneList(view, cx) {
  removeWithUndo(
    view,
    (store) => store.prompts.filter((prompt) => prompt.done).map((prompt) => prompt.id),
    "Done prompts cleared.",
    cx,
  );
}

/** Pins or unpins a prompt, which moves it to the other section. */
export function togglePin(view, prompt, cx) {
  const pinned = !prompt.pinned;
  view.fileJob(cx, async (cx) => {
    let changed = false;
    const saved = await view.save(cx, (store) => {
      const next = setPinned(store, prompt.id, pinned);
      changed = next !== store;
      return next;
    });
    if (!saved || !changed) return;
    // The section the prompt lands in unfolds, and the list follows a
    // selected prompt there.
    view.folded[pinned ? "pinned" : "queue"] = false;
    cx.notify();
    if (view.selected === prompt.id) await selectSoon(view, prompt.id, cx);
  });
}

/** Marks a prompt as done, which `u` or Undo in the message undoes, or puts a done prompt back in the list. */
export function markDone(view, prompt, done, cx) {
  if (view.editing === prompt.id) view.editing = null;
  view.fileJob(cx, async (cx) => {
    let changed = false;
    let pinned = false;
    const saved = await view.save(cx, (store) => {
      pinned = store.prompts.some((item) => item.id === prompt.id && item.pinned);
      const next = setDone(store, prompt.id, done, new Date());
      changed = next !== store;
      return next;
    });
    if (!saved || !changed || !done) return;
    remember(view, { kind: "done", id: prompt.id, pinned });
    view.say("Marked as done. Press u to undo.", cx, { label: "Undo", run: (cx) => undo(view, cx) });
  });
}

/**
 * Undoes the newest step of this pane that can still be undone: an edit, a
 * delete, a Clear, a mark as done or a dropped draft. A change already undone
 * elsewhere is skipped.
 * With none left, puts the newest done prompt back in the list. The prompt
 * that came back is selected. When a save fails, the change stays for the
 * next `u`.
 */
export function undo(view, cx) {
  view.fileJob(cx, async (cx) => {
    // While the file cannot be read, nothing can be undone: the steps wait.
    if (!view.store) return;
    let back = null;
    while (!back && view.undo.length > 0) {
      const entry = view.undo[view.undo.length - 1];
      if (entry.kind === "draft") {
        view.undo = view.undo.filter((item) => item !== entry);
        view.notice = null;
        view.noticeAction = null;
        restoreDraft(view, entry.text, cx);
        return;
      }
      let changed = false;
      const saved = await view.save(cx, (store) => {
        const next = undoStep(store, entry, new Date());
        changed = next !== store;
        return next;
      });
      if (!saved) return;
      view.undo = view.undo.filter((item) => item !== entry);
      if (!changed) continue;
      // Of several prompts, the first that came back: an old done one can stay removed.
      back =
        entry.kind === "removed"
          ? (entry.items.find(({ prompt }) => view.promptOf(prompt.id))?.prompt.id ?? null)
          : entry.id;
    }
    if (!back) {
      const last = view.store ? sections(view.store).done[0] : null;
      if (!last || !(await view.save(cx, (store) => setDone(store, last.id, false, new Date())))) return;
      back = last.id;
    }
    // The message about the change that was just undone goes, and so does
    // a search, which could hide the prompt that came back.
    view.notice = null;
    view.noticeAction = null;
    closeSearch(view);
    // The prompt came back to Pinned or the Queue: a folded one opens.
    const section = view.promptOf(back)?.done ? "done" : view.promptOf(back)?.pinned ? "pinned" : "queue";
    view.folded[section] = false;
    await selectSoon(view, back, cx);
  });
}

/** Moves the selected prompt one place up or down inside its section. */
export function moveSelected(view, delta, cx) {
  if (movesBlocked(view, cx)) return;
  const id = view.selected;
  const list = view.lists[view.sectionOf[id]] ?? [];
  const other = list[list.findIndex((prompt) => prompt.id === id) + delta];
  if (!other) return;
  const place = delta > 0 ? "after" : "before";
  view.fileJob(cx, async (cx) => {
    // The list follows the prompt, also past the edge of the pane.
    if (await view.save(cx, (store) => movePrompt(store, id, other.id, place))) await selectSoon(view, id, cx);
  });
}

/**
 * Removes the prompts `pick` names in the file as it is when the change
 * runs, remembers them for undo, and says so with an Undo button.
 *
 * @param {(store: Store) => string[]} pick
 */
function removeWithUndo(view, pick, notice, cx) {
  view.fileJob(cx, async (cx) => {
    let items = [];
    const saved = await view.save(cx, (store) => {
      items = takeOut(store, pick(store));
      return items.reduce((next, { prompt }) => removePrompt(next, prompt.id), store);
    });
    if (!saved || items.length === 0) return;
    remember(view, { kind: "removed", items });
    view.say(`${notice} Press u to undo.`, cx, { label: "Undo", run: (cx) => undo(view, cx) });
  });
}

/** @param {Step} entry */
function remember(view, entry) {
  view.undo = [...view.undo, entry].slice(-UNDO_LIMIT);
}

/** Selects a prompt once the list has drawn it, and scrolls to it. */
async function selectSoon(view, id, cx) {
  view.selected = id;
  cx.notify();
  await sleep(cx, 50);
  view.select(id, cx);
}
