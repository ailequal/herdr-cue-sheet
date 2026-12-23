# herdr-cue-sheet

**Cue Sheet** is a to-do list for prompts, as a mod for the [Herdr](https://herdr.dev) app. Each Git repository gets its own list, in a pane beside your terminals. You use it with the mouse or with vim-style keys, whichever you prefer.

While an agent works, you write down what to ask next. When the agent is ready, you paste the next prompt into its terminal and tick it off.

> **AI usage disclosure**: This codebase was written with LLM-based tools. It is reviewed and tested, but bugs and odd patterns are possible. Review before relying on it in production.

![A Cue Sheet beside a terminal, with its Pinned, Queue and Done sections](preview.png)

- **Write prompts down** as they come to mind, without interrupting an agent.
- **Order them.** Drag to reorder, and pin the important ones to the top.
- **Paste** a prompt into the terminal with one key, or copy it. You press Enter yourself.
- **Tick them off.** Done prompts fold away and are removed after 8 hours.
- **Mouse or keyboard.** Every action has a button. The keyboard does the same with vim-style keys: `j` `k` to move, `i` to edit, `dd` to delete, `/` to search, `u` to undo.

The mod never sends a prompt or presses Enter for you.

## Quick start

1. **Install.** Copy the mod into Herdr's folder. Herdr loads it at once, without a restart.

   ```sh
   git clone https://github.com/ailequal/herdr-cue-sheet.git
   mkdir -p ~/.config/herdr-app/mods
   cp -R herdr-cue-sheet/mods/cue-sheet ~/.config/herdr-app/mods/
   ```

2. **Open it from the command palette.** Focus a terminal inside a Git repository, open Herdr's command palette (`Cmd+Shift+P` on macOS) and run **Cue Sheet: open, focus or close**. The Cue Sheet opens on the right of the terminal.

3. **Bind a key**, so that you do not need the palette. Add one line to the `global` section of `~/.config/herdr-app/keys.json`:

   | System | Line to add                            |
   | ------ | -------------------------------------- |
   | macOS  | `"cmd-j": "mod.open:cue-sheet"`        |
   | Linux  | `"ctrl-shift-j": "mod.open:cue-sheet"` |

   The one key does three things: it opens the Cue Sheet, goes into the one that is open, and closes the one you are in.

4. **Use it.** The keys you need first:

   | Key                                    | What it does                                   |
   | -------------------------------------- | ---------------------------------------------- |
   | Type, then `Cmd+Enter` or `Ctrl+Enter` | Add a prompt. `Cmd` on macOS, `Ctrl` on Linux. |
   | `Esc`                                  | Go from the text box to the list               |
   | `j` `k` or the arrows                  | Move the selection                             |
   | `Enter`                                | Paste the selected prompt into the terminal    |
   | `x`                                    | Mark it as done                                |
   | `?`                                    | Show every key                                 |

   Every action also has a button, so the mouse works too.

The sections below have the details: [Install](#install) with the `just` commands, [Use](#use) with every key, and [Where prompts are stored](#where-prompts-are-stored).

## Status

Version 1.1.0. It is tested with the Herdr app 0.1.21 and herdr-core 0.1.23 on macOS.

On Linux, the tests and the install commands pass. The pane in the real app is untested there so far.

## Requirements

- **The Herdr desktop app**, set up with the herdr-core that runs its terminals. The mod is loaded by the app and never calls herdr-core itself. The Herdr TUI has its own plugins and cannot load this mod.
- **Git 2.31 or later**, where Herdr can run it. The mod asks Git which repository a terminal's folder belongs to, and where that repository's Git folder is. The prompts are stored in that folder, so a folder outside Git has no list. Git 2.31 added the option that returns the folder as a full path. With an older Git the pane shows "Git 2.31 or later is needed" and no list.
- **macOS or Linux.** The mod is not tested on Windows. It probably fails there, because it runs Git through the `env` program, which Windows does not have. It may work when Herdr runs this computer inside WSL.

The mod needs nothing else: no Node.js and no build step. [`just`](https://just.systems) and `rsync` are optional, for the install command. A manual copy works without them.

## Install

The steps are the same on macOS and Linux. Herdr's folder is `~/.config/herdr-app` on both.

1. Clone this repository and go into it:

   ```sh
   git clone https://github.com/ailequal/herdr-cue-sheet.git
   cd herdr-cue-sheet
   ```

2. Copy the mod into the Herdr app folder:

   ```sh
   just install
   ```

   Without `just`, copy the folder yourself:

   ```sh
   mkdir -p ~/.config/herdr-app/mods
   cp -R mods/cue-sheet ~/.config/herdr-app/mods/
   ```

   Herdr loads the mod at once. It needs no restart.

3. Optional: bind a key. Herdr has no screen to edit keys, so open `~/.config/herdr-app/keys.json` and add one line to its `global` section. On macOS:

   ```json
   "cmd-j": "mod.open:cue-sheet"
   ```

   On Linux, untested so far:

   ```json
   "ctrl-shift-j": "mod.open:cue-sheet"
   ```

   The key follows the one that shows and hides the panel in Visual Studio Code, `Cmd+J`. On Linux it has Shift on purpose. A key in the `global` section no longer reaches the terminal, and programs there read Ctrl+J themselves, for example as a new line in an agent's input. Any other free key works as well.

   Herdr applies the file when you save it. After any edit of `keys.json`, Herdr no longer adds its new default shortcuts to that file.

4. Check the install: open the command palette (`Cmd+Shift+P` on macOS), type "cue" and run **Cue Sheet: open, focus or close**. A pane titled "Cue Sheet: " and the project's name opens beside your terminal.

## Use

### Open and close

Focus a terminal, then press your key or run **Cue Sheet: open, focus or close** from the command palette. What it does depends on where you are:

| Where you are                                              | What the key does                                  |
| ---------------------------------------------------------- | -------------------------------------------------- |
| In a terminal, and its project has no Cue Sheet in the tab | Opens the Cue Sheet on the right and goes into it. |
| In a terminal, and its project's Cue Sheet is open         | Goes into the Cue Sheet.                           |
| In a Cue Sheet                                             | Closes it.                                         |
| In another kind of pane                                    | Shows "Focus a terminal first."                    |

So the key takes you one step in, and from inside it closes the pane. `Esc` takes you one step out: from a text box to the list, from a search to the full list, and from the list to the terminal, with the pane left open.

Each project has one Cue Sheet per tab. The pane's own close button and Herdr's close-pane key also close it. The tab keeps the pane across restarts.

### Add a prompt

Type in the box at the top. It grows up to 8 rows, then scrolls. Enter starts a new line. `Cmd+Enter` on macOS, `Ctrl+Enter` elsewhere, or the **Add** button adds the prompt at the end of the **Queue**. An empty box adds nothing, and the pane says so. Spaces and empty lines at the end of a prompt are cut.

The new prompt becomes the selected one, so `Esc` then `Enter` pastes the prompt you just added. `Esc` goes back to the list and clears what you typed and did not add. `u`, or **Undo** in the message, brings that draft back.

A prompt longer than 6 lines or 400 characters shows its start, ending in "…". Select it to see all of it.

### Sections

The list has three sections, each under a title line with its name and how many prompts it holds:

| Section    | What it holds                                     |
| ---------- | ------------------------------------------------- |
| **Pinned** | The prompts you pinned, kept at the top.          |
| **Queue**  | The other prompts, in the order you gave them.    |
| **Done**   | The prompts you marked as done. It starts folded. |

A click on a title line folds or unfolds its section. With the keyboard, `h` or `←` folds and `l` or `→` unfolds the section of the selected row, which can be the title line or one of the section's prompts. `Enter` on a title line does both. A section without prompts shows no title line. What is folded is not kept when the pane closes. A section unfolds by itself when a prompt lands in it: a new prompt in the **Queue**, one you pin or unpin, or one that `u` brings back. A section with an open edit does not fold.

### Buttons on a prompt

| Button    | What it does                                                                   |
| --------- | ------------------------------------------------------------------------------ |
| Six dots  | Drag to reorder. A line shows where the prompt lands.                          |
| Clipboard | Paste the prompt into the terminal, without pressing Enter.                    |
| Squares   | Copy the prompt to the clipboard.                                              |
| Pin       | Move the prompt to the **Pinned** section at the top. Click again to unpin.    |
| Check     | Mark the prompt as done. **Undo** in the message brings it back, with its pin. |
| Pencil    | Edit the text. **Undo** in the message brings the earlier text back.           |
| Bin       | Delete at once. **Undo** in the message above the list brings it back.         |

A done prompt has three buttons: the squares, the bin, and a curved arrow that puts it back in the list.

A prompt moves inside its section, **Pinned** or **Queue**, and not from one to the other. Pin or unpin it for that.

An edit is saved with `Cmd+Enter` on macOS, `Ctrl+Enter` elsewhere, or **Save**. `Esc` or **Cancel** closes the box and keeps the prompt as it was. Saving an empty box changes nothing. When a save fails, the pane says why and the edit stays open with its text. An edit left open is not saved: it is lost when the pane closes or another prompt is edited. When the prompt is removed or marked as done elsewhere, the edit closes and what you typed goes to the new-prompt box.

### Keyboard

The pane works without the mouse. It has three modes, named on its bottom line:

- **NORMAL.** The list has the keyboard and one row is selected: a prompt, with an accent border, or a section title, with a background. Single keys act on it. A click on a prompt also brings you here, and so does a click on an empty part of the pane while no text box is in use.
- **INSERT.** A text box has the keyboard. `Esc` goes back to the list and drops what the box holds unsaved. A list with no open prompts starts here, in the box at the top.
- **SEARCH.** The search line has the keyboard: see [Search](#search).

The arrows, `Enter`, `Esc` and `Backspace` work as anyone expects. The letters follow vim, with each prompt as one line. Press `?` in the list, or click **? keys** on the bottom line, to see the same keys in the pane.

<!-- keys:start -->

**In the list**

| Key                         | What it does                                             |
| --------------------------- | -------------------------------------------------------- |
| `↓` `↑` `j` `k`             | Move the selection                                       |
| `gg` `G`                    | Go to the top, the bottom of the list                    |
| `Enter` `p`                 | Paste into the terminal                                  |
| `h` `l` `←` `→`             | Fold, unfold the section of the selected row             |
| `Enter`                     | On a section title, fold or unfold the section           |
| `yy`                        | Copy                                                     |
| `o`                         | Write a new prompt                                       |
| `i`                         | Edit the prompt                                          |
| `x`                         | Mark as done, or put a done prompt back                  |
| `u`                         | Undo the last edit, delete, Clear, done or dropped draft |
| `m`                         | Pin or unpin                                             |
| `J` `K` `Shift+↓` `Shift+↑` | Move the prompt down, up                                 |
| `dd` `Backspace` `Delete`   | Delete the prompt, or clear the unfolded Done section    |
| `/`                         | Search the prompts                                       |
| `Esc`                       | Close the search, or go back to the terminal             |
| `q`                         | Close the pane                                           |
| `?`                         | Show or hide the keys                                    |

**In a text box**

| Key                      | What it does                                        |
| ------------------------ | --------------------------------------------------- |
| `Cmd+Enter` `Ctrl+Enter` | Add the prompt, or save the edit                    |
| `Enter`                  | Start a new line                                    |
| `Esc`                    | Go back to the list, and drop the draft or the edit |

**In the search line**

| Key     | What it does                                |
| ------- | ------------------------------------------- |
| `Enter` | Go to the list, with only the matches in it |
| `Esc`   | Close the search and show every prompt      |

<!-- keys:end -->

`Cmd+Enter` is the key on macOS and `Ctrl+Enter` the one elsewhere.

While the key list is open, `j` `k`, the arrows, `gg` and `G` scroll it, and `Esc`, `q` and `?` hide it.

`gg`, `yy` and `dd` are two keys. The bottom line shows the first one while it waits. Any other key cancels it. For a key that does nothing, the bottom line shows "no action" and the key.

### Where a paste goes

Paste puts the prompt in the terminal you pressed the key in. When you reached the pane another way, it goes to the terminal you used last in the same tab, or to the tab's only terminal. The keyboard moves to that terminal with the paste, so you can press Enter there. With several terminals in the tab and none of them used yet, the pane asks you to click the one to paste into.

The terminal has to be inside the same project as the Cue Sheet. Otherwise the pane says so and pastes nothing, so a prompt for one project cannot land in an agent of another.

### Search

`/` in the list, or a click on **/ search** on the bottom line, opens the search line at the bottom of the pane, as in vim. The list follows what you type and shows only the prompts that match, with the words that match marked in each prompt. The count is beside the line, such as "3 of 14".

- **What matches.** A prompt matches when its text holds every word you typed, in any order. Upper and lower case are the same, and so are Latin letters with and without an accent.
- **Sections.** All three are searched, and each title shows how many of its prompts match. Every section unfolds while a search is on, so done prompts that match show under **Done**.
- **Using the matches.** `Enter` gives the keyboard to the list, and its keys work on the matches: `j` `k`, `Enter` to paste, `i`, `x`, `dd`. `/` goes back into the search line.
- **Closing.** `Esc` closes the search, from its line or from the list, and every prompt shows again. So does the **×** on the line. Adding a prompt, or bringing one back with `u`, closes it too.
- **Not during a search.** Prompts cannot be moved, sections cannot be folded and **Done** cannot be cleared while a search is on.

A search covers the open project only, and is not kept when the pane closes.

### Undo

`u` undoes the newest edit, delete, **Clear**, mark as done or dropped draft made in this pane, one step at a time. Each of them shows a message with an **Undo** button for 5 seconds, which does the same. A draft dropped with `Esc` goes back into the new-prompt box. With nothing left to undo, it puts the newest done prompt back in the list. The pane keeps the last 20 steps until it closes or reloads.

Not undone by `u`: a pin, a move, a new prompt and a done prompt put back in the list. Each has a key that reverses it: `m`, `J` `K`, `dd` and `x`. There is no redo.

### Done prompts

A done prompt loses its pin and moves to the **Done** section at the bottom of the list. Unfold it to copy a prompt, put it back in the list, delete it, or remove them all with **Clear**, which `u` undoes. With the keyboard, `dd`, `Backspace` or `Delete` on the unfolded **Done** title does what **Clear** does. Only **Done** has **Clear**, so the other sections cannot be emptied by mistake: on their title lines those keys only say so. A done prompt cannot be pasted, edited, pinned or moved: put it back in the list first.

Done prompts are removed 8 hours after you marked them. The removal runs while a Cue Sheet of the project is open, so an older one goes the next time you open the pane.

## Where prompts are stored

Each project keeps its prompts in one JSON file, `herdr-cue-sheet.json`, inside the repository's Git folder: `.git/herdr-cue-sheet.json` in a normal checkout. Git LFS, git-annex and Graphite keep their own data there in the same way.

- **Nothing to set up.** Git never tracks or shows files in its own folder, so the prompts cannot be committed by mistake and need no gitignore rule.
- **Safe from cleanups.** `git clean`, also with `-x` or `-X`, does not touch the Git folder.
- **One list per repository.** All worktrees of a repository share its Git folder, and so its prompts, also when the repository is a bare clone. A submodule has its own Git folder, and so its own list.
- **Private.** A clone, a push or a fork does not copy the file.

A terminal outside a Git repository has no list, and no prompts are stored for it. The key shows a notification there in place of a Cue Sheet. After a `git init` in such a folder, the key works within 10 seconds. When Git fails for another reason, the pane stays open and shows Git's message.

To find the file of the repository you are in:

```sh
echo "$(git rev-parse --path-format=absolute --git-common-dir)/herdr-cue-sheet.json"
```

### How the file is kept

- **Found through Git.** For the folder of your terminal, the mod runs `git rev-parse --path-format=absolute --git-common-dir`. That folder identifies the project and holds its file.
- **Written on every change.** Each change saves the whole list at once. The file appears with the first prompt.
- **Shared by open panes.** A Cue Sheet reloads when another one of the same project saves, and reads the file again every 6 seconds.
- **No lost changes.** A save is refused when the file changed after the pane read it. The pane then reads the file again and repeats the change on the new list. After 3 tries it says the prompts could not be saved.
- **Kept under 1 MB.** Herdr reads a text file up to 1 MiB. A change that would take the file past 1 MB is not saved, and the pane says the list is full. Removing prompts always works.

### File format

```json
{
  "version": 1,
  "prompts": [
    {
      "id": "k3v9x1ab",
      "text": "Run the tests and fix what fails.",
      "pinned": false,
      "done": false,
      "created_at": "2026-12-21T09:30:00.000Z",
      "done_at": null
    }
  ]
}
```

Pinned prompts and the others each show in the file's order. Done prompts show the newest first. A done prompt has `done` set to `true` and the time in `done_at`, which starts its 8 hours.

You can edit the file by hand, and the pane picks the change up within a few seconds. Each prompt needs a `text` and an `id` that no other prompt has. Fields the mod does not know are kept. When the file holds something the mod cannot read, the pane shows an error and writes nothing until you fix or remove the file.

## Limits

- **No button in the tab bar.** The Cue Sheet is a pane, so it has no button beside Files and Changes. Herdr's own layouts cannot take a new block, and a button would need a personal copy of the layout, which no longer receives Herdr's layout updates. The mod avoids that copy on purpose.
- **One tab at a time.** A pane belongs to the tab where you opened it. Other tabs and spaces need their own pane.
- **A folder change is not followed.** A Cue Sheet keeps the project it was opened for, also when its terminal moves to another folder. After a restart it keeps that project too, also when the folder it was opened from is gone, such as a removed worktree.
- **This computer only.** Prompts are stored on the computer that runs the Herdr app. A terminal in a space on another machine has no list: the key shows a notification there. Nothing syncs between computers.
- **Git repositories only.** A terminal outside a Git repository has no list. The first press of the key in a folder can open a pane for a moment, while Git answers: outside Git, or when the project's Cue Sheet is already open in the tab.
- **Prompts live in the repository.** Deleting a repository, or cloning it again, starts with an empty list. Nothing in the repository backs the prompts up. A Cue Sheet left open after its repository was deleted saves nothing and says so.
- **Paste uses the clipboard.** Pasting a prompt replaces what you had copied.
- **1 MB per project.** A list cannot grow past 1 MB, which is far more than prompts need. Delete prompts or clear **Done** to make room.
- **Fixed cleanup time.** Done prompts are removed after 8 hours, and there is no setting to change it.
- **Manual key binding.** You add the key to `keys.json` yourself.

## Update and uninstall

To update, pull the repository and install again. Open Cue Sheets reload by themselves.

```sh
git pull
just install
```

`just install` also removes files the new version no longer has. Without `just`, delete the old copy first, so no old file stays behind:

```sh
git pull
rm -rf ~/.config/herdr-app/mods/cue-sheet
cp -R mods/cue-sheet ~/.config/herdr-app/mods/
```

To uninstall:

1. Close the open Cue Sheets.

2. Remove the mod:

   ```sh
   just uninstall
   ```

   Without `just`:

   ```sh
   rm -rf ~/.config/herdr-app/mods/cue-sheet
   ```

3. Remove the key from `keys.json`, when you added one.

4. Optional: delete the prompts of a project. Run this inside the repository:

   ```sh
   rm "$(git rev-parse --path-format=absolute --git-common-dir)/herdr-cue-sheet.json"
   ```

The prompts of the other projects stay in their Git folders until you delete them the same way. Herdr also keeps a few small `cue-sheet.*` entries in `~/.config/herdr-app/shared.json`. They do no harm.

## Development

The development tools are [oxc](https://oxc.rs)'s `oxlint` and `oxfmt`, and TypeScript for the type-check. They need Node.js 26, the current LTS, and are pinned in `package-lock.json`. npm and the `just` recipes that use them stop with an error on another Node.js version. `just check`, `status`, `typecheck` and `verify` also need the `herdr-app` command. Install them once:

```sh
just setup
```

The `justfile` holds the project commands. Run `just` to list them.

| Recipe              | What it does                                                     |
| ------------------- | ---------------------------------------------------------------- |
| `just setup`        | Installs the development tools at their locked versions.         |
| `just install`      | Syncs the mod into the Herdr app folder.                         |
| `just uninstall`    | Removes the mod from the Herdr app folder.                       |
| `just check`        | Installs the mod, then runs `herdr-app check`.                   |
| `just status`       | Shows the Herdr app status, with mod errors.                     |
| `just test`         | Runs the unit tests with Node.js.                                |
| `just lint`         | Lints the JavaScript with `oxlint`. Warnings fail too.           |
| `just lint-fix`     | Applies the fixes `oxlint` can make by itself.                   |
| `just format`       | Formats every file with `oxfmt`: JavaScript, JSON and Markdown.  |
| `just format-check` | Reports files that `oxfmt` would change.                         |
| `just typecheck`    | Type-checks the mod against the types of your Herdr app.         |
| `just verify`       | Runs the tests, the linter, the format check and the type-check. |

Run `just verify` before a commit.

The recipes use `~/.config/herdr-app` as the Herdr app folder. Set `HERDR_APP_HOME` to use another one.

The tools read their settings from these files:

- `.oxlintrc.jsonc`: the lint rules, with a comment for each rule turned off or relaxed.
- `.oxfmtrc.json`: the formatting, with lines up to 120 characters.
- `tsconfig.json`: the type-check. `just typecheck` has Herdr write its type file for a scratch copy of the mod and keeps it in `types/`, which Git ignores. Your installed mod is not touched.

### Layout

The mod is plain JavaScript for Herdr's mod runtime, with no build step. Its folder, `mods/cue-sheet/`, is split by what each file is about:

| Path          | What it holds                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mod.json`    | What Herdr reads about the mod: its title and its command palette entry.                                                                                                    |
| `main.js`     | The entry point Herdr loads. Picks the launcher or the pane.                                                                                                                |
| `launcher.js` | What the key and the palette entry do: open, focus or close a Cue Sheet.                                                                                                    |
| `config.js`   | Names and numbers shared by the other files.                                                                                                                                |
| `state.js`    | Typed access to the Cue Sheet's entries in Herdr's shared state.                                                                                                            |
| `lib/`        | Pure logic and data, without Herdr: the project, the prompt list and its file, the key map, the search, the text of a box before its key, the registry, the prompt preview. |
| `pane/`       | The pane's state, and what the person does: prompts, keys, search, drag, paste.                                                                                             |
| `ui/`         | What the pane looks like.                                                                                                                                                   |
| `icons/`      | The pane's icons.                                                                                                                                                           |

The tests are in `tests/`. `lib/` has unit tests. The pane is tested through stand-ins for Herdr's modules, in `tests/support/`: `tests/pane.test.js` runs the real pane with real files and real Git, and drives it with keys, typing and clicks. What only Herdr can show, such as the look of the pane, is not tested. Every file is linted, and the mod's files are type-checked. `herdr-app check`, through `just check`, loads the whole mod and draws the pane once with sample prompts, an open edit, a message with Undo, the search line and the key list.

## Gallery files

`RECIPE.md` and `preview.png` are for the mod gallery at [herdr.dev/mods](https://herdr.dev/mods). The recipe is the brief another agent could build this mod from. They are not copied by `just install`.

## Changelog

Changes are listed in [CHANGELOG.md](CHANGELOG.md), which follows [Keep a Changelog 2.0.0](https://keepachangelog.com/en/2.0.0/). Versions follow [Semantic Versioning](https://semver.org/).

## License

[MIT](LICENSE)
