// The prompts of one project and the file that holds them. Pure: no Herdr
// imports, so `node --test` can load this file. Every function returns a new
// store and leaves its argument alone.
//
// The file (where it is stored: see lib/project.js):
//
//   {
//     "version": 1,
//     "prompts": [
//       { "id": "k3j9x2ab", "text": "...", "pinned": false, "done": false,
//         "created_at": "2026-01-15T09:30:00.000Z", "done_at": null }
//     ]
//   }
//
// The order of `prompts` is the order of the list. Fields this version does
// not know are kept as they are.

/**
 * @typedef {object} Prompt
 * @property {string} id
 * @property {string} text
 * @property {boolean} pinned
 * @property {boolean} done
 * @property {string | null} created_at ISO 8601 time
 * @property {string | null} done_at ISO 8601 time, when it was marked as done
 */

/**
 * @typedef {object} Store
 * @property {number} version
 * @property {Prompt[]} prompts in the order of the list
 */

/** @typedef {{ prompt: Prompt, index: number }} Removed a removed prompt and its place in the list */

/**
 * @typedef {{ kind: "removed", items: Removed[] }
 *   | { kind: "done", id: string, pinned: boolean }
 *   | { kind: "edit", id: string, text: string }} Undo
 *   a change that `u` can undo; `pinned` is the pin a prompt lost when it
 *   was marked as done, and `text` the text a prompt had before an edit
 */

export const VERSION = 1;

/** Done prompts are removed this long after they were marked. */
export const DONE_TTL_MS = 8 * 60 * 60 * 1000;

/**
 * The file is never made larger than this, in bytes. Herdr reads a text
 * file up to 1 MiB (1,048,576 bytes): past that the pane could no longer
 * read its own list.
 */
export const MAX_FILE_BYTES = 1000 * 1000;

/**
 * The size of a text in bytes, as UTF-8: the way the file is stored.
 *
 * @param {string} text
 */
