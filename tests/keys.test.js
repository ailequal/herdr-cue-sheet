import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  ACTIONS,
  HELP,
  HELP_LINES,
  afterRemoval,
  headerOf,
  headerRow,
  keyToken,
  neighbor,
  promptRows,
  scrollTarget,
  step,
} from "../mods/cue-sheet/lib/keys.js";

const none = { shift: false, control: false, alt: false, platform: false };
const press = (key, key_char, mods = {}) => ({ key, key_char, modifiers: { ...none, ...mods } });

test("keyToken reads a letter as the character it types", () => {
  assert.equal(keyToken(press("j", "j")), "j");
  assert.equal(keyToken(press("j", "J", { shift: true })), "J");
  assert.equal(keyToken(press("'", "?", { shift: true })), "?");
});

test("keyToken falls back to the key when no character is reported", () => {
  assert.equal(keyToken(press("g", undefined)), "g");
  assert.equal(keyToken(press("g", undefined, { shift: true })), "G");
});

test("keyToken names the keys that type nothing", () => {
  assert.equal(keyToken(press("escape", undefined)), "escape");
  assert.equal(keyToken(press("enter", "\n")), "enter");
  assert.equal(keyToken(press("down", undefined, { shift: true })), "shift-down");
});

test("keyToken leaves chords with Cmd, Ctrl or Alt alone", () => {
  assert.equal(keyToken(press("j", "j", { platform: true })), null);
  assert.equal(keyToken(press("enter", undefined, { control: true })), null);
  assert.equal(keyToken(press("j", "∆", { alt: true })), null);
});

test("keyToken ignores keys it has no word for", () => {
  assert.equal(keyToken(press("f5", undefined)), null);
  assert.equal(keyToken(press("space", " ")), null);
});

test("step runs a single key at once", () => {
  assert.deepEqual(step("", "j"), { pending: "", action: "down" });
  assert.deepEqual(step("", "up"), { pending: "", action: "up" });
  assert.deepEqual(step("", "G"), { pending: "", action: "last" });
  assert.deepEqual(step("", "enter"), { pending: "", action: "activate" });
  assert.deepEqual(step("", "shift-down"), { pending: "", action: "move-down" });
  assert.deepEqual(step("", "K"), { pending: "", action: "move-up" });
});

test("step waits for the second key of a sequence", () => {
  assert.deepEqual(step("", "d"), { pending: "d", action: null });
  assert.deepEqual(step("d", "d"), { pending: "", action: "delete" });
  assert.deepEqual(step("g", "g"), { pending: "", action: "first" });
  assert.deepEqual(step("y", "y"), { pending: "", action: "copy" });
  assert.deepEqual(step("", "z"), { pending: "", action: null });
});

test("step cancels a sequence on any other key, without running that key", () => {
  assert.deepEqual(step("d", "j"), { pending: "", action: null });
  assert.deepEqual(step("d", "escape"), { pending: "", action: null });
  assert.deepEqual(step("g", "G"), { pending: "", action: null });
});

test("step does nothing for a key without an action", () => {
  assert.deepEqual(step("", "w"), { pending: "", action: null });
});

// The word step() reads for a key as the help spells it.
const TOKEN = {
  "↓": "down",
  "↑": "up",
  "←": "left",
  "→": "right",
  Enter: "enter",
  Esc: "escape",
  Backspace: "backspace",
  Delete: "delete",
};
const SHIFTED = { "Shift+↓": "shift-down", "Shift+↑": "shift-up" };
const tokenOf = (key) => TOKEN[key] ?? SHIFTED[key] ?? key;

// What a key of the list does. Two lowercase letters, such as "gg", are a
// sequence of two presses.
const actionOf = (key) => {
  if (!/^[a-z]{2}$/.test(key)) return step("", tokenOf(key)).action;
  return step(step("", key[0]).pending, key[1]).action;
};

const listKeys = HELP.find((group) => group.title === "In the list").rows.flatMap(([keys]) => keys);

test("every key the help lists for the list does something", () => {
  for (const key of listKeys) assert.ok(actionOf(key), `"${key}" does nothing`);
});

test("the help lists a key for every action", () => {
  const reached = new Set(listKeys.map(actionOf));
  for (const action of ACTIONS) assert.ok(reached.has(action), `the help has no key for "${action}"`);
});

test("the keys of one help row do related things", () => {
  const pairs = {
    J: "move-down",
    K: "move-up",
    "Shift+↓": "move-down",
    "Shift+↑": "move-up",
    dd: "delete",
    Backspace: "delete",
    Delete: "delete",
    Enter: "activate",
    p: "paste",
    h: "fold",
    "←": "fold",
    l: "unfold",
    "→": "unfold",
  };
  for (const [key, action] of Object.entries(pairs)) assert.equal(actionOf(key), action);
});

test("the README lists the same keys as the pane, in the same order", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const block = readme.slice(readme.indexOf("<!-- keys:start -->"), readme.indexOf("<!-- keys:end -->"));
  assert.ok(block.length > 0, "the README has no key list between its markers");
  const groups = [];
  for (const line of block.split("\n")) {
    const title = line.match(/^\*\*(.+)\*\*$/);
    if (title) groups.push({ title: title[1], rows: [] });
    const row = line.match(/^\|(.+)\|(.+)\|$/);
    if (!row || row[1].includes("---") || row[1].trim() === "Key") continue;
    groups[groups.length - 1].rows.push([[...row[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]), row[2].trim()]);
  }
  assert.deepEqual(groups, HELP);
});

