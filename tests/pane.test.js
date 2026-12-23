// Runs the mod's real pane on a stand-in for Herdr, with real files and
// real Git, and drives it with keys, typing and clicks. See support/.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { after, test } from "node:test";
import { openPane, pressKey, removeRepositories, repository } from "./support/pane.js";

after(removeRepositories);

test("a new pane finds its project, registers itself and starts in the new-prompt box", async () => {
  const cwd = repository();
  const pane = await openPane(cwd);
  assert.equal(pane.view.project.id, `${cwd}/.git`);
  assert.deepEqual(pane.world.shared["cue-sheet.panes"], { "cue-1": { pane: "cue-pane", project: `${cwd}/.git` } });
  assert.ok(pane.world.runs.some(([command]) => command === "pane.rename"));
  assert.equal(pane.mode(), "input");
  assert.match(pane.screen(), /No prompts yet/);
  assert.equal(existsSync(pane.view.project.file), false, "no file before the first prompt");
});

test("a pane opened outside Git closes itself and says why", async () => {
  const cwd = repository();
  rmSync(`${cwd}/.git`, { recursive: true });
  const pane = await openPane(cwd);
  assert.equal(pane.view.project, null);
  assert.ok(pane.world.runs.some(([command, args]) => command === "pane.close" && args.pane === "cue-pane"));
  assert.equal(pane.world.notifications.length, 1);
});

test("Cmd+Enter adds the prompt, keeps the keyboard in the box and selects the prompt", async () => {
  const pane = await openPane(repository());
  pane.type("first prompt");
  await pane.key("cmd-enter");
  assert.deepEqual(pane.saved(), ["first prompt"]);
  assert.equal(pane.mode(), "input");
  assert.equal(pane.view.input.value(), "");
  assert.equal(pane.view.selected, pane.id("first prompt"));
  // Esc then Enter pastes it.
  await pane.keys("escape", "enter");
  assert.equal(pane.world.clipboard, "first prompt");
  assert.deepEqual(pane.world.runs.slice(-2), [
    ["pane.focus", { pane: "term-pane" }],
    ["terminal.paste", undefined],
  ]);
});

test("Cmd+Enter with the cursor inside the text saves no line break", async () => {
  const pane = await openPane(repository());
  pane.type("first second");
  pane.cursor(5);
  await pane.key("cmd-enter");
  pane.type("line one");
  await pane.key("enter");
  pane.type("line two");
  pane.cursor(3);
  await pane.key("cmd-enter");
  assert.deepEqual(pane.saved(), ["first second", "line one\nline two"]);
});

test("Cmd+Enter keeps the text that was selected", async () => {
  const pane = await openPane(repository());
  pane.type("keep all of this");
  pane.cursor(5, 8);
  await pane.key("cmd-enter");
  assert.deepEqual(pane.saved(), ["keep all of this"]);
});

test("the Add button saves the text as it is, without its trailing space", async () => {
  const pane = await openPane(repository());
  pane.type("by the button\n\n");
  await pane.click("add");
  assert.deepEqual(pane.saved(), ["by the button"]);
});

test("Cmd+Enter on an empty box adds nothing, says so, and Esc clears the message", async () => {
  const pane = await openPane(repository());
  await pane.key("cmd-enter");
  assert.deepEqual(pane.saved(), []);
  assert.equal(pane.view.input.value(), "");
  assert.match(pane.view.notice, /The prompt is empty/);
  await pane.key("escape");
  assert.equal(pane.view.notice, null);
});

test("Esc drops a draft, and u or the Undo button brings it back", async () => {
  const pane = await openPane(repository());
  await pane.add("one");
  await pane.key("o");
  pane.type("a draft");
  await pane.key("escape");
  assert.equal(pane.view.input.value(), "");
  assert.equal(pane.mode(), "list");
  assert.match(pane.view.notice, /Draft dropped/);
  await pane.key("u");
  assert.equal(pane.view.input.value(), "a draft");
  assert.equal(pane.mode(), "input");
  assert.equal(pane.view.notice, null);
  assert.deepEqual(pane.view.input.selected_range(), { start: 7, end: 7 });

  await pane.key("escape");
  await pane.key("o");
  pane.type("typed since");
  await pane.click("notice-action");
  assert.equal(pane.view.input.value(), "a draft\ntyped since");
  assert.deepEqual(pane.saved(), ["one"], "a draft is never saved by itself");
});

test("an edit starts with the cursor at the end, Esc drops it and Cmd+Enter saves it", async () => {
  const pane = await openPane(repository());
  await pane.add("the text");
  pane.select("the text");
  await pane.key("i");
  assert.equal(pane.mode(), "edit");
  assert.equal(pane.view.edit.value(), "the text");
  assert.deepEqual(pane.view.edit.selected_range(), { start: 8, end: 8 });

  pane.type(" changed");
  await pane.key("escape");
  assert.deepEqual(pane.saved(), ["the text"]);
  assert.equal(pane.view.editing, null);
  assert.equal(pane.mode(), "list");

  await pane.key("i");
  assert.equal(pane.view.edit.value(), "the text", "a cancelled edit leaves nothing behind");
  pane.type(" changed");
  pane.cursor(3);
  await pane.key("cmd-enter");
  assert.deepEqual(pane.saved(), ["the text changed"]);
  assert.equal(pane.view.editing, null);
  assert.equal(pane.mode(), "list");
});

