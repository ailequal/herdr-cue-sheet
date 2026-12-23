import assert from "node:assert/strict";
import { test } from "node:test";
import { PromptFile } from "../mods/cue-sheet/lib/prompt-file.js";
import {
  MAX_FILE_BYTES,
  addPrompt,
  editPrompt,
  emptyStore,
  removePrompt,
  serialize,
} from "../mods/cue-sheet/lib/store.js";

const now = new Date("2026-01-15T12:00:00.000Z");
const add = (id) => (store) => addPrompt(store, { id, text: `text ${id}`, now });
const ids = (file) => file.store.prompts.map((prompt) => prompt.id).join("");

// An in-memory disk that refuses a write based on an old text, as Herdr's
// writeTextFile does. `before` runs ahead of each write: another pane.
function disk(text = null) {
  const state = { text, reads: 0, writes: 0, failRead: false, before: null };
  state.io = {
    read: async () => {
      state.reads += 1;
      if (state.failRead) throw new Error("no access");
      return state.text;
    },
    write: async (_path, next, expected) => {
      state.before?.();
      if (state.text !== expected) throw new Error("The file changed outside Herdr.");
      state.writes += 1;
      state.text = next;
    },
  };
  return state;
}

test("a missing file reads as an empty list and is created on the first change", async () => {
  const d = disk();
  const file = new PromptFile("/p/.git/herdr-cue-sheet.json", d.io);
  assert.equal(await file.read(), true);
  assert.deepEqual(file.store, emptyStore());
  assert.equal(await file.change(add("a")), "saved");
  assert.equal(d.text, file.text);
  assert.equal(ids(file), "a");
});

test("read reports a change only when the text changed", async () => {
  const d = disk(serialize(add("a")(emptyStore())));
  const file = new PromptFile("/p", d.io);
  assert.equal(await file.read(), true);
  assert.equal(await file.read(), false);
  d.text = serialize(add("b")(emptyStore()));
  assert.equal(await file.read(), true);
  assert.equal(ids(file), "b");
});

test("a change that changes nothing does not write", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io);
  await file.read();
  assert.equal(await file.change((store) => store), "unchanged");
  assert.equal(d.writes, 0);
});

test("a change made elsewhere in the meantime is kept", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io);
  await file.read();
  // Another pane adds "x" right before this pane writes.
  d.before = () => {
    d.before = null;
    d.text = serialize(add("x")(emptyStore()));
  };
  assert.equal(await file.change(add("a")), "saved");
  assert.equal(ids(file), "xa");
  assert.equal(d.text, file.text);
});

test("a change gives up after three refused writes", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io);
  await file.read();
  let n = 0;
  d.before = () => {
    n += 1;
    d.text = serialize(add(`x${n}`)(emptyStore()));
  };
  assert.equal(await file.change(add("a")), "failed");
  assert.equal(d.writes, 0);
});

test("an unreadable file is never written", async () => {
  const d = disk("{ broken");
  const file = new PromptFile("/p", d.io);
  await file.read();
  assert.equal(file.store, null);
  assert.match(file.error, /not valid JSON/);
  assert.equal(await file.change(add("a")), "failed");
  assert.equal(d.text, "{ broken");
});

test("after a failed read the same text shows again", async () => {
  const text = serialize(add("a")(emptyStore()));
  const d = disk(text);
  const file = new PromptFile("/p", d.io);
  await file.read();
  d.failRead = true;
  assert.equal(await file.read(), true);
  assert.equal(file.store, null);
  d.failRead = false;
  assert.equal(await file.read(), true);
  assert.equal(ids(file), "a");
  assert.equal(file.error, null);
});

test("queued jobs run one at a time, in order", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io);
  await file.read();
  const runs = ["a", "b", "c"].map((id) => file.queue(() => file.change(add(id))));
  assert.deepEqual(await Promise.all(runs), ["saved", "saved", "saved"]);
  assert.equal(ids(file), "abc");
});

test("a failing job does not stop the queue", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io);
  await file.read();
  await assert.rejects(
    file.queue(async () => {
      throw new Error("boom");
    }),
  );
  assert.equal(await file.queue(() => file.change(add("a"))), "saved");
});

// A disk with several files: the prompt file, and Git's HEAD beside it.
function folder(files) {
  const state = { files: { ...files }, failRead: null };
  state.io = {
    read: async (path) => {
      if (path === state.failRead) throw new Error("no access");
      return state.files[path] ?? null;
    },
    write: async (path, next, expected) => {
      if ((state.files[path] ?? null) !== expected) throw new Error("The file changed outside Herdr.");
      state.files[path] = next;
    },
  };
  return state;
}
const FILE = "/p/.git/herdr-cue-sheet.json";
const HEAD = "/p/.git/HEAD";

test("the file is created while the repository's HEAD exists", async () => {
  const d = folder({ [HEAD]: "ref: refs/heads/main\n" });
  const file = new PromptFile(FILE, d.io, HEAD);
  await file.read();
  assert.equal(await file.change(add("a")), "saved");
  assert.equal(d.files[FILE], file.text);
});

