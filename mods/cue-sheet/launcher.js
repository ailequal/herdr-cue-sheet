// The key and the command palette open this mod as a tiny overlay. It
// decides at once what to do and closes itself. Then it opens the cue sheet
// of the focused terminal's project, goes into it when it is already open,
// or closes the cue sheet that has the keyboard. A terminal on another
// machine, or in a folder known to be outside Git, gets a notification and
// no pane.
//
// Nothing here waits. An overlay that stays open takes clicks and makes the
// next key press close it instead of acting, so the launcher is gone before
// any other work starts. The pane does the slow part (see pane/pane.js).

import { closeOverlay, focused, notify, panes, props, run, spaces } from "herdr";
import { ENTER, MOD, OUTSIDE, REMOTE } from "./config.js";
import { cueOfPane, newCue, plan, prune, without } from "./lib/registry.js";
import { readProjects, readRegistry, writeRegistry, writeTerminal } from "./state.js";

export function launch() {
  const all = panes();
  const at = focused();
  const space = at ? spaces().find((item) => item.id === at.space) : null;
  const registry = prune(
    readRegistry(),
    all.map((pane) => pane.pane),
  );
  const action = plan({
    focused: at,
    panes: all,
    registry,
    projects: readProjects(),
    mod: MOD,
    now: Date.now(),
    remote: Boolean(space?.machine),
  });

  // The overlay goes first: closing the focused pane while it is open
  // leaves it on screen.
  const overlay = props()?.overlay;
  if (overlay) closeOverlay(overlay);

  if (action.type === "close") {
    const cue = cueOfPane(registry, action.pane);
    if (cue) writeRegistry(without(registry, cue));
    run("pane.close", { pane: action.pane });
  } else if (action.type === "focus") {
    // The cue sheet pastes into the terminal the key was pressed in.
    writeTerminal({ tab: at.tab, pane: at.pane });
    run("pane.focus", { pane: action.pane });
    run(`${MOD}.${ENTER}`);
  } else if (action.type === "open") {
    // Also for a pane that makes way for an open twin: see pane/pane.js.
    writeTerminal({ tab: at.tab, pane: at.pane });
    run("pane.split", {
      pane: action.pane,
      direction: "right",
      mod: MOD,
      props: { cue: newCue(), cwd: action.cwd, terminal: action.pane },
    });
  } else if (action.type === "remote") {
    notify(REMOTE);
  } else if (action.type === "outside") {
    notify(OUTSIDE);
  } else if (action.type === "warn") {
    notify({ title: "Cue sheet", body: "Focus a terminal first.", level: "warning" });
  }
}