test("the Save and Cancel buttons of an edit do what the keys do", async () => {
  const pane = await openPane(repository());
  await pane.add("alpha");
  const id = pane.id("alpha");
  await pane.click(`edit-${id}`);
  pane.type(" beta");
  await pane.click(`edit-cancel-${id}`);
  assert.deepEqual(pane.saved(), ["alpha"]);
  await pane.click(`edit-${id}`);
  pane.type(" beta");
  await pane.click(`edit-save-${id}`);
  assert.deepEqual(pane.saved(), ["alpha beta"]);
});

test("an edit left open is not saved, and stays while the list is used", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  pane.select("one");
  await pane.key("i");
  pane.type(" more");
  // A click on a terminal takes the keyboard away.
  pane.view.handle.focus();
  await pane.key("j");
  assert.deepEqual(pane.saved(), ["one", "two"]);
  assert.equal(pane.view.editing, pane.id("one"));
  pane.select("one");
  await pane.key("i");
  assert.equal(pane.view.edit.value(), "one more", "going back into the edit keeps its text");
  // Editing another prompt drops it.
  pane.view.handle.focus();
  pane.select("two");
  await pane.key("i");
  assert.equal(pane.view.edit.value(), "two");
  assert.deepEqual(pane.saved(), ["one", "two"]);
});

test("delete, mark as done and their undo", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two", "three");
  pane.select("two");
  await pane.keys("d", "d");
  assert.deepEqual(pane.saved(), ["one", "three"]);
  assert.match(pane.view.notice, /Prompt deleted/);
  assert.equal(pane.view.selected, pane.id("three"), "the next prompt is selected");
  await pane.key("u");
  assert.deepEqual(pane.saved(), ["one", "two", "three"]);
  assert.equal(pane.view.selected, pane.id("two"));

  await pane.keys("m", "x");
  assert.equal(pane.stored()[1].done, true);
  assert.equal(pane.stored()[1].pinned, false, "a done prompt loses its pin");
  assert.match(pane.view.notice, /Marked as done/);
  await pane.click("notice-action");
  assert.equal(pane.stored()[1].done, false);
  assert.equal(pane.stored()[1].pinned, true, "undo gives the pin back");
});

test("the list has three sections with titles, and only Done starts folded", async () => {
  const pane = await openPane(repository());
  await pane.add("queued", "pinned", "finished");
  pane.select("pinned");
  await pane.key("m");
  pane.select("finished");
  await pane.key("x");
  assert.deepEqual(pane.rows(), ["header:pinned", pane.id("pinned"), "header:queue", pane.id("queued"), "header:done"]);
  assert.equal(pane.shows("title-pinned"), "Pinned (1)");
  assert.equal(pane.shows("title-queue"), "Queue (1)");
  assert.equal(pane.shows("title-done"), "Done (1)");
  assert.equal(pane.has("done-clear"), false, "Clear shows only while Done is unfolded");

  // Enter on a title folds or unfolds its section.
  pane.view.selected = "header:queue";
  await pane.key("enter");
  assert.deepEqual(pane.rows(), ["header:pinned", pane.id("pinned"), "header:queue", "header:done"]);
  await pane.click("title-done");
  assert.equal(pane.rows().at(-1), pane.id("finished"));
  assert.equal(pane.has("done-clear"), true);

  // A new prompt unfolds the Queue, so it is never hidden.
  await pane.add("new one");
  assert.ok(pane.rows().includes(pane.id("new one")));
});

test("a section without prompts has no title, and an empty queue says so", async () => {
  const pane = await openPane(repository());
  await pane.add("only");
  assert.deepEqual(pane.rows(), ["header:queue", pane.id("only")]);
  pane.select("only");
  await pane.key("x");
  assert.deepEqual(pane.rows(), ["header:done"]);
  assert.match(pane.screen(), /The queue is empty/);
});

test("only Done is cleared, by its button or by the delete keys on its unfolded title", async () => {
  const pane = await openPane(repository());
  await pane.add("keep", "done one", "done two");
  for (const text of ["done one", "done two"]) {
    pane.select(text);
    await pane.key("x");
  }
  // The delete keys do nothing on the title of another section.
  pane.view.selected = "header:queue";
  await pane.keys("d", "d");
  await pane.key("backspace");
  assert.equal(pane.saved().length, 3);

  pane.view.selected = "header:done";
  await pane.key("backspace");
  assert.match(pane.view.notice, /Unfold Done/);
  assert.equal(pane.saved().length, 3);
  await pane.key("enter");
  await pane.keys("d", "d");
  assert.deepEqual(pane.saved(), ["keep"]);
  await pane.key("u");
  assert.equal(pane.saved().length, 3);

  // Undo unfolds the section the prompts came back to.
  assert.equal(pane.has("done-clear"), true);
  await pane.click("done-clear");
  assert.deepEqual(pane.saved(), ["keep"]);
});