const rows = ["a", "b", "c"];

test("neighbor moves one row and stops at the ends", () => {
  assert.equal(neighbor(rows, "a", 1), "b");
  assert.equal(neighbor(rows, "c", 1), "c");
  assert.equal(neighbor(rows, "a", -1), "a");
});

test("neighbor starts from an end when nothing is selected", () => {
  assert.equal(neighbor(rows, null, 1), "a");
  assert.equal(neighbor(rows, "gone", -1), "c");
  assert.equal(neighbor([], null, 1), null);
});

test("afterRemoval picks the next row, else the one before", () => {
  assert.equal(afterRemoval(rows, "b"), "c");
  assert.equal(afterRemoval(rows, "c"), "b");
  assert.equal(afterRemoval(["a"], "a"), null);
  assert.equal(afterRemoval(rows, "gone"), "a");
});

test("the pane handles every action the keys can ask for", () => {
  const source = readFileSync(new URL("../mods/cue-sheet/pane/keyboard.js", import.meta.url), "utf8");
  const handled = new Set([...source.matchAll(/case "([a-z-]+)":/g)].map((match) => match[1]));
  for (const action of ACTIONS) assert.ok(handled.has(action), `no case for "${action}"`);
  for (const action of handled) assert.ok(ACTIONS.includes(action), `no key reaches "${action}"`);
});

test("the key list counts a line for each title and each row", () => {
  assert.equal(HELP_LINES, HELP.length + HELP.flatMap((group) => group.rows).length);
});

// A list of 30 lines of 20 pixels, with 200 pixels on screen: 10 lines.
const list = (offset, at = 0) => ({ at, lines: 30, offset, viewport: 200, content: 600 });

test("scrollTarget reveals the line past the edge the key moves to", () => {
  // At the top, lines 0 to 9 show: the next one down is past line 10.
  assert.equal(scrollTarget("down", list(0)), 11);
  // Scrolled 100 pixels, lines 5 to 14 show.
  assert.equal(scrollTarget("down", list(100, 11)), 16);
  assert.equal(scrollTarget("up", list(100, 16)), 4);
});

test("scrollTarget goes to the ends and stops there", () => {
  assert.equal(scrollTarget("first", list(300, 20)), 0);
  assert.equal(scrollTarget("last", list(0)), 29);
  assert.equal(scrollTarget("down", list(400, 29)), 29);
  assert.equal(scrollTarget("up", list(0, 0)), 0);
});

test("scrollTarget moves at least one line when the estimate is wrong or missing", () => {
  // The estimate says the edge is above the line revealed last.
  assert.equal(scrollTarget("down", { at: 20, lines: 30, offset: 0, viewport: 200, content: 600 }), 21);
  assert.equal(scrollTarget("up", { at: 3, lines: 30, offset: 400, viewport: 200, content: 600 }), 2);
  // Nothing measured yet.
  assert.equal(scrollTarget("down", { at: 4, lines: 30, offset: 0, viewport: 0, content: 0 }), 5);
  assert.equal(scrollTarget("up", { at: 4, lines: 30, offset: 0, viewport: 0, content: 0 }), 3);
  assert.equal(scrollTarget("down", { at: 0, lines: 0, offset: 0, viewport: 0, content: 0 }), 0);
});

test("pressing down again and again reaches the last line", () => {
  let at = 0;
  let offset = 0;
  for (let i = 0; i < 40; i++) {
    at = scrollTarget("down", list(offset, at));
    // Herdr scrolls just enough to show the line.
    offset = Math.min(400, Math.max(offset, (at + 1) * 20 - 200));
  }
  assert.equal(at, 29);
  assert.equal(offset, 400);
});

test("a section's title line is a row of its own, told apart from a prompt", () => {
  assert.equal(headerOf(headerRow("pinned")), "pinned");
  assert.equal(headerOf(headerRow("done")), "done");
  assert.equal(headerOf("k3v9x1ab"), null);
  assert.equal(headerOf(null), null);
});

const listed = [headerRow("pinned"), "a", headerRow("queue"), "b", "c", headerRow("done")];

test("promptRows leaves the title lines out", () => {
  assert.deepEqual(promptRows(listed), ["a", "b", "c"]);
  assert.deepEqual(promptRows([headerRow("done")]), []);
});

test("the keys walk over title lines, and a removed prompt hands over to a prompt", () => {
  assert.equal(neighbor(listed, "a", 1), headerRow("queue"));
  assert.equal(neighbor(listed, "b", -1), headerRow("queue"));
  // The last pinned prompt goes: the selection moves to the next prompt, not to a title.
  assert.equal(afterRemoval(promptRows(listed), "a"), "b");
  assert.equal(afterRemoval(promptRows(listed), "c"), "b");
  assert.equal(afterRemoval(promptRows([headerRow("queue"), "a"]), "a"), null);
});
