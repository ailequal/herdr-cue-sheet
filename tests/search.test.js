import assert from "node:assert/strict";
import { test } from "node:test";
import { filterSections, markedLines, matchRanges, matches, words } from "../mods/cue-sheet/lib/search.js";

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

const found = (text, query) => matchRanges(text, query).map(({ start, end }) => text.slice(start, end));

test("matchRanges finds every place a word of the query is, as the text is written", () => {
  assert.deepEqual(found("Fix the tests, then fix more", "fix"), ["Fix", "fix"]);
  assert.deepEqual(found("Run the tests and fix what fails", "fix tests"), ["tests", "fix"]);
  assert.deepEqual(found("Update dependencies", "depend"), ["depend"]);
  assert.deepEqual(found("nothing here", "zzz"), []);
  assert.deepEqual(matchRanges("anything", ""), []);
  assert.deepEqual(matchRanges("anything", "  "), []);
});

test("matchRanges ignores case and accents, and keeps an accent with its letter", () => {
  assert.deepEqual(found("Perché il TEST è lento", "perche test"), ["Perché", "TEST"]);
  // The same word with the accent as a character of its own.
  const apart = "Perche\u0301 no";
  assert.deepEqual(found(apart, "perche"), ["Perche\u0301"]);
  assert.deepEqual(found("😀 café 😀", "cafe"), ["café"]);
});

test("matchRanges joins places that overlap or touch, in order", () => {
  assert.deepEqual(found("testing", "test sting"), ["testing"]);
  assert.deepEqual(found("abcabc", "abc"), ["abcabc"]);
  assert.deepEqual(matchRanges("a test, a cart", "cart test"), [
    { start: 2, end: 6 },
    { start: 10, end: 14 },
  ]);
});

test("matchRanges and matches agree on what matches", () => {
  const texts = ["Fix the build", "Perché il test è lento?", "line one\nline two", "use a.*b here"];
  for (const text of texts) {
    for (const query of ["fix", "perche", "one two", ".*", "nope"]) {
      const every = words(query).every((word) => matchRanges(text, word).length > 0);
      assert.equal(every, matches(text, query), `${JSON.stringify(text)} / ${query}`);
    }
  }
});

// The lines put back together, with spaces as typed.
const plain = (lines) =>
  lines
    .map((tokens) => tokens.map((pieces) => pieces.map((piece) => piece.text).join("")).join(""))
    .join("\n")
    .replaceAll("\u00a0", " ");
const marked = (lines) =>
  lines.flatMap((tokens) =>
    tokens.flatMap((pieces) => pieces.filter((piece) => piece.mark).map((piece) => piece.text)),
  );

test("markedLines keeps every character, line and space of the text", () => {
  const texts = [
    "Fix the tests, then fix more",
    "The checkout is slow.\nProfile it:\n  1. the cart total\n\nThen tell me.",
    "  leading and trailing  ",
    "two  spaces\tand a tab",
    "",
    "\n\n",
    `a ${"x".repeat(70)} long word`,
  ];
  for (const text of texts) {
    const lines = markedLines(text, matchRanges(text, "the fix x"));
    assert.equal(plain(lines), text.replaceAll("\t", " "), JSON.stringify(text));
    assert.equal(lines.length, text.split("\n").length);
  }
});

test("markedLines marks the matches and nothing else", () => {
  const text = "Run the tests and fix what fails";
  assert.deepEqual(marked(markedLines(text, matchRanges(text, "test fix"))), ["test", "fix"]);
  // A word is one unit that does not wrap: its spaces stay with it, unmarked.
  const [tokens] = markedLines("fix it", matchRanges("fix it", "fix"));
  assert.deepEqual(tokens, [
    [
      { text: "fix", mark: true },
      { text: "\u00a0", mark: false },
    ],
    [{ text: "it", mark: false }],
  ]);
  assert.deepEqual(markedLines("plain", []), [[[{ text: "plain", mark: false }]]]);
});

test("markedLines cuts a long word so it can wrap, and marks across the cut", () => {
  const text = `see https://example.com/docs/${"a".repeat(20)}/testing-guide now`;
  const lines = markedLines(text, matchRanges(text, "testing"));
  const pieces = lines[0];
  assert.ok(
    pieces.every(
      (token) =>
        token
          .map((piece) => piece.text)
          .join("")
          .replaceAll("\u00a0", "").length <= 24,
    ),
  );
  assert.equal(marked(lines).join(""), "testing");
  assert.equal(plain(lines), text);
});
