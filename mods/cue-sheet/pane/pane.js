// The cue sheet pane: its state, how it finds its project and registers
// itself, how it takes the keyboard, and how it stays in sync with its
// project's prompt file. What the person does is in the other files of
// this folder; what it looks like is in ui/.

import { View } from "gpui-kit";
import { InputState, ScrollHandle, TextareaState } from "gpui-base";
import {
  window as appWindow,
  checking,
  focused,
  nextCommand,
  notify,
  panes,
  props,
  readTextFile,
  run,
  settings,
  writeTextFile,
} from "herdr";
import {
  EDITOR_MAX_ROWS,
  ENTER,
  FIT_SHARE,
  FLASH_MS,
  MOD,
  NOTICE_MS,
  OUTSIDE,
  READ_EVERY,
  TICK_MS,
} from "../config.js";
import { headerRow } from "../lib/keys.js";
import { projectOfPane } from "../lib/project.js";
import { PromptFile } from "../lib/prompt-file.js";
import { beforeSubmit } from "../lib/textbox.js";
import { claim, findCue, rememberProject, without } from "../lib/registry.js";
import { repairSelection } from "../lib/rows.js";
import { words } from "../lib/search.js";
import { pruneDone, sections } from "../lib/store.js";
import { readChange, readProjects, readRegistry, writeChange, writeProjects, writeRegistry } from "../state.js";
import { renderPane } from "../ui/root.js";
import { findProject, liveRegistry, sheetPanes, sleep } from "./env.js";
import { add, saveEdit } from "./prompts.js";
import { keepSearch } from "./search.js";
import { SAMPLE_PROJECT, SAMPLE_SEARCH, SAMPLE_STORE, SAMPLE_UI } from "./sample.js";
import { adoptTerminal, trackTerminal } from "./terminal.js";

// Herdr's file functions, as lib/prompt-file.js expects them.
const HERDR_IO = {
  read: (path) => readTextFile(path),
  write: (path, text, expected) => writeTextFile(path, text, expected),
};

export class CueSheet extends View {
  init(_props, cx) {
    this.size = null;
    /** @type {import("../lib/project.js").Project | null | undefined} undefined until Git has answered, then the project, or null outside Git: then the pane closes. */
    this.project = undefined;
    /** Why Git could not answer, when it failed: then the pane stays and says so. */
    this.gitError = null;
    /** The project's prompt file, once the project is known. */
    this.file = null;
    /** A message for the person, such as a failed save, or null, and the button it may carry: `{ label, run(cx) }`. */
    this.notice = null;
    this.noticeAction = null;
    /** Marks the newest message shown by say(): see there. */
    this.said = null;
    /** This pane's last write, so it does not reload its own change. */
    this.stamp = null;
    this.ticks = 0;

    /** The prompt being edited, by id. */
    this.editing = null;
    /** The changes `u` can undo, oldest first: see pane/prompts.js. */
    this.undo = [];
    /** Which sections are folded. Only Done starts folded. */
    this.folded = { pinned: false, queue: false, done: true };
    /** The prompt being dragged, and the prompt or section end it is over. */
    this.drag = null;
    this.over = null;

    /** The terminal pane a paste goes to: the one the key was pressed in, or else the one used last in this tab. */
    this.lastTerminal = null;
    /** A button that shows a check for a moment, as "copy:<id>" or "paste:<id>". */
    this.flash = null;

    /** The row the keyboard acts on: a prompt id, or a section's title line (headerRow in lib/keys.js). */
    this.selected = null;
    /** The first key of a two-key sequence, the last key that did nothing, and whether the key list is shown. */
    this.pending = "";
    this.unknown = null;
    this.help = false;
    /** What the list drew last: see listRows(). */
    this.rows = [];
    this.rowAt = {};
    this.lists = {};
    this.sectionOf = {};
    this.scroll = ScrollHandle.new();
    /** The key list's scroll position, and the line the keys revealed last: see onHelpKey in pane/keyboard.js. */
    this.helpScroll = ScrollHandle.new();
    this.helpAt = 0;

    /** Has the keyboard while the list is used: the pane's "normal mode". */
    this.handle = cx.focus_handle();
    this.focused = { input: false, edit: false, search: false };
    /** What each text box held after and before its last change, and when: see textOf(). */
    this.texts = { input: { shown: "", before: "", at: 0 }, edit: { shown: "", before: "", at: 0 } };
    /** When a prompt was added last: see add() in pane/prompts.js. */
    this.addedAt = 0;
    this.input = this.textarea("input", "New prompt", (cx) => add(this, cx, "key"));
    this.edit = this.textarea("edit", "Prompt", (cx) => saveEdit(this, cx, "key"));
    /** The search line at the bottom, and whether it is shown: see pane/search.js. */
    this.search = this.searchLine();
    this.searchOpen = false;

    if (checking()) {
      this.project = SAMPLE_PROJECT;
      this.file = new PromptFile("", HERDR_IO);
      this.file.store = SAMPLE_STORE;
      this.file.loaded = true;
      Object.assign(this, SAMPLE_UI);
      this.search.set_value(SAMPLE_SEARCH);
      return;
    }

    // The pane opens from the terminal the key was pressed in.
    const at = focused();
    this.lastTerminal = props()?.terminal ?? (at?.terminal ? at.pane : null);
    // Panes that exist now: a pane opened a moment ago is not among them yet.
    const before = new Set(sheetPanes().map((pane) => pane.pane));
    cx.spawn((cx) => this.setUp(cx, before));
    cx.timer.every(TICK_MS, (cx) => this.tick(cx));
    cx.spawn((cx) => this.listen(cx));
  }