test("a done prompt is copied, and not pasted, pinned, edited or moved", async () => {
  const pane = await openPane(repository());
  await pane.add("stays", "finished");
  pane.select("finished");
  await pane.key("x");
  await pane.click("title-done");
  const id = pane.id("finished");
  assert.equal(pane.has(`paste-${id}`), false, "a done prompt has no paste button");
  assert.equal(pane.has(`copy-${id}`), true);

  const tries = {
    enter: /not pasted/,
    p: /not pasted/,
    m: /cannot be pinned/,
    i: /cannot be edited/,
    J: /cannot be moved/,
  };
  for (const [key, message] of Object.entries(tries)) {
    pane.view.notice = null;
    pane.select("finished");
    await pane.key(key);
    assert.match(pane.view.notice, message, `key ${key}`);
  }
  assert.equal(pane.world.clipboard, null);
  await pane.keys("y", "y");
  assert.equal(pane.world.clipboard, "finished");
  assert.equal(pane.stored()[1].done, true);
  assert.equal(pane.view.editing, null);
});

test("paste goes only to a terminal of the same project", async () => {
  const cwd = repository();
  const pane = await openPane(cwd);
  await pane.add("to paste");
  pane.select("to paste");
  // The terminal moved to another repository.
  pane.world.panes[0].cwd = repository();
  await pane.key("p");
  assert.match(pane.view.notice, /another project/);
  assert.equal(pane.world.clipboard, null);
  pane.world.panes[0].cwd = cwd;
  await pane.click(`paste-${pane.id("to paste")}`);
  assert.equal(pane.world.clipboard, "to paste");
});

test("J and K move a prompt inside its section", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two", "three");
  pane.select("one");
  await pane.key("J");
  assert.deepEqual(pane.saved(), ["two", "one", "three"]);
  await pane.keys("shift-down", "J");
  assert.deepEqual(pane.saved(), ["two", "three", "one"], "the last prompt stays the last");
  await pane.key("K");
  assert.deepEqual(pane.saved(), ["two", "one", "three"]);
});

test("the search filters every section, and Esc closes it one step at a time", async () => {
  const pane = await openPane(repository());
  await pane.add("fix the tests", "write the docs", "fix the build");
  pane.select("fix the build");
  await pane.key("x");
  pane.select("write the docs");

  await pane.key("/");
  assert.equal(pane.mode(), "search");
  pane.type("FIX");
  assert.deepEqual(pane.rows(), ["header:queue", pane.id("fix the tests"), "header:done", pane.id("fix the build")]);
  assert.equal(pane.shows("title-queue"), "Queue (1)");
  assert.equal(pane.has("done-clear"), false, "Clear hides during a search");
  assert.match(pane.shows("mode-line"), /2 of 3/);

  await pane.key("enter");
  assert.equal(pane.mode(), "list");
  assert.equal(pane.view.selected, pane.id("fix the tests"));
  await pane.key("J");
  assert.match(pane.view.notice, /Clear the search/);

  await pane.key("escape");
  assert.equal(pane.view.searchOpen, false);
  assert.equal(pane.mode(), "list");
  assert.equal(pane.rows().length, 4, "every prompt shows again, with Done folded");
  assert.equal(
    pane.world.runs.some(([command]) => command === "pane.focus"),
    false,
  );
  // The next Esc goes to the terminal.
  await pane.key("escape");
  assert.deepEqual(pane.world.runs.at(-1), ["pane.focus", { pane: "term-pane" }]);
});

test("the search opens and closes with the mouse, and a click on its line keeps it", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  await pane.click("hint-search");
  assert.equal(pane.mode(), "search");
  await pane.click("mode-line");
  assert.equal(pane.view.searchOpen, true, "a click on the bottom line does not close an empty search");
  assert.equal(pane.mode(), "search");
  pane.type("two");
  assert.deepEqual(pane.rows(), ["header:queue", pane.id("two")]);
  await pane.click("hint-search-close");
  assert.equal(pane.view.searchOpen, false);
  assert.equal(pane.rows().length, 3);

  // With nothing typed, the search closes when the keyboard leaves it.
  await pane.click("hint-search");
  await pane.click(`prompt-${pane.id("one")}`);
  assert.equal(pane.view.searchOpen, false);
});

test("nothing matches, and adding a prompt closes the search", async () => {
  const pane = await openPane(repository());
  await pane.add("one");
  await pane.key("/");
  pane.type("zzz");
  assert.match(pane.screen(), /No prompt matches/);
  assert.deepEqual(pane.rows(), []);
  await pane.key("enter");
  await pane.key("o");
  pane.type("two");
  await pane.key("cmd-enter");
  assert.equal(pane.view.searchOpen, false);
  assert.ok(pane.rows().includes(pane.id("two")));
});

test("the key list opens by key and by click, scrolls with the keys and closes", async () => {
  const pane = await openPane(repository());
  await pane.add("one");
  await pane.key("?");
  assert.equal(pane.view.help, true);
  assert.match(pane.screen(), /In the list/);
  await pane.keys("j", "G", "g", "g", "k");
  assert.equal(pane.world.scrolled.length, 4);
  assert.deepEqual(pane.saved(), ["one"], "the list's keys do not act while the key list shows");
  await pane.key("escape");
  assert.equal(pane.view.help, false);

  pane.view.input.focus();
  await pane.click("hint-keys");
  assert.equal(pane.view.help, true);
  assert.equal(pane.mode(), "list", "the list has the keyboard, so the keys reach the key list");
  await pane.click("hint-keys");
  assert.equal(pane.view.help, false);
});

