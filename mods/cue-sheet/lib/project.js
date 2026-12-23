// Turns Git's answers into a project: what identifies it, what to show,
// and where its prompts are stored. No Herdr imports, so `node --test` can
// load this file.
//
// A project is one Git repository. Its prompts are stored in the Git folder
// its worktrees share (`git rev-parse --git-common-dir`), the way Git LFS
// and other Git tools keep their own data. Git never tracks, shows or
// cleans files there, and a clone does not copy them.

/** The prompt file, inside the shared Git folder. */
export const PROMPT_FILE = "herdr-cue-sheet.json";

/**
 * @typedef {object} Project
 * @property {string} id the shared Git folder: the same for every worktree
 * @property {string} name shown as the pane's title
 * @property {string} folder shown under the title: the main checkout, or the
 *   worktree when the repository has no main checkout
 * @property {string} file where the prompts are stored
 * @property {string} head Git's own HEAD file in that folder: while it
 *   exists, the repository does
 */

const trimSlashes = (path) => path.replace(/\/+$/, "");

/** The last part of a path. */
const lastPart = (path) => {
  const parts = trimSlashes(path).split("/").filter(Boolean);
  return parts[parts.length - 1] ?? path;
};

/**
 * Whether a failed `git rev-parse` means the folder is outside Git, and not
 * that Git failed for another reason. Git must run with `LC_ALL=C`, so its
 * message is in English.
 *
 * @param {number} code
 * @param {string} stderr
 */
export function outsideGit(code, stderr) {
  return code === 128 && /not a git repository/i.test(stderr);
}

/** What the pane says when Git is too old to name the Git folder. */
export const OLD_GIT = "Git 2.31 or later is needed.";

/**
 * The Git folder in the answer to `git rev-parse --path-format=absolute
 * --git-common-dir`, or null when the answer is not one full path. Git
 * older than 2.31 does not know `--path-format`: it prints the option back,
 * then a relative path, and still ends with success.
 *
 * @param {string} stdout
 * @returns {string | null}
 */
export function gitFolder(stdout) {
  const answer = stdout.trim();
  const full = answer.startsWith("/") || /^[A-Za-z]:[\\/]/.test(answer);
  return full && !answer.includes("\n") ? answer : null;
}

/**
 * The project of a folder, from two answers of Git run in that folder.
 *
 * @param {string | null} commonDir `git rev-parse --path-format=absolute --git-common-dir`, null when it failed
 * @param {string | null} toplevel `git rev-parse --show-toplevel`, null when it failed
 * @returns {Project | null} null outside a Git repository
 */
export function projectFromGit(commonDir, toplevel) {
  const id = trimSlashes(commonDir ?? "");
  if (!id) return null;
  const top = trimSlashes(toplevel ?? "") || null;
  // A normal repository and its worktrees share `<main checkout>/.git`. A
  // bare repository or a submodule keeps its Git folder elsewhere, so the
  // checkout Git was asked from is the one to show.
  const main = id.endsWith("/.git") && id.length > 5 ? id.slice(0, -5) : null;
  const folder = main ?? top ?? id;
  return {
    id,
    name: lastPart(folder).replace(/\.git$/, "") || folder,
    folder,
    file: `${id}/${PROMPT_FILE}`,
    head: `${id}/HEAD`,
  };
}

/**
 * The project a pane shows: the one of the folder it was opened from. A
 * pane restored after a restart showed a project before, and keeps it when
 * its folder no longer leads there, for example a worktree that was
 * removed. Git is then asked in the project's own Git folder.
 *
 * @param {(cwd: string | null) => Promise<Project | null>} find throws when Git could not answer
 * @param {string | null} cwd the folder the pane was opened from
 * @param {string | null} shown the id of the project the pane showed before a restart, or null for a new pane
 * @returns {Promise<{ project: Project | null, inFolder: string | null | undefined, error: string | null }>}
 *   `inFolder` is what Git said about `cwd` itself: a project id, null
 *   outside Git, or undefined when Git could not answer. `error` says why
 *   there is no project, when Git failed.
 */
export async function projectOfPane(find, cwd, shown) {
  let found = null;
  let error = null;
  try {
    found = await find(cwd);
  } catch (failure) {
    error = failure instanceof Error ? failure.message : String(failure);
  }
  const inFolder = error === null ? (found?.id ?? null) : undefined;
  if (found || !shown) return { project: found, inFolder, error };
  try {
    const kept = await find(shown);
    if (kept?.id === shown) return { project: kept, inFolder, error: null };
  } catch {
    // The repository is gone as well: what Git said about the folder stands.
  }
  return { project: null, inFolder, error };
}
