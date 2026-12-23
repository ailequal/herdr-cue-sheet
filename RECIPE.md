# Cue Sheet

A pane beside your terminals that holds the prompts you want to run later, one list per Git repository. You write prompts down while an agent works, order them, and paste the next one into the terminal with one key. Everything works with the mouse or with vim-style keys. The pane never sends a prompt or presses Enter for you.

![Cue Sheet](preview.png)

## What you see

The Cue Sheet is a pane on the right of a terminal. It opens at about a third of the tab's width. Every color comes from the active theme, so it follows the person's theme. From top to bottom:

1. **Header.** The project's name in semibold 13px text. Under it the project's folder in 11.5px dim text, cut with "…" when it does not fit.
2. **New-prompt box.** A text area with 8px padding, 8px round corners and a 1px border, which takes the accent color while it has the keyboard. It grows from 1 to 8 rows, then scrolls. Under it, on one line: the hint "Cmd+Enter to add, Esc to clear" in 11px dim text ("Ctrl+Enter" outside macOS), and an **Add** button, 26px high, in the solid color once the box holds text.
3. **Message.** One line of 12px text, shown only when there is something to say. A message about a change has an **Undo** button on its right and goes after 5 seconds. An error stays until the next save that works.
4. **List.** It scrolls, and has three sections: **Pinned**, **Queue** and **Done**.
   - **Title line.** 26px high: an arrow, the name and the count, such as "Queue (4)", in 12px muted text. The arrow points down for an unfolded section and right for a folded one. A section without prompts has no title line. Only **Done** has a **Clear** button, on the right, while it is unfolded.
   - **Prompt card.** A raised background, 8px padding, 8px round corners and a 1px border. The selected card has an accent border while the list has the keyboard. The prompt's text is 13px. A prompt longer than 6 lines or 400 characters shows its start, ending in "…", until it is selected.
   - **Buttons on a card.** A row of 22px buttons with 13px icons. On the left: a grip of six dots, paste and copy. On the right: pin, check, edit and bin. A pinned prompt's pin has the accent color.
   - **Done card.** Muted text, with copy on the left, and restore and bin on the right.
   - **Edit.** The card becomes a text area with the hint "Cmd+Enter to save, Esc to cancel" and the buttons **Cancel** and **Save**.
   - **Empty list.** "No prompts yet. Write one above, or press o." With done prompts only, it starts with "The queue is empty."
5. **Key list.** It takes the place of the list while it is open: the keys in a 132px column in the accent color, what each does beside it in muted 12px text, under the group titles "In the list", "In a text box" and "In the search line".
6. **Bottom line.** 11px dim text. On the left, the mode in the accent color: NORMAL, INSERT or SEARCH. Then the first key of a two-key sequence, or "no action" and a key that did nothing. On the right, the hints "/ search" and "? keys". While a search is open, the line holds "/" and a one-line box without a frame, the count such as "3 of 14", and the buttons "×" and "?".

## How it behaves

The Cue Sheet shows no agent status. It works with prompts and terminals only.

**The one key.** The person binds one key to open the mod. What it does depends on where the keyboard is:

- In a terminal whose project has no Cue Sheet in the tab: a Cue Sheet opens on the right and takes the keyboard.
- In a terminal whose project's Cue Sheet is open: the keyboard goes into that Cue Sheet.
- In a Cue Sheet: the Cue Sheet closes.
- In a terminal outside a Git repository, or on another machine: a notification, and no pane.
- In another kind of pane: the notification "Focus a terminal first."

**Keys in the list (NORMAL).**

- `j` `k` and the up and down arrows move the selection. `gg` and `G` go to the top and the bottom.
- `Enter` or `p` pastes the selected prompt into the terminal. `yy` copies it.
- `o` goes to the new-prompt box. `i` edits the selected prompt.
- `x` marks a prompt as done, or puts a done prompt back. `m` pins or unpins.
- `J` `K`, or Shift with the arrows, move a prompt down or up inside its section.
- `dd`, `Backspace` or `Delete` deletes the prompt. On the unfolded **Done** title they do what **Clear** does. On the other titles they only say that only Done can be cleared.
- `h` or the left arrow folds, and `l` or the right arrow unfolds, the section of the selected row. `Enter` on a title line does both.
- `u` undoes the newest edit, delete, Clear, mark as done or dropped draft.
- `/` opens the search. `?` shows the key list, where `j` `k` `gg` `G` scroll.
- `Esc` goes one step out: it closes a search, else it puts the keyboard back in the terminal. `q` closes the pane.

