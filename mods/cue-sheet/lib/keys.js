// The keyboard map of the list, and the selection it moves. Pure: no Herdr
// imports, so `node --test` can load this file.
//
// The arrows, Enter, Esc and Backspace work as anyone expects. The letters
// follow vim, with each prompt as one line. `gg`, `yy` and `dd` are two
// keys: the first one waits for the second.

// Keys named by what is printed on them. The others are read as the
// character they type, so `J` and `?` work on every keyboard layout.
const NAMED = new Set(["up", "down", "left", "right", "enter", "escape", "backspace", "delete", "tab"]);

/**
 * A key press as one word: "j", "J", "?", "enter", "shift-down". Null for a
 * press the list does not read: a chord with Cmd, Ctrl or Alt belongs to
 * Herdr or the system.
 *
 * @param {{ key: string, key_char?: string, modifiers?: { shift?: boolean, control?: boolean, alt?: boolean, platform?: boolean } }} event
 */
export function keyToken(event) {
  const mods = event.modifiers ?? {};
  if (mods.control || mods.alt || mods.platform) return null;
  if (NAMED.has(event.key)) return mods.shift ? `shift-${event.key}` : event.key;
  const typed = event.key_char;
  if (typeof typed === "string" && typed.length === 1 && typed.trim() !== "") return typed;
  if (event.key.length !== 1) return null;
  return mods.shift ? event.key.toUpperCase() : event.key;
}

const SINGLE = {
  down: "down",
  j: "down",
  up: "up",
  k: "up",
  G: "last",
  h: "fold",
  left: "fold",
  l: "unfold",
  right: "unfold",
  enter: "activate",
  p: "paste",
  o: "new",
  i: "edit",
  x: "done",
  u: "undo",
  m: "pin",
  J: "move-down",
  "shift-down": "move-down",
  K: "move-up",
  "shift-up": "move-up",
  backspace: "delete",
  delete: "delete",
  q: "close",
  "?": "help",
  "/": "search",
  escape: "leave",
};

const SEQUENCE = {
  g: { g: "first" },
  y: { y: "copy" },
  d: { d: "delete" },
};

/**
 * Reads one key in the list.
 *
 * @param {string} pending the first key of a sequence still open, or ""
 * @param {string} token from keyToken
 * @returns {{ pending: string, action: string | null }} the action to run,
 *   if any, and the sequence left open. A key that does not finish the open
 *   sequence cancels it and does nothing else.
 */
export function step(pending, token) {
  if (pending) return { pending: "", action: SEQUENCE[pending]?.[token] ?? null };
  if (SEQUENCE[token]) return { pending: token, action: null };
  return { pending: "", action: SINGLE[token] ?? null };
}

/** Every action a key can ask for. */
export const ACTIONS = [
  ...new Set([...Object.values(SINGLE), ...Object.values(SEQUENCE).flatMap((second) => Object.values(second))]),
];

/**
 * Every key of the pane, in the order a person learns them. The pane shows
 * this list for `?`, and the README holds the same list: a test compares
 * the two, and checks that the list names every key that does something.
 *
 * Each row is `[keys, what it does]`. Cmd+Enter is the macOS key and
 * Ctrl+Enter the one elsewhere.
 */
/** @type {{ title: string, rows: [string[], string][] }[]} */
export const HELP = [
  {
    title: "In the list",
    rows: [
      [["↓", "↑", "j", "k"], "Move the selection"],
      [["gg", "G"], "Go to the top, the bottom of the list"],
      [["Enter", "p"], "Paste into the terminal"],
      [["h", "l", "←", "→"], "Fold, unfold the section of the selected row"],
      [["Enter"], "On a section title, fold or unfold the section"],
      [["yy"], "Copy"],
      [["o"], "Write a new prompt"],
      [["i"], "Edit the prompt"],
      [["x"], "Mark as done, or put a done prompt back"],
      [["u"], "Undo the last edit, delete, Clear, done or dropped draft"],
      [["m"], "Pin or unpin"],
      [["J", "K", "Shift+↓", "Shift+↑"], "Move the prompt down, up"],
      [["dd", "Backspace", "Delete"], "Delete the prompt, or clear the unfolded Done section"],
      [["/"], "Search the prompts"],
      [["Esc"], "Close the search, or go back to the terminal"],
      [["q"], "Close the pane"],
      [["?"], "Show or hide the keys"],
    ],
  },
  {
    title: "In a text box",
    rows: [
      [["Cmd+Enter", "Ctrl+Enter"], "Add the prompt, or save the edit"],
      [["Enter"], "Start a new line"],
      [["Esc"], "Go back to the list, and drop the draft or the edit"],
    ],
  },
  {
    title: "In the search line",
    rows: [
      [["Enter"], "Go to the list, with only the matches in it"],
      [["Esc"], "Close the search and show every prompt"],
    ],
  },
];

/** How many lines the key list has: a title and its rows for each group. */
export const HELP_LINES = HELP.reduce((count, group) => count + 1 + group.rows.length, 0);

/**
 * The line of a scrolling list to bring on screen for one key. Herdr can
 * only reveal a line, with the smallest scroll needed, and does not say
 * which lines are on screen. So the lines at the edges are estimated from
 * the scroll position, as if every line had the same height, and the one
 * to reveal lies a little past the edge.
 *
 * `at` is the line revealed last. Each key moves it at least one line, so a
 * wrong estimate costs a key press or two and never gets stuck.
 *
 * @param {"down" | "up" | "first" | "last"} action
 * @param {{ at: number, lines: number, offset: number, viewport: number, content: number }} state
 *   heights in pixels: how far the list has scrolled, the part on screen, and all of it
 * @returns {number} the line to reveal, from 0
 */
export function scrollTarget(action, { at, lines, offset, viewport, content }) {
  const last = Math.max(0, lines - 1);
  if (action === "first") return 0;
  if (action === "last") return last;
  const height = content > 0 && lines > 0 ? content / lines : 0;
  if (action === "down") {
    const bottom = height > 0 ? Math.floor((offset + viewport) / height) : at;
    return Math.min(last, Math.max(at + 1, bottom + 1));
  }
  const top = height > 0 ? Math.floor(offset / height) : at;
  return Math.max(0, Math.min(at - 1, top - 1));
}

// A row of the list is a prompt, by its id, or the title line of a
// section, as "header:<section>".
const HEADER = "header:";

/** The row of a section's title line. */
export const headerRow = (section) => `${HEADER}${section}`;

/** The section a row is the title line of, or null for a prompt. */
export const headerOf = (row) => (typeof row === "string" && row.startsWith(HEADER) ? row.slice(HEADER.length) : null);

/** The rows that are prompts, without the title lines. */
export const promptRows = (rows) => rows.filter((row) => headerOf(row) === null);

/**
 * The row `delta` steps from `current`, stopping at the ends. With nothing
 * selected, down picks the first row and up the last.
 *
 * @param {string[]} rows the ids on screen, top to bottom
 */
export function neighbor(rows, current, delta) {
  if (rows.length === 0) return null;
  const at = rows.indexOf(current);
  if (at < 0) return delta > 0 ? rows[0] : rows[rows.length - 1];
  return rows[Math.min(rows.length - 1, Math.max(0, at + delta))];
}

/** The row to select once `current` leaves the list: the next one, else the one before. */
export function afterRemoval(rows, current) {
  const at = rows.indexOf(current);
  if (at < 0) return rows[0] ?? null;
  return rows[at + 1] ?? rows[at - 1] ?? null;
}