test("a change made outside the pane shows after the next read", async () => {
  const pane = await openPane(repository());
  await pane.add("mine");
  const store = JSON.parse(readFileSync(pane.view.project.file, "utf8"));
  store.prompts.push({ id: "byhand01", text: "by hand", pinned: false, done: false, created_at: null, done_at: null });
  writeFileSync(pane.view.project.file, `${JSON.stringify(store, null, 2)}\n`);
  pane.view.refresh({ notify() {}, spawn: (job) => job({ notify() {} }) });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.deepEqual(pane.rows(), ["header:queue", pane.id("mine"), "byhand01"]);
  // A change on top of it keeps both.
  await pane.add("after");
  assert.deepEqual(pane.saved(), ["mine", "by hand", "after"]);
});

test("a file the mod cannot read is shown as an error and never written", async () => {
  const cwd = repository();
  writeFileSync(`${cwd}/.git/herdr-cue-sheet.json`, "{ broken");
  const pane = await openPane(cwd);
  assert.match(pane.screen(), /not valid JSON/);
  assert.equal(pane.has("editor"), false, "nothing to type in while the file is broken");
  assert.equal(readFileSync(`${cwd}/.git/herdr-cue-sheet.json`, "utf8"), "{ broken");
});

test("a pane left open after its repository was deleted saves nothing and says so", async () => {
  const cwd = repository();
  const pane = await openPane(cwd);
  rmSync(`${cwd}/.git`, { recursive: true });
  pane.type("too late");
  await pane.key("cmd-enter");
  assert.match(pane.view.notice, /repository is gone/);
  assert.equal(existsSync(`${cwd}/.git`), false);
  assert.equal(pane.view.input.value(), "too late", "the text goes back to the box");
});

test("a prompt that would take the file past its limit is not saved and stays in the box", async () => {
  const pane = await openPane(repository());
  pane.view.file.limit = 600;
  await pane.add("fits");
  pane.view.input.focus();
  pane.type("x".repeat(700));
  await pane.key("cmd-enter");
  assert.match(pane.view.notice, /list is full/);
  assert.deepEqual(pane.saved(), ["fits"]);
  assert.equal(pane.view.input.value().length, 700);
});

test("a pane restored after a restart keeps its project when its worktree is gone", async () => {
  const cwd = repository();
  execFileSync("git", [
    "-C",
    cwd,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.invalid",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    "first",
  ]);
  const worktree = `${cwd}-worktree`;
  execFileSync("git", ["-C", cwd, "worktree", "add", "-q", "-b", "side", worktree]);
  execFileSync("git", ["-C", cwd, "worktree", "remove", worktree]);
  const pane = await openPane(worktree, {
    cue: "cue-old",
    before(world) {
      // Herdr restores the pane and its entry in the shared state.
      world.panes.push({ pane: "cue-pane", tab: "tab", mod: "cue-sheet" });
      world.shared["cue-sheet.panes"] = { "cue-old": { pane: "cue-pane", project: `${cwd}/.git` } };
    },
  });
  assert.equal(pane.view.gitError, null);
  assert.equal(pane.view.project.id, `${cwd}/.git`);
  await pane.add("still works");
  assert.deepEqual(pane.saved(), ["still works"]);
});

test("outside macOS, Ctrl+Enter reported twice adds one prompt and shows no message", async () => {
  for (const first of ["pane", "box"]) {
    const pane = await openPane(repository(), { before: (world) => void (world.platform = "linux") });
    pane.type("one two");
    pane.cursor(3);
    await pane.ctrlEnter(first);
    assert.deepEqual(pane.saved(), ["one two"], `the ${first} reads the key first`);
    assert.equal(pane.view.input.value(), "");
    assert.equal(pane.view.notice, null);

    await pane.key("escape");
    pane.select("one two");
    await pane.key("i");
    pane.type(" three");
    pane.cursor(2);
    await pane.ctrlEnter(first);
    assert.deepEqual(pane.saved(), ["one two three"]);
    assert.equal(pane.view.editing, null);
  }
});

// ---- Cases a review of the code found ---------------------------------------

test("an edit whose save fails stays open with its text", async () => {
  const pane = await openPane(repository());
  await pane.add("short");
  pane.view.file.limit = 10;
  pane.select("short");
  await pane.key("i");
  pane.type(" and now much longer");
  pane.cursor(2);
  await pane.key("cmd-enter");
  assert.match(pane.view.notice, /list is full/);
  assert.deepEqual(pane.saved(), ["short"]);
  assert.equal(pane.editBox(), true);
  assert.equal(pane.view.edit.value(), "short and now much longer", "without the line break the key typed");
  assert.equal(pane.mode(), "edit");
  // With room again, the same key saves it.
  pane.view.file.limit = 100000;
  await pane.key("cmd-enter");
  assert.deepEqual(pane.saved(), ["short and now much longer"]);
  assert.equal(pane.view.editing, null);
});

