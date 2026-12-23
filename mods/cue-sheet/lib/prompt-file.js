// A project's prompt file: reads it, and applies changes to it one at a
// time without losing a change made somewhere else in the meantime.
//
// No Herdr imports: the pane hands in Herdr's file functions, and the tests
// hand in fakes. See tests/prompt-file.test.js.

import { MAX_FILE_BYTES, byteLength, parse, serialize } from "./store.js";

/** @typedef {import("./store.js").Store} Store */

// How often a change is tried again after the file changed underneath it.
const ATTEMPTS = 3;

export class PromptFile {
  /**
   * @param {string} path
   * @param {{ read: (path: string) => Promise<string | null>, write: (path: string, text: string, expected: string | null) => Promise<unknown> }} io
   *   `write` must refuse, by rejecting, when the file's text is no longer
   *   `expected` (null: the file must not exist). Herdr's writeTextFile does.
   * @param {string | null} [needs] a file that must exist for the prompt file
   *   to be created: Git's HEAD. Herdr creates missing folders on a write,
   *   so without it a pane left open would put a `.git` folder back after
   *   the repository was deleted.
   * @param {number} [limit] the file is not made larger than this, in bytes
   */
  constructor(path, io, needs = null, limit = MAX_FILE_BYTES) {
    this.path = path;
    this.io = io;
    this.needs = needs;
    this.limit = limit;
    /** @type {Store | null} The prompts, or null while the file is unread or unreadable: then nothing is written. */
    this.store = null;
    /** @type {string | null} The file's text the prompts were read from, or written as. */
    this.text = null;
    this.loaded = false;
    /** @type {string | null} Why the file cannot be used, for the person, or null. */
    this.error = null;
    this.tail = Promise.resolve();
  }

  /** Runs `job` after the jobs already waiting, and returns its result. */
  queue(job) {
    const run = this.tail.then(job);
    this.tail = run.catch(() => {});
    return run;
  }

  /**
   * Reads the file. Returns whether what the pane shows changed.
   * Call it through queue() unless a queued job already runs.
   */
  async read() {
    let text;
    try {
      text = await this.io.read(this.path);
    } catch {
      // Not loaded any more: the next read shows the file again, also when
      // its text is the one seen before the failure.
      this.loaded = false;
      this.store = null;
      this.error = "The file could not be read.";
      return true;
    }
    if (this.loaded && text === this.text) return false;
    const { store, error } = parse(text);
    this.loaded = true;
    this.text = text;
    this.store = store;
    this.error = error;
    return true;
  }

  /**
   * Applies `op` to the prompts and saves the result. When the file changed
   * since it was read, the write is refused: the file is read again and
   * `op` runs on the new prompts.
   * Call it through queue() unless a queued job already runs.
   *
   * @param {(store: Store) => Store} op returns the same store for "no change"
   * @returns {Promise<"saved" | "unchanged" | "failed" | "gone" | "full">}
   *   "gone": the file would be created, and the file it needs is missing.
   *   "full": the change would make the file larger than its limit.
   */
  async change(op) {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      if (!this.store) return "failed";
      const next = op(this.store);
      if (next === this.store) return "unchanged";
      const text = serialize(next);
      // A change that makes a file past its limit smaller is still saved,
      // so prompts can always be removed.
      const size = byteLength(text);
      if (size > this.limit && size > byteLength(this.text ?? "")) return "full";
      if (this.text === null && (await this.missing())) return "gone";
      try {
        await this.io.write(this.path, text, this.text);
      } catch {
        await this.read();
        continue;
      }
      this.store = next;
      this.text = text;
      return "saved";
    }
    return "failed";
  }

  /** Whether the file this one needs is missing. A read that fails does not count. */
  async missing() {
    if (!this.needs) return false;
    try {
      return (await this.io.read(this.needs)) === null;
    } catch {
      return false;
    }
  }
}
