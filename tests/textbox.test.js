import assert from "node:assert/strict";
import { test } from "node:test";
import { SUBMIT_MS, beforeSubmit } from "../mods/cue-sheet/lib/textbox.js";

// The box as it is when the key is reported: `before` with `typed` put at
// `at`, the cursor after it, and the change `age` milliseconds old.
const pressed = (before, at, { typed = "\n", cut = 0, age = 1 } = {}) => {
  const now = before.slice(0, at) + typed + before.slice(at + cut);
  return { now, shown: now, before, age, cursor: at + typed.length };
};

test("the line break the key types is left out, wherever the cursor was", () => {
  const text = "first line\nsecond line";
  for (const at of [0, 5, 10, 11, text.length]) {
    assert.equal(beforeSubmit(pressed(text, at)), text, `cursor at ${at}`);
  }
});

test("line breaks the person typed stay", () => {
  const text = "one\n\ntwo\n";
  assert.equal(beforeSubmit(pressed(text, 4)), text);
  assert.equal(beforeSubmit(pressed(text, text.length)), text);
});

test("text that was selected when the key was pressed is kept", () => {
  // "second" is selected: the key replaces it with a line break.
  assert.equal(beforeSubmit(pressed("first second third", 6, { cut: 6 })), "first second third");
});

test("an empty box stays empty", () => {
  assert.equal(beforeSubmit(pressed("", 0)), "");
});

test("a button, which types nothing, saves the text as it is", () => {
  // The last change is the person's own, long before the click.
  const typed = pressed("line one", 8, { age: 4000 });
  assert.equal(beforeSubmit(typed), "line one\n");
  const never = { now: "text", shown: "text", before: "text", age: Date.now(), cursor: 4 };
  assert.equal(beforeSubmit(never), "text");
});

test("a letter typed right before the key is not taken for the key's line break", () => {
  assert.equal(beforeSubmit(pressed("tex", 3, { typed: "t" })), "text");
});

test("a change the box did not tell of leaves the text as it is", () => {
  // `shown` is not what the box holds: the record is out of date.
  const stale = { now: "new text\n", shown: "old", before: "older", age: 1, cursor: 9 };
  assert.equal(beforeSubmit(stale), "new text\n");
});

test("only a change made by the key itself counts", () => {
  assert.equal(beforeSubmit(pressed("a", 1, { age: SUBMIT_MS - 1 })), "a");
  assert.equal(beforeSubmit(pressed("a", 1, { age: SUBMIT_MS })), "a\n");
  assert.equal(beforeSubmit(pressed("a", 1, { age: -5 })), "a\n");
});

// A box whose record is from long ago, when the text area reports the key.
const untold = (now, cursor) => ({ now, shown: "other", before: "other", age: 9000, cursor, byKey: true });

test("when the box told of no change, the key's line break is still taken out", () => {
  assert.equal(beforeSubmit(untold("first\n line", 6)), "first line");
  assert.equal(beforeSubmit(untold("\n", 1)), "");
  assert.equal(beforeSubmit(untold("a\nb\n\nc", 4)), "a\nb\nc");
  // No line break before the cursor: nothing to take out.
  assert.equal(beforeSubmit(untold("a\nb", 3)), "a\nb");
});

test("a button never takes a line break out", () => {
  const clicked = { now: "a\n", shown: "a\n", before: "a", age: 9000, cursor: 2, byKey: false };
  assert.equal(beforeSubmit(clicked), "a\n");
});