  render() {
    trackTerminal(this);
    return renderPane(this);
  }

  get store() {
    return this.file?.store ?? null;
  }

  get error() {
    return this.file?.error ?? null;
  }

  /** What the list is searched for, or "" while every prompt shows. */
  get query() {
    if (!this.searchOpen) return "";
    const text = this.search.value().trim();
    // Text without a word to look for, such as a lone accent, searches nothing.
    return words(text).length > 0 ? text : "";
  }

  promptOf(id) {
    return this.store?.prompts.find((prompt) => prompt.id === id) ?? null;
  }

  // ---- Setting up -------------------------------------------------------

  // A text area that grows with its text and tracks its own focus. Its
  // text is kept only by `submit`: Cmd+Enter, or Ctrl+Enter outside macOS.
  textarea(name, placeholder, submit) {
    const state = TextareaState.new({ placeholder });
    state.set_auto_grow(1, EDITOR_MAX_ROWS);
    state.on("change", (_e, cx) => {
      const text = this.texts[name];
      text.before = text.shown;
      text.shown = state.value();
      text.at = Date.now();
      cx.notify();
    });
    state.on("focus", (_e, cx) => {
      this.focused[name] = true;
      this.forgetKeys();
      cx.notify();
    });
    state.on("blur", (_e, cx) => {
      this.focused[name] = false;
      cx.notify();
    });
    state.on("submit", (e, cx) => {
      if (e.secondary) submit(cx);
    });
    return state;
  }

  // The one-line box of the search. The list follows it as it is typed in,
  // and Enter keeps the matches. Left empty, it closes.
  searchLine() {
    const state = InputState.new({ placeholder: "Search" });
    state.on("change", (_e, cx) => cx.notify());
    state.on("focus", (_e, cx) => {
      this.focused.search = true;
      this.forgetKeys();
      cx.notify();
    });
    state.on("blur", (_e, cx) => {
      this.focused.search = false;
      if (state.value().trim() === "") this.searchOpen = false;
      cx.notify();
    });
    state.on("submit", (_e, cx) => keepSearch(this, cx));
    return state;
  }

  /**
   * The text of a box as it was before the key that submits it. That key
   * also types a line break at the cursor: see lib/textbox.js.
   *
   * @param {"input" | "edit"} name
   * @param {"key" | "button" | undefined} by what asked for the text: the
   *   text area reporting the key, which typed a line break for sure, a
   *   button, which typed nothing, or the pane's own key handler outside
   *   macOS, which cannot tell
   */
  textOf(name, by) {
    const now = this[name].value();
    if (by === "button") return now;
    const { shown, before, at } = this.texts[name];
    const cursor = this[name].selected_range().start;
    return beforeSubmit({ now, shown, before, age: Date.now() - at, cursor, byKey: by === "key" });
  }

