// What `herdr-app check` shows: it has no project to read, so the pane is
// set up with these prompts and with every part of its UI open once.

/** @type {import("../lib/project.js").Project} */
export const SAMPLE_PROJECT = {
  id: "/sample/project/.git",
  name: "project",
  folder: "/sample/project",
  file: "/sample/project/.git/herdr-cue-sheet.json",
  head: "/sample/project/.git/HEAD",
};

const prompt = (id, text, extra = {}) => ({
  id,
  text,
  pinned: false,
  done: false,
  created_at: null,
  done_at: null,
  ...extra,
});

export const SAMPLE_STORE = {
  version: 1,
  prompts: [
    prompt("a", "A short prompt."),
    prompt("b", "A prompt\nwith two lines."),
    prompt("c", `A long prompt.\n${"More of the long prompt.\n".repeat(8)}The end.`),
    prompt("d", "A pinned prompt.", { pinned: true }),
    prompt("e", "A done prompt.", { done: true }),
  ],
};

/** A search that every sample prompt matches. */
export const SAMPLE_SEARCH = "prompt";

/** The UI state that opens an edit, every section, the key list, the search line and a message with Undo. */
export const SAMPLE_UI = {
  editing: "b",
  searchOpen: true,
  notice: "Prompt deleted. Press u to undo.",
  noticeAction: { label: "Undo", run: () => {} },
  folded: { pinned: false, queue: false, done: false },
  selected: "a",
};
