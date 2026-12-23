// Cue Sheet: a pane with the prompts to run later in one project.
//
// Herdr loads this file for every copy of the mod. A copy has one of two
// roles, told apart by its props:
// - the pane (`props().cue`), opened with `pane.split`: pane/pane.js;
// - the launcher (no `cue`), opened as a tiny overlay by the key or the
//   command palette: launcher.js. It acts and closes at once.
//
// Folders:
// - lib/   pure logic and data, without Herdr: tested with `just test`;
// - pane/  the pane's state and what the person does with it;
// - ui/    what the pane looks like.

import { div } from "gpui-kit";
import { checking, props } from "herdr";
import { launch } from "./launcher.js";
import { CueSheet } from "./pane/pane.js";

export default class Main extends CueSheet {
  init(initialProps, cx) {
    // `herdr-app check` draws the pane, with sample prompts.
    this.isLauncher = !props()?.cue && !checking();
    if (this.isLauncher) {
      launch();
      return;
    }
    super.init(initialProps, cx);
  }

  render() {
    return this.isLauncher ? div() : super.render();
  }
}
