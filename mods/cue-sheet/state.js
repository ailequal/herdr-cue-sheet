// Typed access to the Cue Sheet's entries in Herdr's shared state. Herdr
// keeps that state for every mod and saves it across restarts.

import { setShared, shared } from "herdr";
import { CHANGED, PROJECTS, REGISTRY, TERMINAL } from "./config.js";

/** @typedef {import("./lib/registry.js").Registry} Registry */
/** @typedef {import("./lib/registry.js").Projects} Projects */
/** @typedef {{ project: string, stamp: string }} Change */
/** @typedef {{ tab: string, pane: string }} Terminal */

/** @returns {Registry} the open Cue Sheets, possibly with panes that are gone */
export const readRegistry = () => /** @type {Registry | undefined} */ (shared(REGISTRY)) ?? {};

/** @param {Registry} registry */
export const writeRegistry = (registry) => setShared(REGISTRY, registry);

/** @returns {Projects} */
export const readProjects = () => /** @type {Projects | undefined} */ (shared(PROJECTS)) ?? {};

/** @param {Projects} projects */
export const writeProjects = (projects) => setShared(PROJECTS, projects);

/** @returns {Change | null} the last write to a prompt file */
export const readChange = () => /** @type {Change | undefined} */ (shared(CHANGED)) ?? null;

/** @param {Change} change */
export const writeChange = (change) => setShared(CHANGED, change);

/** @returns {Terminal | null} the terminal the key was pressed in last */
export const readTerminal = () => /** @type {Terminal | undefined} */ (shared(TERMINAL)) ?? null;

/** @param {Terminal} terminal */
export const writeTerminal = (terminal) => setShared(TERMINAL, terminal);
