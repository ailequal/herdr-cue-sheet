// What a text box held before the key that submits it. Pure: no Herdr
// imports, so `node --test` can load this file.
//
// Herdr's text area types a line break at the cursor for every Enter, also
// for Cmd+Enter and Ctrl+Enter, and only then reports the key. Taken as it
// is, the text would be saved with a line break wherever the cursor was,
// and without the text that was selected.

/** A change this short before the key, in milliseconds, was made by the key itself. */
export const SUBMIT_MS = 50;

/**
 * @param {object} box
 * @param {string} box.now the text in the box when the key is reported
 * @param {string} box.shown the text after the last change the box told of
 * @param {string} box.before the text before that change
 * @param {number} box.age how long ago that change was, in milliseconds
 * @param {number} box.cursor where the cursor is in `now`
 * @param {boolean} [box.byKey] the text area itself reported the key, so
 *   it typed the line break for sure; false for a button
 * @returns {string} the text to save. When the last change is the line
 *   break the key typed, that is `before`, which also has the text that was
 *   selected. When the key typed it and the box told of no change, the line
 *   break before the cursor is taken out. Else it is `now`.
 */
export function beforeSubmit({ now, shown, before, age, cursor, byKey = false }) {
  if (now[cursor - 1] !== "\n") return now;
  if (age >= 0 && age < SUBMIT_MS && shown === now) return before;
  return byKey ? now.slice(0, cursor - 1) + now.slice(cursor) : now;
}
