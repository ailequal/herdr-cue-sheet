import assert from "node:assert/strict";
import { test } from "node:test";
import { gitFolder, outsideGit, projectFromGit, projectOfPane } from "../mods/cue-sheet/lib/project.js";

test("a normal checkout stores its prompts in its Git folder", () => {
  assert.deepEqual(projectFromGit("/home/me/repos/app/.git", "/home/me/repos/app"), {
    id: "/home/me/repos/app/.git",
    name: "app",
    folder: "/home/me/repos/app",
    file: "/home/me/repos/app/.git/herdr-cue-sheet.json",
    head: "/home/me/repos/app/.git/HEAD",
  });
});

test("a worktree is the same project as its main checkout", () => {
  const main = projectFromGit("/home/me/repos/app/.git", "/home/me/repos/app");
  const worktree = projectFromGit("/home/me/repos/app/.git", "/home/me/worktrees/app/feature");
  assert.deepEqual(worktree, main);
});

test("the worktrees of a bare repository share one project", () => {
  const one = projectFromGit("/srv/git/app.git", "/home/me/work/app-main");
  const two = projectFromGit("/srv/git/app.git", "/home/me/work/app-fix");
  assert.equal(one.id, "/srv/git/app.git");
  assert.equal(one.id, two.id);
  assert.equal(one.file, two.file);
  assert.equal(one.file, "/srv/git/app.git/herdr-cue-sheet.json");
  assert.equal(one.folder, "/home/me/work/app-main");
});

test("a bare repository without a checkout is named after its folder", () => {
  const project = projectFromGit("/srv/git/app.git", null);
  assert.equal(project.name, "app");
  assert.equal(project.folder, "/srv/git/app.git");
});

test("a submodule stores its prompts in its own Git folder", () => {
  const project = projectFromGit("/home/me/repos/app/.git/modules/lib", "/home/me/repos/app/lib");
  assert.equal(project.id, "/home/me/repos/app/.git/modules/lib");
  assert.equal(project.name, "lib");
  assert.equal(project.folder, "/home/me/repos/app/lib");
  assert.equal(project.file, "/home/me/repos/app/.git/modules/lib/herdr-cue-sheet.json");
});

test("a folder outside a repository has no project", () => {
  assert.equal(projectFromGit(null, null), null);
  assert.equal(projectFromGit("", ""), null);
});

test("trailing slashes are ignored", () => {
  assert.equal(projectFromGit("/home/me/repos/app/.git/", "/home/me/repos/app/").folder, "/home/me/repos/app");
});

test("only Git's not-a-repository answer means outside Git", () => {
  assert.equal(outsideGit(128, "fatal: not a git repository (or any of the parent directories): .git\n"), true);
  assert.equal(outsideGit(128, "fatal: detected dubious ownership in repository at '/x'\n"), false);
  assert.equal(outsideGit(127, "env: git: No such file or directory\n"), false);
});

test("Git's answer is taken as the Git folder only when it is one full path", () => {
  assert.equal(gitFolder("/home/me/repos/app/.git\n"), "/home/me/repos/app/.git");
  assert.equal(gitFolder("/home/me/my repos/app/.git\n"), "/home/me/my repos/app/.git");
  assert.equal(gitFolder("C:/Users/me/app/.git\n"), "C:/Users/me/app/.git");
  // Git 2.30 prints the option it does not know, then a relative path.
  assert.equal(gitFolder("--path-format=absolute\n../.git\n"), null);
  assert.equal(gitFolder("--path-format=absolute\n/home/me/repos/app/.git\n"), null);
  assert.equal(gitFolder(".git\n"), null);
  assert.equal(gitFolder("../../.git\n"), null);
  assert.equal(gitFolder(""), null);
});

// Git as the pane asks it: `answers` maps a folder to a project, to null
// outside Git, or to an Error when Git fails there.
function finder(answers) {
  const asked = [];
  const find = async (cwd) => {
    asked.push(cwd);
    const answer = answers[cwd];
    if (answer instanceof Error) throw answer;
    return answer ?? null;
  };
  return { find, asked };
}
const APP = projectFromGit("/repos/app/.git", "/repos/app");

test("a pane shows the project of the folder it was opened from", async () => {
  const { find, asked } = finder({ "/repos/app/docs": APP });
  assert.deepEqual(await projectOfPane(find, "/repos/app/docs", null), { project: APP, inFolder: APP.id, error: null });
  assert.deepEqual(asked, ["/repos/app/docs"]);
});

test("a new pane outside Git, or whose Git fails, has no project", async () => {
  const { find, asked } = finder({ "/broken": new Error("Git stopped with code 1.") });
  assert.deepEqual(await projectOfPane(find, "/tmp", null), { project: null, inFolder: null, error: null });
  assert.deepEqual(await projectOfPane(find, "/broken", null), {
    project: null,
    inFolder: undefined,
    error: "Git stopped with code 1.",
  });
  assert.deepEqual(asked, ["/tmp", "/broken"]);
});

test("a restored pane keeps its project when its folder is gone", async () => {
  const { find, asked } = finder({ "/worktrees/gone": new Error("No such folder."), [APP.id]: APP });
  assert.deepEqual(await projectOfPane(find, "/worktrees/gone", APP.id), {
    project: APP,
    inFolder: undefined,
    error: null,
  });
  assert.deepEqual(asked, ["/worktrees/gone", APP.id]);
});

test("a restored pane keeps its project when its folder left the repository", async () => {
  const { find } = finder({ [APP.id]: APP });
  assert.deepEqual(await projectOfPane(find, "/worktrees/plain", APP.id), {
    project: APP,
    inFolder: null,
    error: null,
  });
});

test("a restored pane whose folder still answers is not asked twice", async () => {
  const { find, asked } = finder({ "/repos/app": APP });
  await projectOfPane(find, "/repos/app", APP.id);
  assert.deepEqual(asked, ["/repos/app"]);
});

test("a restored pane whose repository is gone too keeps what Git said about its folder", async () => {
  const gone = finder({ "/worktrees/gone": new Error("No such folder."), [APP.id]: new Error("No such folder.") });
  assert.deepEqual(await projectOfPane(gone.find, "/worktrees/gone", APP.id), {
    project: null,
    inFolder: undefined,
    error: "No such folder.",
  });
  const outside = finder({});
  assert.deepEqual(await projectOfPane(outside.find, "/worktrees/plain", APP.id), {
    project: null,
    inFolder: null,
    error: null,
  });
});

test("a restored pane does not take over another repository found in its old Git folder", async () => {
  const other = projectFromGit("/repos/.git", "/repos");
  const { find } = finder({ [APP.id]: other });
  assert.deepEqual(await projectOfPane(find, "/worktrees/gone", APP.id), {
    project: null,
    inFolder: null,
    error: null,
  });
});
