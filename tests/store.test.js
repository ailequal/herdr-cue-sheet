import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DONE_TTL_MS,
  MAX_FILE_BYTES,
  VERSION,
  addPrompt,
  byteLength,
  editPrompt,
  emptyStore,
  freshId,
  movePrompt,
  newId,
  parse,
  pruneDone,
  removePrompt,
  restorePrompts,
  sections,
  serialize,
  setDone,
  setPinned,
  takeOut,
  undoStep,
} from "../mods/cue-sheet/lib/store.js";

const now = new Date("2026-01-15T12:00:00.000Z");
const idsOf = (list) => list.map((p) => p.id);
const at = (minutes) => new Date(now.getTime() + minutes * 60000);
const prompt = (id, extra = {}) => ({
  id,
  text: `text ${id}`,
  pinned: false,
  done: false,
  created_at: null,
  done_at: null,
  ...extra,
});

test("a missing or empty file is an empty store", () => {
  for (const text of [null, undefined, "", "  \n"]) {
    assert.deepEqual(parse(text), { store: emptyStore(), error: null });
  }
});

test("parse reads what serialize wrote", () => {
  const store = addPrompt(emptyStore(), { id: "a", text: "first\nsecond line", now });
  assert.deepEqual(parse(serialize(store)), { store, error: null });
});

test("serialize ends with a newline and indents by two spaces", () => {
  const text = serialize(emptyStore());
  assert.equal(text, '{\n  "version": 1,\n  "prompts": []\n}\n');
});

test("parse refuses text that is not JSON", () => {
  assert.equal(parse("{ not json").store, null);
  assert.match(parse("{ not json").error, /not valid JSON/);
});

test("parse refuses JSON without a list of prompts", () => {
  for (const text of ["[]", "42", '{"prompts": {}}', "null"]) {
    assert.equal(parse(text).store, null, text);
  }
});

test("parse refuses a file from a newer version", () => {
  const result = parse(JSON.stringify({ version: VERSION + 1, prompts: [] }));
  assert.equal(result.store, null);
  assert.match(result.error, /newer version/);
});

test("parse refuses a prompt it cannot read, so the file is never overwritten", () => {
  const broken = [{ text: "no id" }, { id: "a" }, { id: 1, text: "x" }, "text", null];
  for (const item of broken) {
    assert.equal(parse(JSON.stringify({ version: 1, prompts: [item] })).store, null, JSON.stringify(item));
  }
});

test("parse refuses two prompts with the same id", () => {
  const text = JSON.stringify({ version: 1, prompts: [prompt("a"), prompt("a")] });
  assert.equal(parse(text).store, null);
});

test("parse fills missing fields and keeps unknown ones", () => {
  const text = JSON.stringify({ version: 1, note: "mine", prompts: [{ id: "a", text: "x", color: "red" }] });
  const { store } = parse(text);
  assert.equal(store.note, "mine");
  assert.deepEqual(store.prompts[0], {
    id: "a",
    text: "x",
    color: "red",
    pinned: false,
    done: false,
    created_at: null,
    done_at: null,
  });
});

test("addPrompt appends at the end with the creation time", () => {
  const first = addPrompt(emptyStore(), { id: "a", text: "one", now });
  const second = addPrompt(first, { id: "b", text: "two", now });
  assert.deepEqual(
    second.prompts.map((p) => p.id),
    ["a", "b"],
  );
  assert.equal(second.prompts[1].created_at, "2026-01-15T12:00:00.000Z");
  assert.equal(first.prompts.length, 1);
});

test("addPrompt keeps inner line breaks and drops trailing space", () => {
  const store = addPrompt(emptyStore(), { id: "a", text: "  one\n\n  two  \n\n", now });
  assert.equal(store.prompts[0].text, "  one\n\n  two");
});

test("addPrompt ignores text with nothing in it", () => {
  const store = emptyStore();
  assert.equal(addPrompt(store, { id: "a", text: " \n\t ", now }), store);
});