test("the file is not created when the repository is gone", async () => {
  const d = folder({ [HEAD]: "ref: refs/heads/main\n" });
  const file = new PromptFile(FILE, d.io, HEAD);
  await file.read();
  await file.change(add("a"));
  // The Git folder is deleted, with the prompts in it, under an open pane.
  d.files = {};
  await file.read();
  assert.equal(ids(file), "");
  assert.equal(await file.change(add("b")), "gone");
  assert.deepEqual(d.files, {});
  assert.equal(ids(file), "");
  // After a new `git init` the pane saves again.
  d.files[HEAD] = "ref: refs/heads/main\n";
  assert.equal(await file.change(add("b")), "saved");
  assert.equal(ids(file), "b");
});

test("an existing file is saved without a look at HEAD, and a failed look does not stop the first save", async () => {
  const d = folder({ [FILE]: serialize(add("a")(emptyStore())) });
  const file = new PromptFile(FILE, d.io, HEAD);
  await file.read();
  assert.equal(await file.change(add("b")), "saved");
  assert.equal(ids(file), "ab");

  const locked = folder({});
  locked.failRead = HEAD;
  const fresh = new PromptFile(FILE, locked.io, HEAD);
  await fresh.read();
  assert.equal(await fresh.change(add("a")), "saved");
});

const long =
  (id, length, char = "x") =>
  (store) =>
    addPrompt(store, { id, text: char.repeat(length), now });
const bytes = (text) => Buffer.byteLength(text ?? "", "utf8");

test("a change that would take the file past its limit is not saved", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io, null, 1000);
  await file.read();
  assert.equal(await file.change(long("a", 500)), "saved");
  const before = d.text;
  assert.equal(await file.change(long("b", 500)), "full");
  assert.equal(d.text, before);
  assert.equal(ids(file), "a");
  // A smaller prompt still fits, and so does a shorter edit.
  assert.equal(await file.change(long("c", 100)), "saved");
  assert.equal(await file.change((store) => editPrompt(store, "a", "y".repeat(2000))), "full");
  assert.equal(await file.change((store) => editPrompt(store, "a", "short")), "saved");
  assert.equal(ids(file), "ac");
  assert.ok(bytes(d.text) <= 1000);
});

test("the limit counts bytes, not characters", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io, null, 1000);
  await file.read();
  // 400 characters of 3 bytes each.
  assert.equal(await file.change(long("a", 400, "€")), "full");
  assert.equal(d.text, null);
  assert.equal(await file.change(long("a", 400)), "saved");
});

test("the first save of a prompt past the limit creates no file", async () => {
  const d = folder({ [HEAD]: "ref: refs/heads/main\n" });
  const file = new PromptFile(FILE, d.io, HEAD, 1000);
  await file.read();
  assert.equal(await file.change(long("a", 5000)), "full");
  assert.equal(FILE in d.files, false);
});

test("a file already past its limit can be made smaller, and not larger", async () => {
  // Written by hand or by another program.
  const big = serialize(long("b", 900)(long("a", 900)(emptyStore())));
  const d = disk(big);
  const file = new PromptFile("/p", d.io, null, 1000);
  await file.read();
  assert.equal(ids(file), "ab");
  assert.equal(await file.change(long("c", 1)), "full");
  assert.equal(d.text, big);
  assert.equal(await file.change((store) => removePrompt(store, "a")), "saved");
  assert.ok(bytes(d.text) > 1000, "still past the limit after one removal");
  assert.equal(await file.change((store) => removePrompt(store, "b")), "saved");
  assert.equal(await file.change(long("c", 1)), "saved");
});

test("without a limit given, the file stays under what Herdr reads", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io);
  await file.read();
  assert.equal(await file.change(long("a", MAX_FILE_BYTES - 1000)), "saved");
  assert.equal(await file.change(long("b", 2000)), "full");
  assert.ok(bytes(d.text) <= MAX_FILE_BYTES);
  // Read again from the disk, the list is the one that was saved.
  const again = new PromptFile("/p", d.io);
  await again.read();
  assert.equal(ids(again), "a");
});

test("a refused write reads the file again, also when the change then changes nothing", async () => {
  const d = disk(serialize(add("b")(add("a")(emptyStore()))));
  const file = new PromptFile("/p", d.io);
  await file.read();
  const seen = file.store;
  // Another pane removes "a" right before this pane marks it.
  d.before = () => {
    d.before = null;
    d.text = serialize(add("b")(emptyStore()));
  };
  assert.equal(await file.change((store) => removePrompt(store, "a")), "unchanged");
  assert.notEqual(file.store, seen, "the caller can tell that the list is another one");
  assert.equal(ids(file), "b");
});

test("a file deleted under a loaded pane is not put back when its repository is gone", async () => {
  const d = folder({ [HEAD]: "ref: refs/heads/main\n", [FILE]: serialize(add("a")(emptyStore())) });
  const file = new PromptFile(FILE, d.io, HEAD);
  await file.read();
  d.files = {};
  // The write is refused, the file reads as missing, and HEAD is gone too.
  assert.equal(await file.change(add("b")), "gone");
  assert.deepEqual(d.files, {});
});

test("the limit is judged again after a refused write", async () => {
  const d = disk();
  const file = new PromptFile("/p", d.io, null, 1000);
  await file.read();
  // Another pane fills the file right before this pane writes.
  d.before = () => {
    d.before = null;
    d.text = serialize(long("x", 700)(emptyStore()));
  };
  assert.equal(await file.change(long("a", 400)), "full");
  assert.equal(ids(file), "x");
});
