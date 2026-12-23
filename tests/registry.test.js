import assert from "node:assert/strict";
import { test } from "node:test";
import {
  claim,
  cueOfPane,
  findCue,
  knownProject,
  newCue,
  OUTSIDE_MS,
  plan,
  prune,
  rememberProject,
  without,
} from "../mods/cue-sheet/lib/registry.js";

const registry = {
  a: { pane: "p1", project: "/repos/app" },
  b: { pane: "p2", project: "/repos/site" },
  c: { pane: "p3", project: "/repos/docs" },
};

test("prune drops panes that no longer exist", () => {
  assert.deepEqual(Object.keys(prune(registry, ["p1", "p3"])), ["a", "c"]);
});

test("prune accepts a missing or broken registry", () => {
  assert.deepEqual(prune(undefined, ["p1"]), {});
  assert.deepEqual(prune({ a: null, b: "x" }, ["p1"]), {});
});

test("findCue matches the project among the given panes", () => {
  assert.equal(findCue(registry, ["p1", "p2"], "/repos/site"), "b");
});

test("findCue ignores a pane of the same project in another tab", () => {
  assert.equal(findCue(registry, ["p2"], "/repos/app"), null);
});

test("cueOfPane finds the cue id of a pane", () => {
  assert.equal(cueOfPane(registry, "p2"), "b");
  assert.equal(cueOfPane(registry, "p9"), null);
});

test("without removes entries and keeps the original", () => {
  assert.deepEqual(Object.keys(without(registry, "b", "c")), ["a"]);
  assert.equal(Object.keys(registry).length, 3);
});

test("newCue gives a short non-empty id", () => {
  assert.match(newCue(), /^[a-z0-9]{4,8}$/);
});

test("rememberProject stores a folder with the time and moves it to the newest place", () => {
  const projects = rememberProject({ "/a": { project: "/a", at: 1 }, "/b": { project: "/b", at: 2 } }, "/a", "/a2", 9);
  assert.deepEqual(Object.keys(projects), ["/b", "/a"]);
  assert.deepEqual(projects["/a"], { project: "/a2", at: 9 });
});

test("rememberProject keeps only the newest 200 folders", () => {
  let projects = {};
  for (let i = 0; i < 205; i++) projects = rememberProject(projects, `/f${i}`, null, i);
  assert.equal(Object.keys(projects).length, 200);
  assert.equal("/f0" in projects, false);
  assert.equal("/f204" in projects, true);
});

test("knownProject reads an entry and ignores entries in another shape", () => {
  const projects = { "/a": { project: "/a", at: 1 }, "/b": { project: null, at: 2 }, "/old": "/old", "/none": null };
  assert.deepEqual(knownProject(projects, "/a"), { project: "/a", at: 1 });
  assert.deepEqual(knownProject(projects, "/b"), { project: null, at: 2 });
  assert.equal(knownProject(projects, "/old"), null);
  assert.equal(knownProject(projects, "/none"), null);
  assert.equal(knownProject(projects, "/missing"), null);
  assert.equal(knownProject(projects, null), null);
  assert.equal(knownProject(undefined, "/a"), null);
});

// One tab with a terminal in each of two projects, and the cue sheet of the first.
const panes = [
  { pane: "t-app", tab: "tab1" },
  { pane: "t-site", tab: "tab1" },
  { pane: "p1", tab: "tab1", mod: "cue-sheet" },
  { pane: "p2", tab: "tab2", mod: "cue-sheet" },
];
const NOW = 1_000_000;
const found = (project, at = NOW) => ({ project, at });
const projects = {
  "/repos/app": found("/repos/app"),
  "/repos/app/src": found("/repos/app"),
  "/repos/site": found("/repos/site"),
  "/tmp": found(null, NOW - 1000),
  "/var": found(null, NOW - OUTSIDE_MS),
};
const at = (pane, cwd, terminal = "t1") => ({ tab: "tab1", pane, terminal, cwd });
const decide = (focused) => plan({ focused, panes, registry, projects, mod: "cue-sheet", now: NOW });