test("pruneDone removes done prompts older than the limit", () => {
  const old = new Date(now.getTime() - DONE_TTL_MS - 1000).toISOString();
  const recent = new Date(now.getTime() - DONE_TTL_MS + 1000).toISOString();
  const store = {
    version: 1,
    prompts: [prompt("a"), prompt("b", { done: true, done_at: old }), prompt("c", { done: true, done_at: recent })],
  };
  assert.deepEqual(
    pruneDone(store, now).prompts.map((p) => p.id),
    ["a", "c"],
  );
});

test("pruneDone keeps a done prompt without a readable time", () => {
  const store = { version: 1, prompts: [prompt("a", { done: true }), prompt("b", { done: true, done_at: "soon" })] };
  assert.equal(pruneDone(store, now), store);
});

test("pruneDone returns the same store when nothing is old", () => {
  const store = { version: 1, prompts: [prompt("a")] };
  assert.equal(pruneDone(store, now), store);
});

test("sections puts pinned first and done last, newest done first", () => {
  const store = {
    version: 1,
    prompts: [
      prompt("a"),
      prompt("b", { pinned: true }),
      prompt("c", { done: true, done_at: "2026-01-15T10:00:00.000Z" }),
      prompt("d"),
      prompt("e", { done: true, done_at: "2026-01-15T11:00:00.000Z" }),
      prompt("f", { pinned: true }),
    ],
  };
  const view = sections(store);
  assert.deepEqual(idsOf(view.pinned), ["b", "f"]);
  assert.deepEqual(idsOf(view.queue), ["a", "d"]);
  assert.deepEqual(idsOf(view.done), ["e", "c"]);
});

test("newId gives a short non-empty id", () => {
  assert.match(newId(), /^[a-z0-9]{4,8}$/);
});

const abc = { version: 1, prompts: [prompt("a"), prompt("b"), prompt("c")] };
const order = (store) => store.prompts.map((p) => p.id).join("");

test("editPrompt replaces the text and keeps the rest", () => {
  const store = editPrompt(abc, "b", "new text\n");
  assert.equal(store.prompts[1].text, "new text");
  assert.equal(store.prompts[1].id, "b");
  assert.equal(abc.prompts[1].text, "text b");
});

test("editPrompt changes nothing for empty text, the same text or an unknown id", () => {
  assert.equal(editPrompt(abc, "b", "  \n"), abc);
  assert.equal(editPrompt(abc, "b", "text b"), abc);
  assert.equal(editPrompt(abc, "z", "x"), abc);
});

test("removePrompt removes one prompt", () => {
  assert.equal(order(removePrompt(abc, "b")), "ac");
  assert.equal(removePrompt(abc, "z"), abc);
});

test("movePrompt places a prompt before another", () => {
  assert.equal(order(movePrompt(abc, "c", "a", "before")), "cab");
  assert.equal(order(movePrompt(abc, "a", "c", "before")), "bac");
});

test("movePrompt places a prompt after another", () => {
  assert.equal(order(movePrompt(abc, "a", "c", "after")), "bca");
  assert.equal(order(movePrompt(abc, "c", "a", "after")), "acb");
});

test("movePrompt returns the same store when nothing moves", () => {
  assert.equal(movePrompt(abc, "a", "a", "before"), abc);
  assert.equal(movePrompt(abc, "a", "b", "before"), abc);
  assert.equal(movePrompt(abc, "b", "a", "after"), abc);
  assert.equal(movePrompt(abc, "z", "a", "before"), abc);
  assert.equal(movePrompt(abc, "a", "z", "before"), abc);
});

test("setPinned pins and unpins", () => {
  const pinned = setPinned(abc, "b", true);
  assert.equal(pinned.prompts[1].pinned, true);
  assert.equal(setPinned(pinned, "b", false).prompts[1].pinned, false);
  assert.equal(abc.prompts[1].pinned, false);
});

test("setPinned changes nothing when already there, unknown or done", () => {
  assert.equal(setPinned(abc, "b", false), abc);
  assert.equal(setPinned(abc, "z", true), abc);
  const done = setDone(abc, "b", true, now);
  assert.equal(setPinned(done, "b", true), done);
});

test("setDone marks the prompt, stamps the time and drops the pin", () => {
  const store = setDone(setPinned(abc, "b", true), "b", true, now);
  assert.deepEqual(
    { done: store.prompts[1].done, pinned: store.prompts[1].pinned, done_at: store.prompts[1].done_at },
    { done: true, pinned: false, done_at: "2026-01-15T12:00:00.000Z" },
  );
});