test("a prompt that could not be added goes back above what was typed since", async () => {
  const cwd = repository();
  const pane = await openPane(cwd);
  rmSync(`${cwd}/.git`, { recursive: true });
  pane.type("first try");
  // More is typed before the save has answered.
  pane.view.input.$enter(true);
  pane.type("typed since");
  await pane.key("j");
  assert.match(pane.view.notice, /repository is gone/);
  assert.equal(pane.view.input.value(), "first try\ntyped since");
});

test("closing the search from its own line gives the keyboard to the list", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  await pane.click("hint-search");
  pane.type("two");
  await pane.click(`delete-${pane.id("two")}`);
  assert.equal(pane.mode(), "search");
  await pane.click("notice-action");
  assert.equal(pane.view.searchOpen, false);
  assert.equal(pane.mode(), "list", "the search line is gone, so the list has the keyboard");
  assert.deepEqual(pane.saved(), ["one", "two"]);

  // The same when a prompt is added with the mouse while the search line has the keyboard.
  pane.view.input.focus();
  pane.type("three");
  await pane.click("hint-search");
  pane.type("one");
  await pane.click("add");
  assert.equal(pane.view.searchOpen, false);
  assert.equal(pane.mode(), "list");
});

test("a section with an open edit does not fold", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  pane.select("one");
  await pane.key("i");
  await pane.click("title-queue");
  assert.equal(pane.view.folded.queue, false);
  assert.match(pane.view.notice, /Save or cancel the edit/);
  assert.equal(pane.editBox(), true);
  assert.equal(pane.mode(), "edit");
  await pane.key("escape");
  await pane.click("title-queue");
  assert.equal(pane.view.folded.queue, true);
});

test("an edit whose prompt is removed elsewhere closes, and its text is kept", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  pane.select("two");
  await pane.key("i");
  pane.type(" with more");
  // Another pane deletes the prompt.
  const store = JSON.parse(readFileSync(pane.view.project.file, "utf8"));
  store.prompts = store.prompts.filter((prompt) => prompt.text !== "two");
  writeFileSync(pane.view.project.file, `${JSON.stringify(store, null, 2)}\n`);
  await pane.reload();
  assert.equal(pane.view.editing, null);
  assert.equal(pane.mode(), "list", "the edit box is gone, so the list has the keyboard");
  assert.match(pane.view.notice, /removed or marked as done/);
  assert.equal(pane.view.input.value(), "two with more");
  assert.deepEqual(pane.saved(), ["one"]);
});

test("an edit whose prompt is marked as done elsewhere closes too", async () => {
  const pane = await openPane(repository());
  await pane.add("one");
  pane.select("one");
  await pane.key("i");
  const store = JSON.parse(readFileSync(pane.view.project.file, "utf8"));
  Object.assign(store.prompts[0], { done: true, done_at: new Date().toISOString() });
  writeFileSync(pane.view.project.file, `${JSON.stringify(store, null, 2)}\n`);
  await pane.reload();
  assert.equal(pane.view.editing, null);
  assert.equal(pane.mode(), "list");
  assert.equal(pane.view.input.value(), "", "nothing was typed, so nothing is kept");
});

test("a pinned prompt unfolds the section it lands in and stays selected", async () => {
  const pane = await openPane(repository());
  await pane.add("a", "b", "c", "d");
  pane.select("a");
  await pane.key("m");
  await pane.click("title-pinned");
  assert.equal(pane.view.folded.pinned, true);
  pane.select("d");
  await pane.key("m");
  assert.equal(pane.view.folded.pinned, false);
  assert.equal(pane.view.selected, pane.id("d"));
  assert.ok(pane.rows().includes(pane.id("d")));
  // A second m unpins the same prompt, and no other one.
  await pane.key("m");
  assert.deepEqual(
    pane
      .stored()
      .filter((prompt) => prompt.pinned)
      .map((prompt) => prompt.text),
    ["a"],
  );
});

test("a selection that leaves the screen moves to a neighbour before the list is drawn", async () => {
  const pane = await openPane(repository());
  await pane.add("fix one", "other", "fix two");
  pane.select("fix two");
  await pane.key("x");
  await pane.key("/");
  pane.type("fix");
  await pane.key("enter");
  pane.view.selected = pane.id("fix two");
  await pane.key("escape");
  // Done folds again: its prompt leaves, and the match that was above it is selected.
  pane.draw();
  assert.equal(pane.view.selected, pane.id("fix one"));
  assert.equal(pane.view.rows.includes(pane.view.selected), true);
});

test("the first key of a sequence is forgotten when the keyboard leaves the list", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  pane.select("one");
  await pane.key("d");
  assert.equal(pane.view.pending, "d");
  // A click into the new-prompt box.
  pane.view.input.focus();
  pane.type("x");
  await pane.key("escape");
  assert.equal(pane.view.pending, "");
  await pane.key("d");
  assert.deepEqual(pane.saved(), ["one", "two"], "one d deletes nothing");

  await pane.key("escape");
  await pane.key("d");
  await pane.click(`prompt-${pane.id("two")}`);
  await pane.key("d");
  assert.deepEqual(pane.saved(), ["one", "two"]);
});

