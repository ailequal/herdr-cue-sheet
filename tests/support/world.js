// A stand-in for the Herdr app, enough to run the mod's pane under Node:
// the `herdr`, `gpui-kit` and `gpui-base` modules, with elements that only
// record what was built, text boxes that behave as Herdr's do, and files
// and Git that are real.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const world = {};

/** Starts from an app with one tab and one terminal in `cwd`. */
export function reset(cwd) {
  Object.assign(world, {
    focus: null,
    shared: {},
    props: {},
    panes: [{ pane: "term-pane", tab: "tab", terminal: "term", cwd }],
    focused: { tab: "tab", pane: "term-pane", terminal: "term", cwd, space: "space" },
    runs: [],
    notifications: [],
    clipboard: null,
    platform: "macos",
    tasks: 0,
    timers: 0,
    // The pane's command loop waits for ever.
    forever: 0,
    scrolled: [],
  });
}

// ---- cx -----------------------------------------------------------------

export function makeCx() {
  const cx = {
    stopped: false,
    notify() {},
    stop_propagation() {
      cx.stopped = true;
    },
    write_to_clipboard(text) {
      world.clipboard = text;
    },
    focus_handle() {
      const handle = { focus: () => setFocus(handle), is_focused: () => world.focus === handle };
      return handle;
    },
    spawn(job) {
      world.tasks += 1;
      Promise.resolve()
        .then(() => job(makeCx()))
        .finally(() => {
          world.tasks -= 1;
        });
    },
    timer: {
      after(ms, fn) {
        // Long timers, such as the one that hides a message, do not hold a test up.
        if (ms >= 1000) return void setTimeout(() => fn(makeCx()), ms).unref();
        world.timers += 1;
        setTimeout(() => {
          world.timers -= 1;
          fn(makeCx());
        }, ms);
      },
      every() {},
    },
  };
  return cx;
}

/** Waits until the tasks and short timers the pane started are done. */
export async function settle() {
  for (let quiet = 0; quiet < 3;) {
    await new Promise((resolve) => setTimeout(resolve, 5));
    quiet = world.tasks <= world.forever && world.timers === 0 ? quiet + 1 : 0;
  }
}

function setFocus(next) {
  const previous = world.focus;
  if (previous === next) return;
  world.focus = next;
  previous?.$emit?.("blur");
  next?.$emit?.("focus");
}

// ---- elements -------------------------------------------------------------

const style = new Proxy(() => style, { get: () => () => style });

function element(state = null) {
  const el = { $id: null, $children: [], $handlers: {}, $state: state, $focus: null };
  const proxy = new Proxy(el, {
    get(target, prop) {
      if (typeof prop === "symbol" || prop === "then") return undefined;
      if (prop in target) return target[prop];
      return (...args) => {
        if (prop === "id") target.$id = args[0];
        else if (prop === "child") target.$children.push(args[0]);
        else if (prop === "children") target.$children.push(...args[0]);
        else if (prop === "when") {
          if (args[0]) args[1](proxy);
        } else if (prop === "hover") args[0](style);
        else if (prop === "track_focus") target.$focus = args[0];
        else if (prop.startsWith("on_")) target.$handlers[prop] = args[args.length - 1];
        return proxy;
      };
    },
  });
  return proxy;
}

const isElement = (node) => node !== null && typeof node === "object" && Array.isArray(node.$children);

/** The elements from the root down to the first one `test` accepts, or null. */
export function pathTo(root, test, path = []) {
  if (!isElement(root)) return null;
  const here = [...path, root];
  if (test(root)) return here;
  for (const child of root.$children) {
    const found = pathTo(child, test, here);
    if (found) return found;
  }
  return null;
}

/** Every piece of text under an element, in order. */
export function texts(root) {
  if (typeof root === "string") return [root];
  if (!isElement(root)) return [];
  return root.$children.flatMap(texts);
}

/** Sends an event up from the last element of a path, until a handler stops it. */
export function dispatch(path, handler, event) {
  const cx = makeCx();
  for (const el of path.toReversed()) {
    el.$handlers[handler]?.(event, cx);
    if (cx.stopped) break;
  }
}

// ---- text boxes -------------------------------------------------------------

function textState(multiLine) {
  let value = "";
  let range = { start: 0, end: 0 };
  const handlers = {};
  const state = {
    value: () => value,
    set_value(next) {
      // Herdr leaves the cursor at the start, and tells of no change.
      value = next;
      range = { start: 0, end: 0 };
    },
    selected_range: () => ({ ...range }),
    set_selected_range(next) {
      range = { ...next };
    },
    set_auto_grow() {},
    on(event, handler) {
      handlers[event] = handler;
      return true;
    },
    focus: () => setFocus(state),
    blur: () => setFocus(null),
    $emit: (event, payload = {}) => handlers[event]?.(payload, makeCx()),
    /** Types text at the cursor, over a selection. */
    $type(text) {
      value = value.slice(0, range.start) + text + value.slice(range.end);
      range = { start: range.start + text.length, end: range.start + text.length };
      state.$emit("change");
    },
    /** Enter: a text area types a line break first, also with Cmd or Ctrl held. */
    $enter(secondary = false) {
      if (multiLine) state.$type("\n");
      state.$emit("submit", { secondary });
    },
  };
  return state;
}

// ---- the three modules ------------------------------------------------------

export const kit = { View: class View {}, div: () => element(), svg: () => element() };

export const base = {
  h_flex: () => element(),
  v_flex: () => element(),
  Textarea: { new: (state) => element(state) },
  Input: { new: (state) => element(state) },
  TextareaState: { new: () => textState(true) },
  InputState: { new: () => textState(false) },
  ScrollHandle: {
    new: () => ({
      scroll_to_item: (index) => void world.scrolled.push(index),
      offset: () => ({ x: 0, y: 0 }),
      viewport_size: () => ({ width: 300, height: 200 }),
      content_size: () => ({ width: 300, height: 600 }),
    }),
  },
};

export const herdr = {
  window: () => ({ platform: world.platform, visible: true }),
  checking: () => false,
  focused: () => world.focused,
  panes: () => world.panes,
  spaces: () => [{ id: "space", machine: null }],
  props: () => world.props,
  settings: () => ({ zoom: 1 }),
  theme: () => new Proxy({}, { get: () => "#000000" }),
  shared: (key) => world.shared[key],
  setShared(key, value) {
    world.shared[key] = value;
  },
  run(command, args) {
    world.runs.push([command, args]);
  },
  notify(notification) {
    world.notifications.push(notification);
  },
  closeOverlay() {},
  nextCommand() {
    world.forever = 1;
    return new Promise(() => {});
  },
  async exec(command, args = [], { cwd } = {}) {
    if (cwd && !existsSync(cwd)) throw new Error(`No such folder: ${cwd}`);
    const run = spawnSync(command, args, { cwd, encoding: "utf8" });
    return { code: run.status, stdout: run.stdout, stderr: run.stderr };
  },
  async readTextFile(path) {
    return existsSync(path) ? readFileSync(path, "utf8") : null;
  },
  async writeTextFile(path, text, expected) {
    const current = existsSync(path) ? readFileSync(path, "utf8") : null;
    if (current !== expected) throw new Error("The file changed outside Herdr.");
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    return null;
  },
};
