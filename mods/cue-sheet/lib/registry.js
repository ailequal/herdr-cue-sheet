// Pure helpers for the open cue sheet panes. No Herdr imports, so
// `node --test` can load this file.
//
// The registry maps a cue id (given to a pane in its props) to
// `{ pane, project }`: the pane's id in Herdr and the project it shows.
// The projects cache maps a folder to the project found there, and when.

/**
 * @typedef {object} Entry
 * @property {string} pane the pane's id in Herdr
 * @property {string} project the id of the project it shows
 */

/** @typedef {Record<string, Entry>} Registry cue id to its pane */

/**
 * @typedef {object} Found
 * @property {string | null} project the project id, null outside Git
 * @property {number} at when Git was asked, in milliseconds since the epoch
 */

/** @typedef {Record<string, Found>} Projects folder to the project found there */

/**
 * How long the key trusts that a folder is outside Git. After that it asks
 * Git again, so a `git init` in the folder is noticed. Kept short: it only
 * has to cover a second press of the key, and a longer time makes a new
 * repository look broken.
 */
export const OUTSIDE_MS = 10 * 1000;

/**
 * A copy of the registry without the panes that no longer exist.
 *
 * @param {Registry | null | undefined} registry
 * @param {string[]} livePanes
 * @returns {Registry}
 */
export function prune(registry, livePanes) {
  const live = new Set(livePanes);
  const kept = {};
  for (const [cue, entry] of Object.entries(registry ?? {})) {
    if (entry && typeof entry === "object" && live.has(entry.pane)) kept[cue] = entry;
  }
  return kept;
}

/**
 * The cue id of the pane among `panes` that shows the project `project`, or
 * null.
 *
 * @param {Registry | null | undefined} registry
 * @param {string[]} panes
 * @param {string} project
 */
export function findCue(registry, panes, project) {
  const wanted = new Set(panes);
  for (const [cue, entry] of Object.entries(registry ?? {})) {
    if (wanted.has(entry.pane) && entry.project === project) return cue;
  }
  return null;
}

/** The cue id registered for a pane, or null. */
export function cueOfPane(registry, pane) {
  for (const [cue, entry] of Object.entries(registry ?? {})) {
    if (entry.pane === pane) return cue;
  }
  return null;
}

/**
 * The registry with `cue` registered as `entry`. Returns the same registry
 * when it already says so. Any other cue on that pane is dropped: a pane
 * holds one cue sheet.
 *
 * @param {Registry} registry
 * @param {string} cue
 * @param {Entry} entry
 * @returns {Registry}
 */
export function claim(registry, cue, entry) {
  const current = registry?.[cue];
  if (current && current.pane === entry.pane && current.project === entry.project) return registry;
  const kept = {};
  for (const [other, value] of Object.entries(registry ?? {})) {
    if (other !== cue && value.pane !== entry.pane) kept[other] = value;
  }
  return { ...kept, [cue]: entry };
}

/** A copy of the registry without the given cue ids. */
export function without(registry, ...cues) {
  const kept = { ...registry };
  for (const cue of cues) delete kept[cue];
  return kept;
}

/** A short random id for a new pane. */
export function newCue() {
  return Math.random().toString(36).slice(2, 10);
}

// The cache keeps the folders used most recently.
const PROJECTS_LIMIT = 200;

/**
 * What the cache knows about a folder, or null. Entries in another shape,
 * such as those of earlier development versions, count as unknown.
 *
 * @param {Projects | null | undefined} projects
 * @param {string | null} cwd
 * @returns {Found | null}
 */
export function knownProject(projects, cwd) {
  if (cwd === null || !Object.hasOwn(projects ?? {}, cwd)) return null;
  const found = projects[cwd];
  const valid =
    found !== null &&
    typeof found === "object" &&
    (typeof found.project === "string" || found.project === null) &&
    typeof found.at === "number";
  return valid ? found : null;
}

/**
 * A copy of the projects cache with `cwd` set, trimmed to its newest entries.
 *
 * @param {Projects | null | undefined} projects
 * @param {string} cwd
 * @param {string | null} project
 * @param {number} now milliseconds since the epoch
 * @returns {Projects}
 */
export function rememberProject(projects, cwd, project, now) {
  const next = { ...projects };
  delete next[cwd];
  next[cwd] = { project, at: now };
  const keys = Object.keys(next);
  for (const key of keys.slice(0, Math.max(0, keys.length - PROJECTS_LIMIT))) delete next[key];
  return next;
}

/**
 * What the key does, decided from what is on screen, without waiting.
 *
 * @param {object} state
 * @param {{ tab: string, pane: string | null, terminal: string | null, cwd: string | null } | null} state.focused
 * @param {{ pane: string, tab: string, mod?: string }[]} state.panes every pane in the window
 * @param {Registry} state.registry already pruned
 * @param {Projects | null | undefined} state.projects the projects cache
 * @param {string} state.mod this mod's name
 * @param {number} state.now milliseconds since the epoch
 * @param {boolean} [state.remote] the focus is in a space on another machine
 * @returns {{ type: "none" } | { type: "warn" } | { type: "remote" } | { type: "outside" } | { type: "close", pane: string } | { type: "focus", pane: string } | { type: "open", pane: string, cwd: string | null }}
 */
export function plan({ focused, panes, registry, projects, mod, now, remote = false }) {
  if (!focused) return { type: "none" };
  const sheets = panes.filter((pane) => pane.mod === mod);

  // The key pressed inside a cue sheet closes that cue sheet.
  if (sheets.some((pane) => pane.pane === focused.pane)) return { type: "close", pane: focused.pane };
  // Git and the prompt file are on this computer: a terminal on another
  // machine has a folder of that machine.
  if (remote) return { type: "remote" };
  if (!focused.terminal || !focused.pane) return { type: "warn" };

  // A folder found outside Git a moment ago gets no pane.
  const cwd = focused.cwd ?? null;
  const known = knownProject(projects, cwd);
  if (known && known.project === null && now - known.at < OUTSIDE_MS) return { type: "outside" };

  // One cue sheet per project in a tab: the key goes into the one already
  // open. A folder seen for the first time has no known project yet: its new
  // pane finds the project and makes way for the open one itself.
  const inTab = sheets.filter((pane) => pane.tab === focused.tab).map((pane) => pane.pane);
  const open = known?.project ? findCue(registry, inTab, known.project) : null;
  if (open) return { type: "focus", pane: registry[open].pane };

  return { type: "open", pane: focused.pane, cwd };
}