test("undo of a Clear unfolds Done and selects a prompt that came back", async () => {
  const pane = await openPane(repository());
  await pane.add("keep", "old", "recent");
  for (const text of ["old", "recent"]) {
    pane.select(text);
    await pane.key("x");
  }
  // "old" was marked 9 hours ago: the cleanup would take it.
  const store = JSON.parse(readFileSync(pane.view.project.file, "utf8"));
  const old = store.prompts.find((prompt) => prompt.text === "old");
  old.done_at = new Date(Date.now() - 7.9 * 3600 * 1000).toISOString();
  writeFileSync(pane.view.project.file, `${JSON.stringify(store, null, 2)}\n`);
  await pane.reload();
  await pane.click("title-done");
  await pane.click("done-clear");
  assert.deepEqual(pane.saved(), ["keep"]);
  // By the time of the undo, "old" is past its 8 hours.
  pane.view.undo.at(-1).items.find(({ prompt }) => prompt.text === "old").prompt.done_at = new Date(
    Date.now() - 9 * 3600 * 1000,
  ).toISOString();
  await pane.click("title-queue");
  pane.view.folded.done = true;
  pane.view.handle.focus();
  await pane.key("u");
  assert.deepEqual(pane.saved(), ["keep", "recent"]);
  assert.equal(pane.view.selected, pane.id("recent"));
  assert.equal(pane.view.folded.done, false);
  assert.equal(pane.view.folded.queue, true, "the section the person folded stays folded");
});

test("a moved or pinned prompt is scrolled to", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two", "three");
  pane.select("one");
  pane.world.scrolled.length = 0;
  await pane.keys("J", "J");
  assert.equal(pane.world.scrolled.length, 2);
  await pane.key("m");
  assert.equal(pane.world.scrolled.length, 3);
});

test("a key on a prompt that is gone from the file shows the list as it is now", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  writeFileSync(pane.view.project.file, `${JSON.stringify({ version: 1, prompts: [] }, null, 2)}\n`);
  let redrawn = 0;
  const cx = { notify: () => (redrawn += 1), spawn: (job) => job(cx), timer: { after() {} } };
  const before = pane.view.store;
  // The write is refused, the file is read again, and the change then changes nothing.
  await pane.view.save(cx, (store) =>
    store.prompts.some((prompt) => prompt.text === "one") ? { ...store, prompts: [] } : store,
  );
  assert.notEqual(pane.view.store, before);
  assert.equal(pane.view.store.prompts.length, 0);
  assert.ok(redrawn > 0, "the pane redraws");
});

test("coming back to the pane keeps a selected title line", async () => {
  const pane = await openPane(repository());
  await pane.add("one");
  pane.view.selected = "header:queue";
  pane.rows();
  pane.view.enter({ notify() {} });
  assert.equal(pane.view.selected, "header:queue");
  pane.view.selected = "not on screen";
  pane.view.enter({ notify() {} });
  assert.equal(pane.view.selected, pane.id("one"));
});

test("while the file cannot be read, only the keys that leave the pane work", async () => {
  const cwd = repository();
  writeFileSync(`${cwd}/.git/herdr-cue-sheet.json`, "{ broken");
  const pane = await openPane(cwd);
  pane.view.handle.focus();
  await pane.keys("?", "o", "/");
  assert.equal(pane.view.help, false);
  assert.equal(pane.view.searchOpen, false);
  assert.equal(pane.mode(), "list");
  await pane.key("escape");
  assert.deepEqual(pane.world.runs.at(-1), ["pane.focus", { pane: "term-pane" }]);
  await pane.key("q");
  assert.equal(pane.world.runs.at(-1)[0], "pane.close");
});

test("folding during a search says why it does nothing", async () => {
  const pane = await openPane(repository());
  await pane.add("one");
  await pane.key("/");
  pane.type("one");
  await pane.key("enter");
  await pane.click("title-queue");
  assert.equal(pane.view.folded.queue, false);
  assert.match(pane.view.notice, /Close the search/);
});

test("a search for nothing but an accent filters nothing and blocks nothing", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  await pane.key("/");
  pane.type("\u0301");
  assert.equal(pane.view.query, "");
  assert.equal(pane.rows().length, 3);
});

// ---- The rest of the pane ------------------------------------------------------

test("a drag moves a prompt before another one, or to the end of its section", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two", "three", "pinned");
  pane.select("pinned");
  await pane.key("m");
  await pane.drag(pane.id("three"), pane.id("one"));
  assert.deepEqual(pane.saved(), ["three", "one", "two", "pinned"]);
  await pane.drag(pane.id("three"), "end:queue");
  assert.deepEqual(pane.saved(), ["one", "two", "three", "pinned"]);
  // Not into another section: the drop there is not taken.
  const order = pane.saved();
  await pane.drag(pane.id("one"), pane.id("pinned"));
  assert.deepEqual(pane.saved(), order);
  // Not during a search.
  await pane.key("/");
  pane.type("o");
  await pane.key("enter");
  pane.view.notice = null;
  await pane.drag(pane.id("one"), pane.id("two"));
  assert.match(pane.view.notice, /Clear the search/);
});

