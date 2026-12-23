// The lines of the list, top to bottom, and the row that stays selected
// when the list changes. Pure: no Herdr imports, so `node --test` can load
// this file.

import { headerRow, promptRows } from "./keys.js";

/**
 * @typedef {{ kind: "title", section: string, count: number, open: boolean, row: string }
 *   | { kind: "prompt", section: string, prompt: { id: string }, row: string }
 *   | { kind: "empty", done: boolean }
 *   | { kind: "none" }} Line
 *   a section's title line, a prompt, the line that says nothing is open
 *   (`done`: there are done prompts), or the line that says a search found
 *   nothing. Only the first two are rows the keyboard can select.
 */

/**
 * The lines of the list. A section without prompts has no title line. A
 * folded section shows its title only, and a search unfolds every section.
 *
 * @param {Record<string, { id: string }[]>} lists the prompts of each section, as a search left them
 * @param {Record<string, boolean>} folded which sections are folded
 * @param {boolean} searching
 * @param {string[]} order the sections, top to bottom, with the done one last
 * @returns {Line[]}
 */
export function listLines(lists, folded, searching, order) {
  /** @type {Line[]} */
  const lines = [];
  const last = order[order.length - 1];
  const open = order.slice(0, -1).reduce((count, section) => count + lists[section].length, 0);
  for (const section of order) {
    const prompts = lists[section];
    // With nothing open, the list says so above the done prompts.
    if (section === last && !searching && open === 0) lines.push({ kind: "empty", done: prompts.length > 0 });
    if (prompts.length === 0) continue;
    const unfolded = searching || !folded[section];
    lines.push({ kind: "title", section, count: prompts.length, open: unfolded, row: headerRow(section) });
    if (unfolded) for (const prompt of prompts) lines.push({ kind: "prompt", section, prompt, row: prompt.id });
  }
  if (searching && lines.length === 0) lines.push({ kind: "none" });
  return lines;
}

/** The rows the keyboard can select, from the lines of the list. */
export function rowsOf(lines) {
  return lines.flatMap((line) => (line.kind === "title" || line.kind === "prompt" ? [line.row] : []));
}

/**
 * The row to select after the list changed. A row still on screen stays
 * selected. One that left, because its prompt was removed, folded away or
 * filtered out, hands over to the next prompt that was below it, else to
 * the one above, else to the first prompt, else to the first title line.
 *
 * @param {string | null} selected
 * @param {string[]} before the rows when `selected` was chosen
 * @param {string[]} rows the rows now
 * @returns {string | null}
 */
export function repairSelection(selected, before, rows) {
  if (selected === null || rows.includes(selected)) return selected;
  const prompts = promptRows(rows);
  const here = new Set(prompts);
  const at = before.indexOf(selected);
  if (at >= 0) {
    for (let i = at + 1; i < before.length; i++) if (here.has(before[i])) return before[i];
    for (let i = at - 1; i >= 0; i--) if (here.has(before[i])) return before[i];
  }
  return prompts[0] ?? rows[0] ?? null;
}
