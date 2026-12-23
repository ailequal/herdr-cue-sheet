# Changelog

All notable changes to this project are listed in this file. The format follows [Keep a Changelog 2.0.0](https://keepachangelog.com/en/2.0.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.0] - 2026-12-23

### Added

- Marks on the words that match a search, in each prompt.

### Changed

- The name is written "Cue Sheet" in the pane's title, the command palette entry and the notifications.

## [1.0.0] - 2026-12-23

### Added

- Cue Sheet pane that opens, takes the keyboard and closes with one key or from the command palette, one per project in a tab.
- Prompt list stored in the repository's Git folder, shared by its worktrees, with an editor to add prompts.
- Edit, delete and drag to reorder for prompts.
- Pinned, Queue and Done sections that fold, each with its count, by click, `Enter`, `h` and `l`.
- Pin for open prompts, mark as done, and restore and Clear for done prompts.
- Removal of done prompts after 8 hours.
- Copy to the clipboard, and paste into the terminal of the same project, without pressing Enter.
- Keyboard use of the list with arrows and vim keys, a mode line and a key list.
- Search of a project's prompts with `/`, on a line at the bottom of the pane.
- Bottom line hints that open the search and the key list with the mouse.
- Reload of open panes when the prompt file changes, by another pane or by hand, without lost changes.
- Limit of 1 MB for a project's prompt file.
- Undo of edits, deletes, Clear, done marks and dropped drafts, with `u` or the Undo button in the message.
- Notification in place of a Cue Sheet for a terminal outside Git or on another machine.
- Pane name with the project's name, and a shortened view of long prompts until selected.

[Unreleased]: https://github.com/ailequal/herdr-cue-sheet/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/ailequal/herdr-cue-sheet/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/ailequal/herdr-cue-sheet/releases/tag/v1.0.0