test("the arrows, gg, G and q", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two", "three");
  pane.select("one");
  await pane.keys("down", "j");
  assert.equal(pane.view.selected, pane.id("three"));
  await pane.keys("up", "k", "k");
  assert.equal(pane.view.selected, "header:queue");
  await pane.key("G");
  assert.equal(pane.view.selected, pane.id("three"));
  await pane.keys("g", "g");
  assert.equal(pane.view.selected, "header:queue");
  await pane.key("w");
  assert.equal(pane.view.unknown, "w");
  assert.match(pane.shows("mode-line"), /no action: w/);
  await pane.key("q");
  assert.deepEqual(pane.world.runs.at(-1), ["pane.close", { pane: "cue-pane" }]);
});

test("u with nothing left to undo puts the newest done prompt back", async () => {
  const pane = await openPane(repository());
  await pane.add("one", "two");
  for (const text of ["one", "two"]) {
    pane.select(text);
    await pane.key("x");
  }
  pane.view.undo = [];
  await pane.key("u");
  assert.deepEqual(
    pane.stored().map((prompt) => prompt.done),
    [true, false],
  );
  assert.equal(pane.view.selected, pane.id("two"));
});

test("paste asks for a terminal when the tab has several and none was used", async () => {
  const pane = await openPane(repository());
  await pane.add("to paste");
  pane.world.panes.push({ pane: "term-2", tab: "tab", terminal: "term-b", cwd: pane.world.panes[0].cwd });
  pane.view.lastTerminal = null;
  pane.world.focused = { tab: "tab", pane: "cue-pane", terminal: null, cwd: null, space: "space" };
  pane.select("to paste");
  await pane.key("p");
  assert.match(pane.view.notice, /Click the terminal/);
  assert.equal(pane.world.clipboard, null);
});

test("done prompts older than 8 hours go when the file is read", async () => {
  const pane = await openPane(repository());
  await pane.add("old", "recent");
  for (const text of ["old", "recent"]) {
    pane.select(text);
    await pane.key("x");
  }
  const store = JSON.parse(readFileSync(pane.view.project.file, "utf8"));
  store.prompts[0].done_at = new Date(Date.now() - 9 * 3600 * 1000).toISOString();
  writeFileSync(pane.view.project.file, `${JSON.stringify(store, null, 2)}\n`);
  await pane.reload();
  assert.deepEqual(pane.saved(), ["recent"]);
});

test("another pane of the project is told about a save, and reloads on its next tick", async () => {
  const pane = await openPane(repository());
  await pane.add("one");
  const change = pane.world.shared["cue-sheet.changed"];
  assert.equal(change.project, pane.view.project.id);
  assert.equal(change.stamp, pane.view.stamp);
  // A save by another pane: a stamp that is not this pane's.
  const store = JSON.parse(readFileSync(pane.view.project.file, "utf8"));
  store.prompts.push({
    id: "elsewhere",
    text: "from the other pane",
    pinned: false,
    done: false,
    created_at: null,
    done_at: null,
  });
  writeFileSync(pane.view.project.file, `${JSON.stringify(store, null, 2)}\n`);
  pane.world.shared["cue-sheet.changed"] = { project: pane.view.project.id, stamp: "other-pane" };
  pane.view.tick({ notify() {}, spawn: (job) => job({ notify() {}, timer: { after() {} } }), timer: { after() {} } });
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.ok(pane.rows().includes("elsewhere"));
});

test("the key opens a cue sheet, goes into the open one, and closes the one it is in", async () => {
  const cwd = repository();
  const pane = await openPane(cwd);
  const { world } = pane;
  const last = () => world.runs.at(-1);

  // In the cue sheet: it closes.
  world.focused = { tab: "tab", pane: "cue-pane", terminal: null, cwd: null, space: "space" };
  pressKey();
  assert.deepEqual(last(), ["pane.close", { pane: "cue-pane" }]);
  assert.deepEqual(world.shared["cue-sheet.panes"], {});

  // In a terminal of a project with no cue sheet in the tab: one opens beside it.
  world.panes = world.panes.filter((item) => item.pane !== "cue-pane");
  world.focused = { tab: "tab", pane: "term-pane", terminal: "term", cwd, space: "space" };
  pressKey();
  assert.equal(last()[0], "pane.split");
  assert.equal(last()[1].mod, "cue-sheet");
  assert.equal(last()[1].props.cwd, cwd);
  assert.equal(last()[1].props.terminal, "term-pane");

  // With the project's cue sheet open in the tab: the key goes into it.
  world.panes.push({ pane: "cue-pane", tab: "tab", mod: "cue-sheet" });
  world.shared["cue-sheet.panes"] = { "cue-1": { pane: "cue-pane", project: `${cwd}/.git` } };
  pressKey();
  assert.deepEqual(world.runs.slice(-2), [
    ["pane.focus", { pane: "cue-pane" }],
    ["cue-sheet.enter", undefined],
  ]);
  assert.deepEqual(world.shared["cue-sheet.terminal"], { tab: "tab", pane: "term-pane" });

  // In a pane that is neither: a notification.
  world.focused = { tab: "tab", pane: "files", terminal: null, cwd: null, space: "space" };
  pressKey();
  assert.match(world.notifications.at(-1).body, /Focus a terminal first/);
});

