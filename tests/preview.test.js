import assert from "node:assert/strict";
import { test } from "node:test";
import { preview } from "../mods/cue-sheet/lib/preview.js";

test("a short prompt shows in full", () => {
  assert.deepEqual(preview("one\ntwo"), { text: "one\ntwo", clipped: false });
  assert.deepEqual(preview(""), { text: "", clipped: false });
});

test("a prompt with many lines shows its first lines", () => {
  assert.deepEqual(preview("1\n2\n3\n4", 2), { text: "1\n2…", clipped: true });
});

test("a long line is cut at the character limit, without trailing spaces", () => {
  assert.deepEqual(preview("abc def ghi", 6, 4), { text: "abc…", clipped: true });
});

test("a prompt exactly at the limits is not cut", () => {
  assert.deepEqual(preview("1\n2", 2, 3), { text: "1\n2", clipped: false });
});

test("a cut never lands between the two halves of one character", () => {
  const cut = preview(`${"a".repeat(399)}😀 and more`);
  assert.equal(cut.clipped, true);
  assert.equal(cut.text, `${"a".repeat(399)}…`);
  assert.equal(cut.text.isWellFormed(), true);
  // The same character fits whole one place earlier.
  assert.equal(preview(`${"a".repeat(398)}😀 and more`).text, `${"a".repeat(398)}😀…`);
});
