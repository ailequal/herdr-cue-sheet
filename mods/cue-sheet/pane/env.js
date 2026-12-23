// Small helpers that read Herdr's state or wait inside a task.

import { window as appWindow, exec, panes } from "herdr";
import { MOD } from "../config.js";
import { OLD_GIT, gitFolder, outsideGit, projectFromGit } from "../lib/project.js";
import { prune } from "../lib/registry.js";
import { readRegistry } from "../state.js";

/** Waits inside a task: mods have no setTimeout. */
export const sleep = (cx, ms) =>
  /** @type {Promise<void>} */ (new Promise((resolve) => cx.timer.after(ms, () => resolve())));

export const isMac = () => appWindow()?.platform === "macos";

/** Every cue sheet pane in the window. */
export const sheetPanes = () => panes().filter((pane) => pane.mod === MOD);

/** The registry without the panes that are gone. */
export const liveRegistry = () =>
  prune(
    readRegistry(),
    panes().map((pane) => pane.pane),
  );

/**
 * The project of the repository that holds `cwd`, or null outside Git.
 * Throws when Git could not answer: not installed, too old, too slow, or
 * failed for another reason, such as a folder Git does not trust.
 *
 * @param {string | null} cwd
 * @returns {Promise<import("../lib/project.js").Project | null>}
 */
export async function findProject(cwd) {
  if (!cwd) return null;
  // LC_ALL=C: Git's message tells "outside Git" apart, in English.
  const git = (args) => exec("env", ["LC_ALL=C", "git", ...args], { cwd, timeout: 5000 });
  const common = await git(["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  if (common.code !== 0) {
    if (outsideGit(common.code, common.stderr)) return null;
    throw new Error(common.stderr.trim().split("\n")[0] || `Git stopped with code ${common.code}.`);
  }
  const folder = gitFolder(common.stdout);
  if (!folder) throw new Error(OLD_GIT);
  // A bare repository has no checkout, and this fails there.
  const top = await git(["rev-parse", "--show-toplevel"]);
  return projectFromGit(folder, top.code === 0 ? top.stdout.trim() : null);
}

/**
 * The key that adds or saves is Cmd+Enter on macOS and Ctrl+Enter elsewhere.
 * A focused text area keeps it and reports a "submit" with `secondary` set.
 * Outside macOS the key itself is read too, in case it gets through.
 */
export const isSubmitKey = (e) => !isMac() && e.keystroke === "ctrl-enter";
