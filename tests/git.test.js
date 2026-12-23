// Runs real Git on repositories made in a temporary folder, to check that
// the answers the mod asks Git for lead to the right project and file, and
// that Git leaves the prompt file alone.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PROMPT_FILE, gitFolder, outsideGit, projectFromGit, projectOfPane } from "../mods/cue-sheet/lib/project.js";

// The same identity for every commit, without reading the user's Git config.
const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.invalid",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.invalid",
};

const git = (cwd, ...args) => execFileSync("git", args, { cwd, env: ENV, encoding: "utf8" }).trim();

// What the mod asks Git, as pane/env.js does.
const projectOf = (cwd) => {
  const ask = (...args) => {
    try {
      return git(cwd, ...args);
    } catch {
      return null;
    }
  };
  const commonDir = ask("rev-parse", "--path-format=absolute", "--git-common-dir");
  if (commonDir === null) return null;
  const folder = gitFolder(commonDir);
  assert.ok(folder, "Git names its folder as one full path");
  return projectFromGit(folder, ask("rev-parse", "--show-toplevel"));
};

// Herdr refuses to run a program in a folder that does not exist.
const find = async (cwd) => {
  if (!existsSync(cwd)) throw new Error("No such folder.");
  return projectOf(cwd);
};

let root;
const at = (...parts) => join(root, ...parts);

before(() => {
  // realpath: on macOS the temporary folder is reached through a symlink.
  root = realpathSync(mkdtempSync(join(tmpdir(), "cue-sheet-git-")));
  git(root, "init", "-q", "-b", "main", "app");
  writeFileSync(at("app", "a.txt"), "a\n");
  git(at("app"), "add", "a.txt");
  git(at("app"), "commit", "-q", "-m", "first");
  git(at("app"), "worktree", "add", "-q", "-b", "feature", at("app-feature"));

  git(root, "clone", "-q", "--bare", at("app"), at("bare.git"));
  git(at("bare.git"), "worktree", "add", "-q", at("bare-one"), "main");
  git(at("bare.git"), "worktree", "add", "-q", "-b", "two", at("bare-two"), "main");

  git(root, "init", "-q", "-b", "main", "host");
  git(at("host"), "-c", "protocol.file.allow=always", "submodule", "add", "-q", at("app"), "lib");
});

after(() => rmSync(root, { recursive: true, force: true }));

test("a checkout stores its prompts in its .git folder", () => {
  const project = projectOf(at("app"));
  assert.equal(project.id, at("app", ".git"));
  assert.equal(project.file, at("app", ".git", PROMPT_FILE));
  assert.equal(project.folder, at("app"));
  assert.equal(project.name, "app");
});

test("a subfolder and a worktree are the same project as the checkout", () => {
  const main = projectOf(at("app"));
  mkdirSync(at("app", "docs", "deep"), { recursive: true });
  assert.deepEqual(projectOf(at("app", "docs", "deep")), main);
  assert.deepEqual(projectOf(at("app-feature")), main);
});

test("the worktrees of a bare clone share one project in the bare folder", () => {
  const one = projectOf(at("bare-one"));
  const two = projectOf(at("bare-two"));
  assert.equal(one.id, at("bare.git"));
  assert.equal(one.file, two.file);
  assert.equal(one.file, at("bare.git", PROMPT_FILE));
  assert.equal(one.folder, at("bare-one"));
});

test("a submodule is its own project, stored in its own Git folder", () => {
  const project = projectOf(at("host", "lib"));
  assert.equal(project.id, at("host", ".git", "modules", "lib"));
  assert.equal(project.folder, at("host", "lib"));
  assert.notEqual(project.id, projectOf(at("host")).id);
});

test("a folder outside Git has no project", () => {
  assert.equal(projectOf(root), null);
});

test("Git's answer outside a repository is read as outside Git, as pane/env.js asks it", () => {
  const result = spawnSync("env", ["LC_ALL=C", "git", "rev-parse", "--path-format=absolute", "--git-common-dir"], {
    cwd: root,
    env: ENV,
    encoding: "utf8",
  });
  assert.equal(outsideGit(result.status, result.stderr), true);
});

test("Git does not show, track or clean the prompt file", () => {
  const project = projectOf(at("app"));
  writeFileSync(project.file, '{ "version": 1, "prompts": [] }\n');
  writeFileSync(at("app", "untracked.txt"), "x\n");
  writeFileSync(at("app", ".gitignore"), "ignored.txt\n");
  writeFileSync(at("app", "ignored.txt"), "x\n");

  assert.doesNotMatch(git(at("app"), "status", "--porcelain", "--ignored"), /herdr-cue-sheet/);
  git(at("app"), "clean", "-f", "-d", "-x");
  assert.equal(existsSync(at("app", "untracked.txt")), false, "git clean removed the untracked file");
  assert.equal(existsSync(at("app", "ignored.txt")), false, "git clean removed the ignored file");
  assert.equal(existsSync(project.file), true, "the prompt file is still there");
});

test("a clone does not copy the prompt file", () => {
  const project = projectOf(at("app"));
  writeFileSync(project.file, '{ "version": 1, "prompts": [] }\n');
  git(root, "clone", "-q", at("app"), at("copy"));
  assert.equal(existsSync(at("copy", ".git", PROMPT_FILE)), false);
});

test("Git asked in a project's own Git folder names the same project", () => {
  for (const cwd of [at("app"), at("app-feature"), at("bare-one"), at("host", "lib")]) {
    const project = projectOf(cwd);
    const again = projectOf(project.id);
    assert.equal(again.id, project.id, cwd);
    assert.equal(again.file, project.file, cwd);
  }
});

test("a pane restored after its worktree was removed keeps the repository's list", async () => {
  git(at("app"), "worktree", "add", "-q", "-b", "short-lived", at("app-short"));
  const shown = projectOf(at("app-short"));
  assert.equal(shown.id, at("app", ".git"));
  git(at("app"), "worktree", "remove", at("app-short"));
  assert.equal(existsSync(at("app-short")), false);

  const { project, inFolder, error } = await projectOfPane(find, at("app-short"), shown.id);
  assert.equal(error, null);
  assert.equal(inFolder, undefined);
  assert.deepEqual(project, projectOf(at("app")));

  // The folder is back as a plain folder outside Git: the pane keeps its project.
  mkdirSync(at("app-short"));
  const plain = await projectOfPane(find, at("app-short"), shown.id);
  assert.equal(plain.inFolder, null);
  assert.equal(plain.project.file, shown.file);
});

test("a pane restored after its repository was deleted has no project", async () => {
  git(root, "init", "-q", "-b", "main", "doomed");
  mkdirSync(at("doomed", "src"));
  const shown = projectOf(at("doomed", "src"));
  rmSync(at("doomed", ".git"), { recursive: true });
  // The folder stays and is outside Git now.
  assert.deepEqual(await projectOfPane(find, at("doomed", "src"), shown.id), {
    project: null,
    inFolder: null,
    error: null,
  });
  rmSync(at("doomed"), { recursive: true });
  const gone = await projectOfPane(find, at("doomed", "src"), shown.id);
  assert.equal(gone.project, null);
  assert.equal(gone.error, "No such folder.");
});
