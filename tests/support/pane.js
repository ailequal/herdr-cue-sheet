// Opens the mod's real pane on the stand-in for Herdr (world.js), and drives
// it the way a person does: keys, typing and clicks.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dispatch, makeCx, pathTo, reset, settle, texts, world } from "./world.js";

const STUBS = {
  herdr: new URL("./herdr.js", import.meta.url).href,
  "gpui-kit": new URL("./kit.js", import.meta.url).href,
  "gpui-base": new URL("./base.js", import.meta.url).href,
};
registerHooks({
  resolve: (specifier, context, next) =>
    STUBS[specifier] ? { url: STUBS[specifier], shortCircuit: true } : next(specifier, context),
});

const { default: Main } = await import(new URL("../../mods/cue-sheet/main.js", import.meta.url).href);

const folders = [];

/** A new Git repository in a temporary folder. */
export function repository() {
  // realpath: on macOS the temporary folder is reached through a symlink.
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "cue-sheet-pane-")));
  folders.push(folder);
  execFileSync("git", ["init", "-q", "-b", "main", folder]);
  return folder;
}

export const removeRepositories = () => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true }));

const NAMED = new Set(["escape", "enter", "backspace", "delete", "up", "down", "left", "right"]);

// A key as Herdr reports it: "j", "J", "?", "escape", "shift-down".
function keyEvent(key) {
  const shift = key.startsWith("shift-");
  const name = shift ? key.slice(6) : key;
  if (NAMED.has(name)) return { key: name, modifiers: { shift } };
  return { key: key.toLowerCase(), key_char: key, modifiers: { shift: key !== key.toLowerCase() } };
}

/**
 * Opens a cue sheet from a terminal in `cwd`, as the key does, and waits
 * until it is set up. `before(world)` can prepare the app first.
 */
export async function openPane(cwd, { cue = "cue-1", before = null } = {}) {
  reset(cwd);
  world.props = { cue, cwd, terminal: "term-pane" };
  before?.(world);
  const view = new Main();
  view.init({}, makeCx());
  // Herdr lists the new pane a moment after the mod starts.
  world.panes.push({ pane: "cue-pane", tab: "tab", mod: "cue-sheet" });
  view.size = { width: 900, height: 600 };
  await settle();

  const pane = {
    view,
    world,
    draw: () => view.render(),
    /** The rows a key can select, top to bottom. */
    rows: () => (pane.draw(), view.rows),
    /** Everything the pane shows, as one text. */
    screen: () => texts(pane.draw()).join(" | "),
    /** What an element shows, by its id. */
    shows(id) {
      const path = pathTo(pane.draw(), (el) => el.$id === id);
      return path ? texts(path.at(-1)).join(" ") : null;
    },
    has: (id) => pathTo(pane.draw(), (el) => el.$id === id) !== null,
    /** The text of a prompt's card as drawn, piece by piece. */
    pieces(text) {
      const path = pathTo(pane.draw(), (el) => el.$id === `prompt-${pane.id(text)}`);
      return path ? texts(path.at(-1)) : null;
    },
    /** Which part has the keyboard. */
    mode: () =>
      world.focus === view.handle
        ? "list"
        : (["input", "edit", "search"].find((name) => world.focus === view[name]) ?? "none"),
    /** The prompts in the file, in its order. */
    stored() {
      const file = view.project?.file;
      return file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).prompts : [];
    },
    saved: () => pane.stored().map((prompt) => prompt.text),
    id: (text) => view.store.prompts.find((prompt) => prompt.text === text)?.id,
    /** Presses a key where the keyboard is. In a text box: "escape", "enter" or "cmd-enter". */
    async key(key) {
      const root = pane.draw();
      const box = world.focus;
      if (box === view.handle) {
        dispatch(
          pathTo(root, (el) => el.$focus === view.handle),
          "on_key_down",
          keyEvent(key),
        );
      } else if (key === "enter" || key === "cmd-enter") {
        box.$enter(key === "cmd-enter");
      } else {
        const path = pathTo(root, (el) => el.$state === box);
        assert.ok(path, `the box with the keyboard is not on screen for "${key}"`);
        dispatch(path, "on_key_down", keyEvent(key));
      }
      await settle();
    },
    /** Drags a prompt by its handle over another prompt, or over "end:<section>", and lets go. */
    async drag(id, over) {
      dispatch(
        pathTo(pane.draw(), (el) => el.$id === `grip-${id}`),
        "on_mouse_down",
        {},
      );
      const root = pane.draw();
      const slot = pathTo(root, (el) => el.$id === `slot-${over}`);
      assert.ok(slot, `no place to drop on "${over}"`);
      dispatch(slot, "on_mouse_move", {});
      dispatch([root], "on_window_mouse_up", {});
      await settle();
    },
    /** Reads the file again, as the pane does every few seconds. */
    async reload() {
      view.refresh(makeCx());
      await settle();
    },
    /** Whether the edit box is on screen. */
    editBox: () => view.editing !== null && pane.has(`editing-${view.editing}`),
    /**
     * Ctrl+Enter outside macOS. The pane reads the key itself there, in
     * case the text area does not report it, so it can arrive twice, in
     * either order.
     */
    async ctrlEnter(first) {
      const box = world.focus;
      const path = pathTo(pane.draw(), (el) => el.$state === box);
      const own = () =>
        dispatch(path, "on_key_down", { key: "enter", keystroke: "ctrl-enter", modifiers: { control: true } });
      if (first === "pane") own();
      box.$enter(true);
      if (first === "box") own();
      await settle();
    },
    async keys(...keys) {
      for (const key of keys) await pane.key(key);
    },
    /** Types into the box that has the keyboard. */
    type(text) {
      assert.ok(world.focus?.$type, "no text box has the keyboard");
      world.focus.$type(text);
    },
    /** Puts the cursor, or a selection, in the box that has the keyboard. */
    cursor: (start, end = start) => world.focus.set_selected_range({ start, end }),
    async click(id) {
      const path = pathTo(pane.draw(), (el) => el.$id === id);
      assert.ok(path, `nothing with the id "${id}" is on screen`);
      dispatch(path, "on_click", {});
      await settle();
    },
    /** Adds prompts through the new-prompt box, and leaves the keyboard in the list. */
    async add(...list) {
      for (const text of list) {
        view.input.focus();
        pane.type(text);
        await pane.key("cmd-enter");
      }
      await pane.key("escape");
    },
    /** Selects a prompt by its text, with the keyboard in the list. */
    select(text) {
      view.handle.focus();
      view.selected = pane.id(text);
      assert.ok(view.selected, `no prompt "${text}"`);
    },
  };
  return pane;
}

const { launch } = await import(new URL("../../mods/cue-sheet/launcher.js", import.meta.url).href);

/** Presses the mod's key, as Herdr does: it runs the launcher in a tiny overlay. */
export function pressKey() {
  const props = world.props;
  world.props = { overlay: "overlay-1" };
  launch();
  world.props = props;
}