**Text boxes (INSERT).** `Enter` starts a new line. `Cmd+Enter`, or `Ctrl+Enter` outside macOS, adds the prompt or saves the edit, and nothing else keeps the text. `Esc` drops a draft or an edit. After an add the keyboard stays in the box and the new prompt is selected. A save that fails leaves the text in its box.

**Mouse.** Each key that acts on a prompt also has a button on its card. A click on a card selects it. A click on a title line folds or unfolds its section. A drag by the grip reorders inside a section, with a 2px accent line where the prompt would land. The hints on the bottom line open the search and the key list. A button that copied or pasted shows a check for 1.2 seconds.

**Sections.** Only Done starts folded. A section unfolds by itself when a prompt lands in it. A section with an open edit does not fold. What is folded is not kept when the pane closes.

**Search.** The list shows only the prompts whose text holds every word typed, in any order, without regard to case or to the accents of Latin letters. Every section unfolds and each title shows its number of matches. The words that match have a background in the accent color at a third of its strength. `Enter` gives the keyboard to the list. Prompts cannot be moved, sections cannot be folded and Done cannot be cleared while a search is on.

**Paste.** The prompt goes through the clipboard into the terminal the key was pressed in, else the terminal used last in the tab, else the tab's only terminal. The keyboard moves to that terminal. A terminal in another project gets nothing, and the pane says so. A done prompt is copied, never pasted.

**Done prompts.** A done prompt loses its pin and moves to Done. It cannot be pasted, edited, pinned or moved, and the keys say why. It is removed 8 hours after it was marked, while a Cue Sheet of the project is open.

**Several panes.** Each tab can have a Cue Sheet for the same project. A change in one shows in the others within 2 seconds. A change made to the file by hand shows within 6 seconds.

## Built from

**One mod, `cue-sheet`, and no layout.** It uses no shipped mod. `mod.json` sets `"place": "none"`, `"focusable": true`, an overlay of kind `window` with no frame, 2 by 2 pixels, and one palette entry that runs `mod.open` with `{ "name": "cue-sheet" }`.

**Two roles, told apart by `props`:**

- **Launcher** (no `cue`): opened by the key or the palette as the 2px overlay. It decides what to do from what is on screen, closes itself with `closeOverlay`, then acts. Nothing in it waits.
- **Pane** (`cue`, `cwd`, `terminal`): opened by the launcher with `pane.split`, direction `right`. `cue` is a random id for the pane, `cwd` the folder of the terminal the key was pressed in, `terminal` that terminal's pane id.

**`herdr` functions:** `focused`, `panes`, `spaces`, `props`, `settings`, `theme`, `window`, `checking`, `run`, `notify`, `closeOverlay`, `nextCommand`, `exec`, `readTextFile`, `writeTextFile`, `shared`, `setShared`.

**Commands it runs:** `pane.split`, `pane.close`, `pane.focus`, `pane.go`, `pane.rename`, `pane.resize`, `terminal.paste`, and its own `cue-sheet.enter`, which the launcher sends after it moved the focus to an open Cue Sheet.

**Program it runs:** Git, through `env LC_ALL=C git rev-parse --path-format=absolute --git-common-dir` and `git rev-parse --show-toplevel`, in the terminal's folder, with a timeout of 5000ms. The first answer is the project's id. Git 2.31 or later is needed.

**The prompt file:** `herdr-cue-sheet.json` in the folder Git names, so `.git/herdr-cue-sheet.json` in a normal checkout, shared by all worktrees:

```json
{
  "version": 1,
  "prompts": [{ "id": "k3v9x1ab", "text": "...", "pinned": false, "done": false, "created_at": "...", "done_at": null }]
}
```

Every change writes the whole file with `writeTextFile(path, text, expected)`. A refused write reads the file again and repeats the change, 3 tries in all. Fields the mod does not know are kept. A file it cannot read is never written.

**Shared state:**

- `cue-sheet.panes`: cue id to `{ pane, project }`, the open Cue Sheets.
- `cue-sheet.projects`: folder to `{ project, at }`, what Git said and when. It keeps the last 200 folders.
- `cue-sheet.changed`: `{ project, stamp }`, the last save. Other panes of the project reload on a stamp that is not theirs.
- `cue-sheet.terminal`: `{ tab, pane }`, the terminal the key was pressed in last.

**Timers:** a tick every 2000ms looks at `cue-sheet.changed`, and every third tick reads the file again. The tick does nothing while the window is hidden.

**Art:** ten 13px SVG icons in `icons/`: `check`, `chevron-down`, `chevron-right`, `copy`, `edit`, `grip`, `paste`, `pin`, `restore`, `trash`.