  /**
   * Puts `text` in a box, with the cursor after it: Herdr leaves the cursor
   * at the start. A change made here is not one the person typed.
   *
   * @param {"input" | "edit"} name
   */
  setText(name, text) {
    this[name].set_value(text);
    this[name].set_selected_range({ start: text.length, end: text.length });
    this.texts[name] = { shown: text, before: text, at: 0 };
  }

  // Finds the project, then this pane's own id, and registers the pair so
  // the launcher can find the pane later. Outside Git the pane closes.
  async setUp(cx, before) {
    const { cue, cwd } = props();
    // A pane restored after a restart is registered with its project, and
    // keeps it when its folder is gone.
    const shown = readRegistry()[cue]?.project ?? null;
    const { project, inFolder, error } = await projectOfPane(findProject, cwd, shown);
    this.gitError = error;
    this.project = project;
    if (cwd && inFolder !== undefined) writeProjects(rememberProject(readProjects(), cwd, inFolder, Date.now()));
    if (project) {
      this.file = new PromptFile(project.file, HERDR_IO, project.head);
      this.refresh(cx);
    }
    cx.notify();

    // After a restart the pane is already registered. A new pane finds
    // itself as the cue sheet that was not there when it started.
    let own = null;
    const opened = !liveRegistry()[cue];
    for (let i = 0; i < 40 && !own; i++) {
      const registry = liveRegistry();
      const taken = new Set(Object.values(registry).map((entry) => entry.pane));
      own =
        registry[cue]?.pane ??
        sheetPanes().find((pane) => !before.has(pane.pane) && !taken.has(pane.pane))?.pane ??
        null;
      if (!own) await sleep(cx, 50);
    }
    if (!own) return;

    // Outside Git there is no list to show: a pane the key just opened goes
    // and says why. A pane restored after a restart stays, with its header
    // saying why, and so does a pane whose Git failed.
    if (!project && (!opened || this.gitError)) return;
    if (!project) {
      writeRegistry(without(liveRegistry(), cue));
      run("pane.close", { pane: own });
      notify(OUTSIDE);
      return;
    }

    // A project already shown in this tab: the key was pressed from a folder
    // the launcher had not seen. It means "go into the open cue sheet", so
    // this pane makes way for it.
    const registry = liveRegistry();
    const tab = panes().find((pane) => pane.pane === own)?.tab;
    const inTab = sheetPanes()
      .filter((pane) => pane.tab === tab && pane.pane !== own)
      .map((pane) => pane.pane);
    const twin = opened ? findCue(registry, inTab, project.id) : null;
    if (twin) {
      writeRegistry(without(registry, cue));
      run("pane.close", { pane: own });
      run("pane.focus", { pane: registry[twin].pane });
      run(`${MOD}.${ENTER}`);
      return;
    }

    writeRegistry({ ...registry, [cue]: { pane: own, project: project.id } });
    // The name tells cue sheets of different projects apart.
    run("pane.rename", { pane: own, name: `Cue sheet: ${project.name}` });
    if (!opened) return;
    for (let i = 0; i < 40 && !this.size; i++) await sleep(cx, 50);
    if (this.size) {
      const zoom = Number(settings()?.zoom) || 1;
      const px = Math.round((this.size.width / zoom) * FIT_SHARE);
      run("pane.resize", { pane: own, direction: "right", px });
    }
    // A new pane takes the keyboard once its prompts are read.
    for (let i = 0; i < 40 && !this.file.loaded; i++) await sleep(cx, 50);
    this.enter(cx);
  }

  /** This pane's id in Herdr, once it has registered itself. */
  ownPane() {
    return readRegistry()[props()?.cue]?.pane ?? null;
  }

  /** The tab this pane is in, once it has registered itself. */
  ownTab() {
    const own = this.ownPane();
    return own ? (panes().find((pane) => pane.pane === own)?.tab ?? null) : null;
  }

  // A pane cannot ask Herdr which pane it is: it registers itself once,
  // when it opens. While it has the keyboard, though, the focused pane is
  // this one. So the registry is corrected here if Herdr ever gave the pane
  // another id, and the launcher can still find it.
  claim() {
    const cue = props()?.cue;
    const at = focused();
    if (!cue || !this.project || !at?.pane) return;
    if (panes().find((pane) => pane.pane === at.pane)?.mod !== MOD) return;
    const registry = liveRegistry();
    const next = claim(registry, cue, { pane: at.pane, project: this.project.id });
    if (next !== registry) writeRegistry(next);
  }

