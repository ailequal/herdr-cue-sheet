import assert from "node:assert/strict";
import { test } from "node:test";
import { headerRow } from "../mods/cue-sheet/lib/keys.js";
import { listLines, repairSelection, rowsOf } from "../mods/cue-sheet/lib/rows.js";

const ORDER = ["pinned", "queue", "done"];
const OPEN = { pinned: false, queue: false, done: false };
const prompts = (...ids) => ids.map((id) => ({ id }));
const lists = (pinned, queue, done) => ({
  pinned: prompts(...pinned),
  queue: prompts(...queue),
  done: prompts(...done),
});
const kinds = (lines) =>
  lines.map((line) => (line.kind === "title" ? `${line.section}(${line.count})` : (line.row ?? line.kind)));
const [P, Q, D] = ORDER.map(headerRow);

test("each section with prompts has a title line, then its prompts", () => {
  const lines = listLines(lists(["a"], ["b", "c"], ["d"]), OPEN, false, ORDER);
  assert.deepEqual(kinds(lines), ["pinned(1)", "a", "queue(2)", "b", "c", "done(1)", "d"]);
  assert.deepEqual(rowsOf(lines), [P, "a", Q, "b", "c", D, "d"]);
});

test("a folded section shows its title only, and a section without prompts shows nothing", () => {
  const folded = { pinned: false, queue: true, done: true };
  const lines = listLines(lists([], ["b", "c"], ["d"]), folded, false, ORDER);
  assert.deepEqual(kinds(lines), ["queue(2)", "done(1)"]);
  assert.equal(lines[0].open, false);
});

test("a search unfolds every section", () => {
  const folded = { pinned: true, queue: true, done: true };
  assert.deepEqual(rowsOf(listLines(lists(["a"], ["b"], ["d"]), folded, true, ORDER)), [P, "a", Q, "b", D, "d"]);
});

test("with nothing open the list says so, above the done prompts", () => {
  assert.deepEqual(listLines(lists([], [], []), OPEN, false, ORDER), [{ kind: "empty", done: false }]);
  const lines = listLines(lists([], [], ["d"]), OPEN, false, ORDER);
  assert.deepEqual(kinds(lines), ["empty", "done(1)", "d"]);
  assert.equal(lines[0].done, true);
  // A folded section is not an empty one.
  assert.deepEqual(kinds(listLines(lists([], ["b"], []), { ...OPEN, queue: true }, false, ORDER)), ["queue(1)"]);
});

test("a search that finds nothing says so, and has no rows", () => {
  const lines = listLines(lists([], [], []), OPEN, true, ORDER);
  assert.deepEqual(lines, [{ kind: "none" }]);
  assert.deepEqual(rowsOf(lines), []);
});

const before = [P, "a", Q, "b", "c", "d", D];

test("a row still on screen stays selected, also a title line", () => {
  assert.equal(repairSelection("c", before, before), "c");
  assert.equal(repairSelection(Q, before, [Q, "b"]), Q);
  assert.equal(repairSelection(null, before, before), null);
});

test("a row that left hands over to the prompt below it, else to the one above", () => {
  assert.equal(repairSelection("b", before, [P, "a", Q, "c", "d", D]), "c");
  assert.equal(repairSelection("d", before, [P, "a", Q, "b", "c", D]), "c");
  // The whole queue folded away: the pinned prompt above is next.
  assert.equal(repairSelection("c", before, [P, "a", Q, D]), "a");
  // A prompt pinned into a folded section: the next one of the queue.
  assert.equal(repairSelection("b", [P, Q, "b", "c"], [P, Q, "c"]), "c");
});

test("a title is selected only when no prompt is on screen", () => {
  assert.equal(repairSelection("a", [Q, "a"], [D]), D);
  assert.equal(repairSelection("a", [Q, "a"], []), null);
  // A row the old list did not have: the first prompt.
  assert.equal(repairSelection("gone", before, [P, "a", Q, "b"]), "a");
});