test("setDone restores a prompt to its place, without a pin", () => {
  const store = setDone(setDone(setPinned(abc, "b", true), "b", true, now), "b", false, now);
  assert.equal(order(store), "abc");
  assert.deepEqual(
    { done: store.prompts[1].done, pinned: store.prompts[1].pinned, done_at: store.prompts[1].done_at },
    { done: false, pinned: false, done_at: null },
  );
});

test("setDone changes nothing when already there or unknown", () => {
  assert.equal(setDone(abc, "b", false, now), abc);
  assert.equal(setDone(abc, "z", true, now), abc);
});

test("a whole session survives the file: every step reads back as written", () => {
  const steps = [
    (s) => addPrompt(s, { id: "a", text: "first", now: at(0) }),
    (s) => addPrompt(s, { id: "b", text: "second\nline", now: at(1) }),
    (s) => addPrompt(s, { id: "c", text: "third", now: at(2) }),
    (s) => setPinned(s, "c", true),
    (s) => movePrompt(s, "b", "a", "before"),
    (s) => editPrompt(s, "a", "first, edited"),
    (s) => setDone(s, "c", true, at(3)),
    (s) => setDone(s, "c", false, at(4)),
    (s) => setDone(s, "b", true, at(5)),
    (s) => removePrompt(s, "a"),
  ];
  let store = emptyStore();
  for (const next of steps) {
    store = next(store);
    assert.deepEqual(parse(serialize(store)), { store, error: null });
  }
  const view = sections(store);
  assert.deepEqual(
    view.queue.map((p) => p.id),
    ["c"],
  );
  assert.deepEqual(
    view.done.map((p) => p.id),
    ["b"],
  );
  assert.equal(view.queue[0].pinned, false);
  assert.equal(order(pruneDone(store, at(5 + 8 * 60 + 1))), "c");
});

const abcde = { version: 1, prompts: ["a", "b", "c", "d", "e"].map((id) => prompt(id)) };
const removeAll = (store, removed) => removed.reduce((next, { prompt: p }) => removePrompt(next, p.id), store);

test("takeOut gives the prompts with their places, in list order", () => {
  const removed = takeOut(abcde, ["d", "b", "z"]);
  assert.deepEqual(
    removed.map(({ prompt: p, index }) => [p.id, index]),
    [
      ["b", 1],
      ["d", 3],
    ],
  );
});

test("restorePrompts puts removed prompts back at their places", () => {
  const removed = takeOut(abcde, ["a", "c", "e"]);
  const store = restorePrompts(removeAll(abcde, removed), removed);
  assert.equal(order(store), "abcde");
  assert.deepEqual(store.prompts[2], abcde.prompts[2]);
});

test("restorePrompts appends when the list got shorter meanwhile", () => {
  const removed = takeOut(abcde, ["e"]);
  const shorter = removePrompt(removePrompt(removeAll(abcde, removed), "a"), "b");
  assert.equal(order(restorePrompts(shorter, removed)), "cde");
});

test("restorePrompts skips a prompt that is back already, and returns the same store when none comes back", () => {
  const removed = takeOut(abcde, ["b"]);
  assert.equal(restorePrompts(abcde, removed), abcde);
  assert.equal(restorePrompts(abcde, []), abcde);
});

test("undoStep puts removed prompts back or a done prompt back in the list", () => {
  const removed = takeOut(abcde, ["b"]);
  assert.equal(order(undoStep(removeAll(abcde, removed), { kind: "removed", items: removed }, now)), "abcde");
  const done = setDone(abcde, "c", true, now);
  const back = undoStep(done, { kind: "done", id: "c", pinned: false }, now);
  assert.equal(back.prompts[2].done, false);
  assert.equal(undoStep(back, { kind: "done", id: "c", pinned: false }, now), back);
});

test("undoStep gives a done prompt its pin back", () => {
  const done = setDone(setPinned(abcde, "c", true), "c", true, now);
  assert.equal(done.prompts[2].pinned, false);
  const back = undoStep(done, { kind: "done", id: "c", pinned: true }, now);
  assert.equal(back.prompts[2].pinned, true);
  assert.equal(back.prompts[2].done, false);
});