**Files:** `main.js` picks the role. `launcher.js` is the key. `lib/` holds the logic without Herdr: the store, the file, the project, the key map, the rows, the search. `pane/` holds the pane's state and actions. `ui/` draws it.

**The key the person binds**, in the `global` section of `keys.json`: `"cmd-j": "mod.open:cue-sheet"` on macOS, `"ctrl-shift-j": "mod.open:cue-sheet"` on Linux.

## Watch out

- **The launcher must not wait.** An overlay that stays open takes clicks, and the next key press closes it instead of acting. Close the overlay first, then act. Closing the focused pane while the overlay is open leaves the overlay on screen.
- **A pane cannot ask which pane it is.** A new pane finds itself as the Cue Sheet that was not among `panes()` when it started, then registers itself in `cue-sheet.panes`. After a restart the pane is already registered.
- **Herdr's focus is not the keyboard.** `pane.focus` marks the pane as focused but does not hand its view the keyboard. The pane takes it itself when it gets `"focus"` or `"enter"` from `nextCommand()`. The two can arrive in either order, so the pane looks for a short while.
- **A text area types a line break for every Enter**, also for Cmd+Enter, and only then reports the key. Take the text as it was before the key, or prompts are saved with a line break at the cursor and without the text that was selected.
- **`set_value` leaves the cursor at the start.** Move it to the end with `set_selected_range`.
- **`writeTextFile` creates missing folders.** A pane left open would put a `.git` folder back after its repository was deleted. Before the file is created, check that Git's `HEAD` exists beside it.
- **`readTextFile` reads up to 1 MiB.** A save that would take the file past 1,000,000 bytes is refused, or the pane could not read its own list.
- **Git older than 2.31 does not fail.** It prints `--path-format=absolute` back, then a relative path, and ends with success. Accept the answer only when it is one full path.
- **Ask Git for "outside a repository" in English.** `LC_ALL=C` makes the message "not a git repository" readable. Any other failure keeps the pane open with Git's message.
- **Git is not asked on every key press.** A folder found outside Git is trusted for 10 seconds, and a terminal's project for 5 minutes before a paste.
- **A scroll area can only bring a child on screen** (`scroll_to_item`). Scrolling the key list by keys estimates the line at the edge from the scroll position.
- **Settle the selection before drawing the rows.** A selected row can leave the screen: removed, folded away or filtered out. Repaired after the draw, one frame shows no selection and the next key acts on the wrong prompt.
- **`herdr-app check` runs `init()` for real.** Guard with `checking()` and draw sample prompts there. It ends before asynchronous tasks finish, so it cannot test file reads.
- **Plain text cannot color a part of itself.** To mark the words that match a search, the text is drawn word by word in rows that wrap, with spaces as non-breaking spaces and long words cut into pieces of 24 characters. `TextView.markdown` has `highlight_range`, but it would draw a prompt's text as Markdown.
- **There is no `setTimeout`.** Use `cx.timer.after` and `cx.timer.every`, and never keep a `cx` across callbacks.
- **Limits:** 20 undo steps per pane, lost when it closes. 8 rows in a text box. 1 MB per project. One Cue Sheet per project in a tab.
- **It assumes** macOS or Linux, with `env` and `git` where Herdr can run them, and a terminal on this computer. It has no button in the tab bar, on purpose: that would need a personal copy of the layout.

## Done when

- `herdr-app check mods/cue-sheet` passes, and `herdr-app status` lists no errors.
- The key, pressed in a terminal inside a Git repository, opens a pane on the right at about a third of the tab, named "Cue Sheet: " and the repository's name.
- The key pressed again in that terminal goes into the pane, and pressed inside the pane closes it.
- The key pressed in a terminal outside Git shows a notification, and no pane stays open.
- A prompt added with Cmd+Enter, with the cursor in the middle of the text, is saved without a line break. The file appears at `.git/herdr-cue-sheet.json`.
- A worktree of the same repository shows the same list.
- `Enter` on a prompt puts its text in the terminal without running it. From a terminal of another repository, nothing is pasted and the pane says so.
- `m` moves a prompt to Pinned. `x` moves it to Done without its pin, and `u` brings it back with the pin.
- `dd` deletes a prompt and `u` brings it back at its place. An edit saved with Cmd+Enter is undone by `u`.
- `/` and a word leave only the matching prompts, in their sections. `Esc` shows every prompt again.
- Two Cue Sheets of one project, in two tabs, show a change made in either within 2 seconds.
- `node --test tests/` passes.
