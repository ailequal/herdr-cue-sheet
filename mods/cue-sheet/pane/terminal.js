// The pane and the terminals beside it: copy, paste, and moving the
// keyboard back to a terminal.

import { focused, panes, run } from "herdr";
import { TRUST_PROJECT_MS } from "../config.js";
import { knownProject, rememberProject } from "../lib/registry.js";
import { readProjects, readTerminal, writeProjects } from "../state.js";
import { findProject } from "./env.js";

/** Remembers the terminal that has the focus, when it is in this pane's tab. */
export function trackTerminal(view) {
  const at = focused();
  if (!at?.terminal || !at.pane) return;
  const tab = view.ownTab();
  if (tab && at.tab !== tab) return;
  view.lastTerminal = at.pane;
}

/** Takes the terminal the key was pressed in, when it is in this pane's tab. */
export function adoptTerminal(view) {
  const last = readTerminal();
  const tab = view.ownTab();
  if (last && tab && last.tab === tab) view.lastTerminal = last.pane;
}

/**
 * The project id of a folder: from the cache when Git named it a moment
 * ago, else from Git, which also fills the cache. Throws when Git fails.
 *
 * @param {string | null} cwd
 * @returns {Promise<string | null>}
 */
async function projectOf(cwd) {
  const known = knownProject(readProjects(), cwd);
  if (known?.project && Date.now() - known.at < TRUST_PROJECT_MS) return known.project;
  const id = (await findProject(cwd))?.id ?? null;
  if (cwd) writeProjects(rememberProject(readProjects(), cwd, id, Date.now()));
  return id;
}

/** The terminal used last in this tab, or the tab's only terminal. */
export function pasteTarget(view) {
  const tab = view.ownTab();
  const terminals = panes().filter((pane) => pane.terminal && (!tab || pane.tab === tab));
  return terminals.find((pane) => pane.pane === view.lastTerminal) ?? (terminals.length === 1 ? terminals[0] : null);
}

export function copy(view, prompt, cx) {
  cx.write_to_clipboard(prompt.text);
  view.flashFor(`copy:${prompt.id}`, cx);
}

/**
 * Puts the prompt in the terminal's input without pressing Enter. It goes
 * through the clipboard, and only to a terminal of this pane's project.
 * A done prompt is not pasted: it has no paste button, and the keys follow.
 */
export function paste(view, prompt, cx) {
  if (prompt.done) {
    view.say("A done prompt is not pasted. Copy it with yy, or put it back with x.", cx);
    return;
  }
  const target = pasteTarget(view);
  if (!target) {
    view.say("Click the terminal to paste into, then paste again.", cx);
    return;
  }
  cx.spawn(async (cx) => {
    let project;
    try {
      project = await projectOf(target.cwd);
    } catch {
      view.say("Git did not answer for the last terminal. Nothing was pasted.", cx);
      return;
    }
    if (project !== view.project?.id) {
      view.say("The last terminal is in another project. Nothing was pasted.", cx);
      return;
    }
    cx.write_to_clipboard(prompt.text);
    run("pane.focus", { pane: target.pane });
    run("terminal.paste");
    view.flashFor(`paste:${prompt.id}`, cx);
  });
}

/** Puts the keyboard back in the terminal and leaves the pane open. */
export function leave(view) {
  const target = pasteTarget(view);
  if (target) run("pane.focus", { pane: target.pane });
  else run("pane.go", { direction: "left" });
}

/** Closes this pane. It has the keyboard, so it is the focused one when its id is unknown. */
export function closePane(view) {
  const own = view.ownPane();
  run("pane.close", own ? { pane: own } : {});
}