test("undoStep leaves out removed done prompts old enough for the cleanup", () => {
  const old = setDone(abcde, "a", true, at(-9 * 60));
  const recent = setDone(old, "b", true, at(-60));
  const removed = takeOut(recent, ["a", "b"]);
  const cleared = removeAll(recent, removed);
  // Only the recent one comes back; the Done section sorts by time, not by place.
  assert.equal(
    order(undoStep(cleared, { kind: "removed", items: removed }, now))
      .split("")
      .toSorted()
      .join(""),
    "bcde",
  );
  const onlyOld = takeOut(recent, ["a"]);
  const withoutOld = removeAll(recent, onlyOld);
  assert.equal(undoStep(withoutOld, { kind: "removed", items: onlyOld }, now), withoutOld);
});

test("byteLength counts a text as the file stores it, in UTF-8", () => {
  for (const text of ["", "plain", "è", "€", "日本語", "😀", "a😀b", "\ud83d", "\ude00x", "line\nbreak\t"]) {
    assert.equal(byteLength(text), Buffer.byteLength(text, "utf8"), JSON.stringify(text));
  }
  const store = addPrompt(emptyStore(), { id: "a", text: "naïve café 😀", now });
  assert.equal(byteLength(serialize(store)), Buffer.byteLength(serialize(store), "utf8"));
});

test("the size limit stays under what Herdr reads", () => {
  assert.ok(MAX_FILE_BYTES < 1024 * 1024);
});

test("newId is always 8 characters, also when the random number is short", (t) => {
  for (const value of [0, 0.5, 1 / 36, 0.123456789]) {
    t.mock.method(Math, "random", () => value);
    assert.match(newId(), /^[0-9a-z]{8}$/, `for ${value}`);
    t.mock.restoreAll();
  }
});

test("freshId skips an id the list already has", () => {
  const store = { version: VERSION, prompts: [prompt("taken001"), prompt("taken002")] };
  const made = ["taken001", "taken002", "free0001"];
  assert.equal(
    freshId(store, () => made.shift()),
    "free0001",
  );
  assert.equal(parse(serialize(addPrompt(store, { id: freshId(store), text: "x", now }))).error, null);
});

test("undoStep puts back the newer prompts of a Clear when the first one is too old", () => {
  const old = prompt("a", { done: true, done_at: at(-9 * 60).toISOString() });
  const recent = prompt("b", { done: true, done_at: at(-5).toISOString() });
  const undo = {
    kind: /** @type {const} */ ("removed"),
    items: [
      { prompt: old, index: 0 },
      { prompt: recent, index: 1 },
    ],
  };
  assert.deepEqual(idsOf(undoStep(emptyStore(), undo, now).prompts), ["b"]);
});

test("two removals are undone newest first, each to its place", () => {
  let store = { version: VERSION, prompts: [prompt("a"), prompt("b"), prompt("c")] };
  const first = { kind: /** @type {const} */ ("removed"), items: takeOut(store, ["b"]) };
  store = removePrompt(store, "b");
  const second = { kind: /** @type {const} */ ("removed"), items: takeOut(store, ["a"]) };
  store = removePrompt(store, "a");
  store = undoStep(store, second, now);
  assert.deepEqual(idsOf(store.prompts), ["a", "c"]);
  store = undoStep(store, first, now);
  assert.deepEqual(idsOf(store.prompts), ["a", "b", "c"]);
});

test("undoStep gives an edited prompt its earlier text", () => {
  const store = { version: VERSION, prompts: [prompt("a", { text: "new text", pinned: true }), prompt("b")] };
  const back = undoStep(store, { kind: "edit", id: "a", text: "old text" }, now);
  assert.equal(back.prompts[0].text, "old text");
  assert.equal(back.prompts[0].pinned, true, "nothing else changes");
  assert.equal(back.prompts[1], store.prompts[1]);
  // Nothing to undo: the text is the earlier one already, or the prompt is gone.
  assert.equal(undoStep(back, { kind: "edit", id: "a", text: "old text" }, now), back);
  assert.equal(undoStep(store, { kind: "edit", id: "gone", text: "x" }, now), store);
});
