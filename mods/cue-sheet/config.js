// Names and numbers shared by the launcher and the pane.

/** This mod's folder name, which is also its name in Herdr. */
export const MOD = "cue-sheet";

/** Where the icons are, from the Herdr app folder. */
export const ICONS = `mods/${MOD}/icons`;

// Keys in Herdr's shared state, which every mod sees and Herdr saves.

/** The open cue sheets: cue id to `{ pane, project }`. See lib/registry.js. */
export const REGISTRY = `${MOD}.panes`;

/** The project found for each folder: folder to `{ project, at }`, with project null outside Git. */
export const PROJECTS = `${MOD}.projects`;

/** The terminal the key was pressed in last: `{ tab, pane }`. The cue sheet it opens or goes into pastes there. */
export const TERMINAL = `${MOD}.terminal`;

/** The last write to a project's file: `{ project, stamp }`. Other panes of that project reload when they see a stamp that is not theirs. */
export const CHANGED = `${MOD}.changed`;

/**
 * The command the launcher sends after moving Herdr's focus to an open cue
 * sheet. Herdr marks the pane as focused but does not hand its view the
 * keyboard: the pane takes it itself when it gets this command.
 */
export const ENTER = "enter";

/** The notification for a terminal outside a Git repository, which gets no cue sheet. */
export const OUTSIDE = {
  title: "Cue sheet",
  body: "This terminal is not in a Git repository, so it has no prompt list.",
  level: /** @type {"info"} */ ("info"),
};

/** The notification for a terminal on another machine, which gets no cue sheet. */
export const REMOTE = {
  title: "Cue sheet",
  body: "Cue sheets work only with terminals on this computer.",
  level: /** @type {"info"} */ ("info"),
};

/** How long a paste trusts the project found for a terminal's folder, before it asks Git again. */
export const TRUST_PROJECT_MS = 5 * 60 * 1000;

/** A new pane takes half of the split; it gives a third of its width back. */
export const FIT_SHARE = 1 / 3;

/** The pane looks at CHANGED on every tick, and reads its file again every READ_EVERY ticks to pick up edits made outside Herdr. */
export const TICK_MS = 2000;
export const READ_EVERY = 3;

/** The text boxes grow with the text up to this many rows, then scroll. */
export const EDITOR_MAX_ROWS = 8;

/** How many changes `u` can undo in one pane. */
export const UNDO_LIMIT = 20;

/** How long a button shows its check, and a message stays, in milliseconds. */
export const FLASH_MS = 1200;
export const NOTICE_MS = 5000;

// Ids of list rows that are not prompts.

/**
 * The sections of the list, top to bottom, with the title each shows. A
 * section's title line is a row the keyboard can select: see headerRow in
 * lib/keys.js.
 */
export const SECTIONS = [
  { id: "pinned", title: "Pinned" },
  { id: "queue", title: "Queue" },
  { id: "done", title: "Done" },
];

/** A drag that ends below the last prompt of a section lands on "end:<section>". */
export const END = "end:";