test("plan does nothing without a focus", () => {
  assert.deepEqual(decide(null), { type: "none" });
});

test("plan closes the cue sheet that has the focus", () => {
  assert.deepEqual(decide(at("p1", null, null)), { type: "close", pane: "p1" });
});

test("plan warns when the focus is on another kind of pane", () => {
  assert.deepEqual(decide(at("other", null, null)), { type: "warn" });
});

test("plan goes into the open cue sheet of the terminal's project", () => {
  assert.deepEqual(decide(at("t-app", "/repos/app/src")), { type: "focus", pane: "p1" });
});

test("plan opens a cue sheet when the project has one only in another tab", () => {
  assert.deepEqual(decide(at("t-site", "/repos/site")), { type: "open", pane: "t-site", cwd: "/repos/site" });
});

test("plan opens a cue sheet for a folder it has not seen", () => {
  assert.deepEqual(decide(at("t-app", "/repos/app/docs")), { type: "open", pane: "t-app", cwd: "/repos/app/docs" });
});

test("plan opens no pane for a folder found outside Git a moment ago", () => {
  assert.deepEqual(decide(at("t-app", "/tmp")), { type: "outside" });
});

test("plan asks Git again for a folder found outside Git a while ago", () => {
  assert.deepEqual(decide(at("t-app", "/var")), { type: "open", pane: "t-app", cwd: "/var" });
});

test("plan opens a cue sheet for a folder with a cache entry in another shape", () => {
  const state = { focused: at("t-app", "/repos/app"), panes, registry, projects: { "/repos/app": "/repos/app" } };
  assert.equal(plan({ ...state, mod: "cue-sheet", now: NOW }).type, "open");
});

test("plan opens no pane for a terminal on another machine", () => {
  const state = { focused: at("t-app", "/repos/app"), panes, registry, projects, mod: "cue-sheet", now: NOW };
  assert.deepEqual(plan({ ...state, remote: true }), { type: "remote" });
});

test("plan says a terminal block on another machine is remote, also without a pane", () => {
  const state = { focused: at(null, "/repos/app"), panes, registry, projects, mod: "cue-sheet", now: NOW };
  assert.deepEqual(plan({ ...state, remote: true }), { type: "remote" });
});

test("plan still closes a cue sheet in a space on another machine", () => {
  const state = { focused: at("p1", null, null), panes, registry, projects, mod: "cue-sheet", now: NOW };
  assert.deepEqual(plan({ ...state, remote: true }), { type: "close", pane: "p1" });
});

test("plan covers the three states of the key in one tab", () => {
  assert.equal(decide(at("t-site", "/repos/site")).type, "open");
  assert.equal(decide(at("t-app", "/repos/app")).type, "focus");
  assert.equal(decide(at("p1", null, null)).type, "close");
});

test("claim returns the same registry when the pane is already right", () => {
  assert.equal(claim(registry, "a", { pane: "p1", project: "/repos/app" }), registry);
});

test("claim corrects a cue whose pane id changed", () => {
  const next = claim(registry, "a", { pane: "p9", project: "/repos/app" });
  assert.equal(next.a.pane, "p9");
  assert.equal(next.b.pane, "p2");
  assert.equal(registry.a.pane, "p1");
});

test("claim registers a cue that was missing", () => {
  const next = claim({}, "z", { pane: "p9", project: "/repos/app" });
  assert.deepEqual(next, { z: { pane: "p9", project: "/repos/app" } });
  assert.deepEqual(claim(undefined, "z", { pane: "p9", project: "/repos/app" }).z.pane, "p9");
});

test("claim drops another cue that was registered on the same pane", () => {
  const next = claim(registry, "a", { pane: "p2", project: "/repos/app" });
  assert.deepEqual(Object.keys(next).toSorted(), ["a", "c"]);
});