test("h and l, or the left and right arrows, fold and unfold the section of the selected row", async () => {
  const pane = await openPane(repository());
  await pane.add("queued", "pinned", "finished");
  pane.select("pinned");
  await pane.key("m");
  pane.select("finished");
  await pane.key("x");

  // On a prompt, h folds its section and selects the title.
  pane.select("queued");
  await pane.key("h");
  assert.equal(pane.view.folded.queue, true);
  assert.equal(pane.view.selected, "header:queue");
  assert.equal(pane.rows().includes(pane.id("queued")), false);
  // A second h changes nothing, and l unfolds.
  await pane.key("h");
  assert.equal(pane.view.folded.queue, true);
  await pane.key("l");
  assert.equal(pane.view.folded.queue, false);
  assert.equal(pane.view.selected, "header:queue");
  await pane.key("l");
  assert.equal(pane.view.folded.queue, false);

  // The arrows do the same, also for Pinned and Done.
  pane.select("pinned");
  await pane.key("left");
  assert.equal(pane.view.folded.pinned, true);
  await pane.key("right");
  assert.equal(pane.view.folded.pinned, false);
  pane.view.selected = "header:done";
  await pane.key("l");
  assert.equal(pane.view.folded.done, false);
  pane.select("finished");
  await pane.key("h");
  assert.equal(pane.view.folded.done, true);
  assert.equal(pane.view.selected, "header:done");

  // Not during a search, and not over an open edit.
  await pane.key("/");
  pane.type("queued");
  await pane.key("enter");
  await pane.key("h");
  assert.match(pane.view.notice, /Close the search/);
  await pane.key("escape");
  pane.select("queued");
  await pane.key("i");
  pane.view.handle.focus();
  await pane.key("h");
  assert.match(pane.view.notice, /Save or cancel the edit/);
  assert.equal(pane.view.folded.queue, false);
});

test("u or the Undo button gives an edited prompt its earlier text", async () => {
  const pane = await openPane(repository());
  await pane.add("first", "second");
  pane.select("first");
  await pane.key("i");
  pane.type(" changed");
  await pane.key("cmd-enter");
  assert.deepEqual(pane.saved(), ["first changed", "second"]);
  assert.match(pane.view.notice, /Prompt edited/);
  await pane.click("notice-action");
  assert.deepEqual(pane.saved(), ["first", "second"]);
  assert.equal(pane.view.selected, pane.id("first"));
  assert.equal(pane.view.notice, null);

  // Two edits are undone one at a time, the newest first, also after other steps.
  for (const more of [" one", " two"]) {
    pane.select(pane.saved()[0]);
    await pane.key("i");
    pane.type(more);
    await pane.key("cmd-enter");
  }
  pane.select("second");
  await pane.keys("d", "d");
  assert.deepEqual(pane.saved(), ["first one two"]);
  await pane.keys("u", "u");
  assert.deepEqual(pane.saved(), ["first one", "second"]);
  await pane.key("u");
  assert.deepEqual(pane.saved(), ["first", "second"]);

  // A save that changes nothing leaves no step and no message.
  pane.view.undo = [];
  pane.view.notice = null;
  pane.select("first");
  await pane.key("i");
  await pane.key("cmd-enter");
  assert.equal(pane.view.undo.length, 0);
  assert.equal(pane.view.notice, null);
});

test("the delete keys on the Pinned and Queue titles say that only Done is cleared", async () => {
  const pane = await openPane(repository());
  await pane.add("queued", "pinned");
  pane.select("pinned");
  await pane.key("m");
  for (const [title, keys] of [
    ["header:pinned", ["d", "d"]],
    ["header:queue", ["backspace"]],
    ["header:queue", ["delete"]],
  ]) {
    pane.view.notice = null;
    pane.view.selected = title;
    await pane.keys(...keys);
    assert.match(pane.view.notice, /Only Done can be cleared/, `${keys.join("")} on ${title}`);
  }
  assert.equal(pane.saved().length, 2);
  assert.equal(pane.view.undo.length, 0);
});

test("a search marks the words that match, and draws the rest of the text as it is", async () => {
  const pane = await openPane(repository());
  const text = "Fix the tests.\n  Then fix the  build";
  await pane.add(text, "other");
  // Without a search a prompt is one piece of text.
  await pane.key("escape");
  pane.select("other");
  assert.deepEqual(pane.pieces("other"), ["other"]);

  await pane.key("/");
  pane.type("fix BUILD");
  const pieces = pane.pieces(text);
  assert.equal(pieces.join("").replaceAll("\u00a0", " "), text.replaceAll("\n", ""), "every character is still there");
  assert.deepEqual(
    pieces.filter((piece) => /^(fix|build)$/i.test(piece)),
    ["Fix", "fix", "build"],
  );
  assert.equal(pane.rows().includes(pane.id("other")), false);

  // The marks go with the search.
  await pane.key("escape");
  assert.equal(pane.pieces(text).length, 1);
});
