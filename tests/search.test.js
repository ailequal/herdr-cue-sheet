import assert from "node:assert/strict";
import { test } from "node:test";
import { filterSections, matches, words } from "../mods/cue-sheet/lib/search.js";

const prompt = (id, text) => ({ id, text });
const ids = (lists) => ({
  pinned: lists.pinned.map((p) => p.id).join(""),
  queue: lists.queue.map((p) => p.id).join(""),
  done: lists.done.map((p) => p.id).join(""),
});

const LISTS = {
  pinned: [prompt("a", "Run the tests and fix what fails.")],
  queue: [prompt("b", "Review the README"), prompt("c", "Perché il test è lento?\nCheck the CI cache.")],
  done: [prompt("d", "Fix the flaky test"), prompt("e", "Update dependencies")],
};

test("words splits a query on spaces and ignores case and accents", () => {
  assert.deepEqual(words("  Fix   TESTS "), ["fix", "tests"]);
  assert.deepEqual(words("Perché"), ["perche"]);
  assert.deepEqual(words(""), []);
  assert.deepEqual(words(" \n\t "), []);
});

test("a text matches when it holds every word, in any order", () => {
  assert.equal(matches("Run the tests and fix what fails.", "fix tests"), true);
  assert.equal(matches("Run the tests and fix what fails.", "tests fix"), true);
  assert.equal(matches("Run the tests and fix what fails.", "fix deploy"), false);
});

test("a word matches inside a longer word", () => {
  assert.equal(matches("Update dependencies", "depend"), true);
  assert.equal(matches("Update dependencies", "dependency"), false);
});

test("case and accents do not matter, on either side", () => {
  assert.equal(matches("Perché il test è lento?", "perche LENTO"), true);
  assert.equal(matches("perche il test e lento", "Perché"), true);
  assert.equal(matches("README", "readme"), true);
});

test("a match can span the lines of a prompt, and symbols are plain text", () => {
  assert.equal(matches("line one\nline two", "one two"), true);
  assert.equal(matches("use a.*b (regex) here", ".*"), true);
  assert.equal(matches("use a.*b (regex) here", "(regex)"), true);
  assert.equal(matches("abc", ".*"), false);
});

test("an empty query matches everything and returns the same sections", () => {
  assert.equal(matches("anything", ""), true);
  assert.equal(filterSections(LISTS, ""), LISTS);
  assert.equal(filterSections(LISTS, "   "), LISTS);
});

test("filterSections keeps the matches in their sections and their order", () => {
  assert.deepEqual(ids(filterSections(LISTS, "test")), { pinned: "a", queue: "c", done: "d" });
  assert.deepEqual(ids(filterSections(LISTS, "the")), { pinned: "a", queue: "bc", done: "d" });
  assert.deepEqual(ids(filterSections(LISTS, "fix test")), { pinned: "a", queue: "", done: "d" });
  assert.deepEqual(ids(filterSections(LISTS, "dependencies")), { pinned: "", queue: "", done: "e" });
});

test("filterSections gives empty sections when nothing matches, and leaves its argument alone", () => {
  const before = JSON.stringify(LISTS);
  assert.deepEqual(ids(filterSections(LISTS, "nothing-like-this")), { pinned: "", queue: "", done: "" });
  assert.equal(JSON.stringify(LISTS), before);
});

test("only the accents of Latin letters are ignored", () => {
  // In Japanese and Hindi a mark makes another letter.
  assert.equal(matches("がんばる", "かんはる"), false);
  assert.equal(matches("がんばる", "がんばる"), true);
  assert.equal(matches("की", "कु"), false);
  assert.equal(matches("Ångström", "angstrom"), true);
});

test("a query with nothing but an accent has no words", () => {
  assert.deepEqual(words("\u0301"), []);
  assert.deepEqual(words(" \u0300 \u0301 "), []);
});