  // ---- The keyboard -----------------------------------------------------

  // Herdr says "focus" to this pane when pane navigation lands on it. The
  // launcher says ENTER to every cue sheet on screen after it moved
  // Herdr's focus to one of them: only that one takes the keyboard, and the
  // one in the key's tab pastes into the terminal the key was pressed in.
  async listen(cx) {
    for (;;) {
      const command = await nextCommand();
      if (command === "focus") {
        this.claim();
        this.enter(cx);
      } else if (command === ENTER) {
        adoptTerminal(this);
        await this.enterIfFocused(cx);
      }
    }
  }

  // Takes the keyboard when the pane is opened or reached: the list when it
  // has open prompts, else the new-prompt box.
  enter(cx) {
    const open = this.store ? sections(this.store) : null;
    if (open && !(open.pinned[0] ?? open.queue[0])) {
      this.input.focus();
      cx.notify();
      return;
    }
    this.handle.focus();
    this.forgetKeys();
    // A row still on screen stays selected, also a title line. Else the
    // first prompt on screen is: a folded section shows none.
    const first = (!this.folded.pinned && open?.pinned[0]) || (!this.folded.queue && open?.queue[0]) || null;
    if (first && !this.rows.includes(this.selected)) this.selected = first.id;
    cx.notify();
  }

  /** Drops the first key of a sequence and the note about a key that did nothing: the keyboard was elsewhere since. */
  forgetKeys() {
    this.pending = "";
    this.unknown = null;
  }

  // Takes the keyboard when Herdr's focused pane is this one. The focus move
  // and the command can arrive in either order, and closing the launcher can
  // take the keyboard back a moment later, so it looks for a short while.
  async enterIfFocused(cx) {
    for (let i = 0; i < 20; i++) {
      const own = this.ownPane();
      if (!own || focused()?.pane !== own) {
        await sleep(cx, 25);
        continue;
      }
      const typing = this.focused.input || this.focused.edit || this.focused.search;
      if (!this.handle.is_focused() && !typing) this.enter(cx);
      await sleep(cx, 50);
      if (this.handle.is_focused() || this.focused.input) return;
    }
  }

  /** Gives the keyboard to the list, with a row selected. */
  toList(cx) {
    this.handle.focus();
    this.forgetKeys();
    // With no row selected, the first prompt on screen is, else the first title line.
    if (!this.rows.includes(this.selected)) this.selected = repairSelection("", [], this.rows);
    cx.notify();
  }

  /** A click on the pane outside its controls gives the keyboard to the list. A text box in use keeps it. */
  clickPane(cx) {
    if (this.focused.input || this.focused.edit) return;
    this.toList(cx);
  }

  select(id, cx) {
    if (!id) return;
    this.selected = id;
    const at = this.rowAt[id];
    if (at !== undefined) this.scroll.scroll_to_item(at);
    cx.notify();
  }

  /** Folds a section when it is unfolded, and unfolds it when it is folded. */
  toggleSection(section, cx) {
    this.foldSection(section, !this.folded[section], cx);
  }

  /** Folds or unfolds a section, and selects its title line. A section already that way stays as it is. */
  foldSection(section, fold, cx) {
    // A search shows every prompt that matches, folded or not.
    if (this.query !== "") return this.say("Close the search with Esc to fold a section.", cx);
    if (this.folded[section] === fold) return;
    // An open edit keeps its section open: folded away, its box would keep
    // the keyboard where nobody sees it.
    if (fold && this.editing && this.sectionOf[this.editing] === section) {
      return this.say("Save or cancel the edit to fold this section.", cx);
    }
    this.folded[section] = fold;
    this.selected = headerRow(section);
    cx.notify();
  }

  /**
   * Called by the list before it draws its rows, with the open sections
   * and the rows the keyboard can select, top to bottom. A row can go away
   * under the selection: its prompt was removed, here or by another pane,
   * folded away or filtered out by a search. The selection then moves to a
   * row that is on screen: see repairSelection in lib/rows.js.
   */
  listRows(lists, rows) {
    this.lists = lists;
    this.sectionOf = {};
    for (const [section, prompts] of Object.entries(lists)) {
      for (const prompt of prompts) this.sectionOf[prompt.id] = section;
    }
    this.selected = repairSelection(this.selected, this.rows, rows);
    this.rows = rows;
    if (this.editing && !this.promptOf(this.editing)) this.editing = null;
  }