export function byteLength(text) {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) {
      // Two halves of one character, such as an emoji: 4 bytes together.
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** @returns {Store} */
export function emptyStore() {
  return { version: VERSION, prompts: [] };
}

/** A short random id for a new prompt: 8 characters. */
export function newId() {
  return Math.random().toString(36).slice(2, 10).padEnd(8, "0");
}

/**
 * An id no prompt of the store has. Two prompts with one id would make the
 * file unreadable.
 *
 * @param {Store} store
 * @param {() => string} [make]
 */
export function freshId(store, make = newId) {
  for (;;) {
    const id = make();
    if (!store.prompts.some((prompt) => prompt.id === id)) return id;
  }
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * Reads the file's text. A missing or empty file is an empty store.
 *
 * @param {string | null} text
 * @returns {{ store: Store, error: null } | { store: null, error: string }}
 *   On an error the file must not be written: it holds something this
 *   version cannot read, and saving would destroy it.
 */
export function parse(text) {
  if (text === null || text === undefined || text.trim() === "") return { store: emptyStore(), error: null };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { store: null, error: "The file is not valid JSON." };
  }
  if (!isObject(data) || !Array.isArray(data.prompts)) {
    return { store: null, error: "The file does not hold a list of prompts." };
  }
  if (typeof data.version === "number" && data.version > VERSION) {
    return { store: null, error: "The file was written by a newer version of the mod." };
  }
  const seen = new Set();
  const prompts = [];
  for (const item of data.prompts) {
    if (!isObject(item) || typeof item.id !== "string" || typeof item.text !== "string" || seen.has(item.id)) {
      return { store: null, error: "The file holds a prompt this version cannot read." };
    }
    seen.add(item.id);
    prompts.push({
      ...item,
      pinned: item.pinned === true,
      done: item.done === true,
      created_at: typeof item.created_at === "string" ? item.created_at : null,
      done_at: typeof item.done_at === "string" ? item.done_at : null,
    });
  }
  return { store: { ...data, version: VERSION, prompts }, error: null };
}

/**
 * The file's text for a store.
 *
 * @param {Store} store
 */
export function serialize(store) {
  return `${JSON.stringify(store, null, 2)}\n`;
}

/**
 * Adds a prompt at the end of the list. Text with nothing but spaces adds
 * nothing and returns the same store.
 *
 * @param {Store} store
 * @param {{ id: string, text: string, now: Date }} prompt
 * @returns {Store}
 */
export function addPrompt(store, { id, text, now }) {
  const clean = text.replace(/\s+$/, "");
  if (clean.trim() === "") return store;
  const prompt = { id, text: clean, pinned: false, done: false, created_at: now.toISOString(), done_at: null };
  return { ...store, prompts: [...store.prompts, prompt] };
}

/**
 * Replaces a prompt's text. Text with nothing but spaces, the same text or
 * an unknown id change nothing and return the same store.
 *
 * @param {Store} store
 * @param {string} id
 * @param {string} text
 * @returns {Store}
 */
export function editPrompt(store, id, text) {
  const clean = text.replace(/\s+$/, "");
  const current = store.prompts.find((prompt) => prompt.id === id);
  if (!current || clean.trim() === "" || clean === current.text) return store;
  return { ...store, prompts: store.prompts.map((prompt) => (prompt.id === id ? { ...prompt, text: clean } : prompt)) };
}

/**
 * Removes a prompt. An unknown id returns the same store.
 *
 * @param {Store} store
 * @param {string} id
 * @returns {Store}
 */
export function removePrompt(store, id) {
  const kept = store.prompts.filter((prompt) => prompt.id !== id);
  return kept.length === store.prompts.length ? store : { ...store, prompts: kept };
}

/**
 * Moves a prompt right before or right after another one. Returns the same
 * store when either id is unknown or the prompt is already there.
 *
 * @param {Store} store
 * @param {string} id the prompt to move
 * @param {string} target the prompt it lands next to
 * @param {"before" | "after"} place
 * @returns {Store}
 */
export function movePrompt(store, id, target, place) {
  if (id === target) return store;
  const moved = store.prompts.find((prompt) => prompt.id === id);
  if (!moved || !store.prompts.some((prompt) => prompt.id === target)) return store;
  const rest = store.prompts.filter((prompt) => prompt.id !== id);
  const at = rest.findIndex((prompt) => prompt.id === target) + (place === "after" ? 1 : 0);
  const prompts = [...rest.slice(0, at), moved, ...rest.slice(at)];
  if (prompts.every((prompt, index) => prompt === store.prompts[index])) return store;
  return { ...store, prompts };
}

/**
 * Pins or unpins a prompt. A done prompt cannot be pinned.
 *
 * @param {Store} store
 * @param {string} id
 * @param {boolean} pinned
 * @returns {Store}
 */
export function setPinned(store, id, pinned) {
  const current = store.prompts.find((prompt) => prompt.id === id);
  if (!current || current.done || current.pinned === pinned) return store;
  return { ...store, prompts: store.prompts.map((prompt) => (prompt.id === id ? { ...prompt, pinned } : prompt)) };
}

/**
 * Marks a prompt as done, or restores it. A done prompt loses its pin and
 * gets the time it was marked; a restored one goes back to its place in
 * the list.
 *
 * @param {Store} store
 * @param {string} id
 * @param {boolean} done
 * @param {Date} now
 * @returns {Store}
 */
export function setDone(store, id, done, now) {
  const current = store.prompts.find((prompt) => prompt.id === id);
  if (!current || current.done === done) return store;
  const next = done
    ? { ...current, done: true, pinned: false, done_at: now.toISOString() }
    : { ...current, done: false, done_at: null };
  return { ...store, prompts: store.prompts.map((prompt) => (prompt.id === id ? next : prompt)) };
}

/**
 * The prompts with the given ids and their places in the list, to put them
 * back with restorePrompts.
 *
 * @param {Store} store
 * @param {string[]} ids
 * @returns {Removed[]} in the order of the list
 */
export function takeOut(store, ids) {
  const wanted = new Set(ids);
  return store.prompts.flatMap((prompt, index) => (wanted.has(prompt.id) ? [{ prompt, index }] : []));
}

/**
 * Puts removed prompts back at their places, or at the end when the list
 * got shorter. A prompt whose id is in the list again is skipped. Returns
 * the same store when nothing comes back.
 *
 * @param {Store} store
 * @param {Removed[]} removed
 * @returns {Store}
 */
export function restorePrompts(store, removed) {
  const have = new Set(store.prompts.map((prompt) => prompt.id));
  const prompts = [...store.prompts];
  const ordered = removed.slice();
  ordered.sort((a, b) => a.index - b.index);
  for (const { prompt, index } of ordered) {
    if (have.has(prompt.id)) continue;
    prompts.splice(Math.min(index, prompts.length), 0, prompt);
    have.add(prompt.id);
  }
  return prompts.length === store.prompts.length ? store : { ...store, prompts };
}

/**
 * Undoes one change: puts removed prompts back, puts a done prompt back in
 * the list with its pin, or gives an edited prompt its earlier text. A
 * removed done prompt old enough for the cleanup stays removed. Returns the same store when there is nothing to
 * undo any more, for example because another pane already did it.
 *
 * @param {Store} store
 * @param {Undo} undo
 * @param {Date} now
 * @returns {Store}
 */
export function undoStep(store, undo, now) {
  if (undo.kind === "edit") return editPrompt(store, undo.id, undo.text);
  if (undo.kind === "done") {
    const back = setDone(store, undo.id, false, now);
    return back !== store && undo.pinned ? setPinned(back, undo.id, true) : back;
  }
  const fresh = pruneDone({ ...store, prompts: undo.items.map(({ prompt }) => prompt) }, now);
  const kept = new Set(fresh.prompts.map((prompt) => prompt.id));
  return restorePrompts(
    store,
    undo.items.filter(({ prompt }) => kept.has(prompt.id)),
  );
}

/**
 * Drops the done prompts marked longer ago than `ttl`. Returns the same
 * store when nothing is old enough.
 *
 * @param {Store} store
 * @param {Date} now
 * @param {number} [ttl] milliseconds
 * @returns {Store}
 */
export function pruneDone(store, now, ttl = DONE_TTL_MS) {
  const limit = now.getTime() - ttl;
  const kept = store.prompts.filter((prompt) => {
    if (!prompt.done || !prompt.done_at) return true;
    const at = Date.parse(prompt.done_at);
    return Number.isNaN(at) || at > limit;
  });
  return kept.length === store.prompts.length ? store : { ...store, prompts: kept };
}

/**
 * The list as the pane shows it, in its three sections: the pinned
 * prompts, the queue with the other open ones, and the done ones with the
 * newest first.
 *
 * @param {Store} store
 * @returns {{ pinned: Prompt[], queue: Prompt[], done: Prompt[] }}
 */
export function sections(store) {
  const open = store.prompts.filter((prompt) => !prompt.done);
  const done = store.prompts.filter((prompt) => prompt.done);
  done.sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
  return {
    pinned: open.filter((prompt) => prompt.pinned),
    queue: open.filter((prompt) => !prompt.pinned),
    done,
  };
}
