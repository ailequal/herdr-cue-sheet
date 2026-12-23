// The theme's colors. Herdr's types give theme() plain strings, while the
// elements take "#rrggbb" colors: the colors are the same, only the types
// differ, so they are converted here once.

import { theme } from "herdr";

/** @typedef {Record<string, import("gpui-kit").Color>} Palette */

/** @returns {Palette} */
export const palette = () => /** @type {Palette} */ (theme());