  /**
   * Closes an edit whose prompt was removed, or marked as done, by another
   * pane or in the file. What was typed goes to the new-prompt box when
   * that box is empty, and the pane says so.
   */
  dropStaleEdit(cx) {
    const id = this.editing;
    if (!id || !this.store) return;
    const prompt = this.promptOf(id);
    if (prompt && !prompt.done) return;
    const text = this.edit.value();
    this.editing = null;
    if (this.focused.edit) this.handle.focus();
    const kept = text.trim() !== "" && text !== prompt?.text && this.input.value().trim() === "";
    if (kept) this.setText("input", text);
    const where = kept ? " Your text is in the new-prompt box." : "";
    this.say(`The prompt you were editing was removed or marked as done.${where}`, cx);
  }

  // ---- The prompt file --------------------------------------------------

  /** Runs `job(cx)` after the file jobs already waiting. */
  fileJob(cx, job) {
    if (!this.file) return;
    cx.spawn(async (cx) => {
      await this.file.queue(() => job(cx));
    });
  }

  /**
   * Applies `op` to the prompts and saves, inside a file job. Tells the
   * other panes of the project, or shows a message when it fails.
   *
   * Redraws only when the list changed or the save failed.
   *
   * @returns {Promise<boolean>} false when nothing could be saved
   */
  async save(cx, op) {
    const before = this.file.store;
    const result = await this.file.change(op);
    if (result === "saved") {
      // A save clears an error message, but not a message with a button,
      // such as Undo: that one stays for its few seconds.
      if (!this.noticeAction) this.notice = null;
      this.stamp = `${Date.now()}-${props()?.cue}`;
      writeChange({ project: this.project.id, stamp: this.stamp });
    } else if (result === "gone") {
      this.notice = "The repository is gone. Nothing was saved.";
      this.noticeAction = null;
    } else if (result === "full") {
      this.notice = "The prompt list is full (1 MB). Nothing was saved.";
      this.noticeAction = null;
    } else if (result === "failed" && this.file.store) {
      this.notice = "The prompts could not be saved.";
      this.noticeAction = null;
    }
    this.dropStaleEdit(cx);
    // A change that was refused reads the file again: the list can be
    // another one also when the change itself then changes nothing.
    if (result !== "unchanged" || this.file.store !== before) cx.notify();
    return result === "saved" || result === "unchanged";
  }

  /** Applies `op` to the prompts and saves, after the file jobs already waiting. */
  change(cx, op) {
    this.fileJob(cx, (cx) => this.save(cx, op));
  }

  /** Reads the file, then drops the done prompts that are old enough. */
  refresh(cx) {
    this.fileJob(cx, async (cx) => {
      if (await this.file.read()) {
        this.dropStaleEdit(cx);
        cx.notify();
      }
      await this.save(cx, (store) => pruneDone(store, new Date()));
    });
  }

  tick(cx) {
    if (!this.project || appWindow()?.visible === false) return;
    // Also tracked on each redraw; the tick catches a terminal used between redraws.
    trackTerminal(this);
    this.ticks += 1;
    const changed = readChange();
    const elsewhere = changed?.project === this.project.id && changed.stamp !== this.stamp;
    if (elsewhere) this.stamp = changed.stamp;
    if (elsewhere || this.ticks % READ_EVERY === 0) this.refresh(cx);
  }

  // ---- Feedback ---------------------------------------------------------

  /** Shows a check on a button for a moment. */
  flashFor(key, cx) {
    this.flash = key;
    cx.notify();
    cx.timer.after(FLASH_MS, (cx) => {
      if (this.flash !== key) return;
      this.flash = null;
      cx.notify();
    });
  }

  /** Shows a message for a few seconds, with a button when `action` is `{ label, run(cx) }`. */
  say(text, cx, action = null) {
    this.notice = text;
    this.noticeAction = action;
    // A message said again starts its time again.
    const said = (this.said = {});
    cx.notify();
    cx.timer.after(NOTICE_MS, (cx) => {
      if (this.said !== said || this.notice !== text || this.noticeAction !== action) return;
      this.notice = null;
      this.noticeAction = null;
      cx.notify();
    });
  }
}
