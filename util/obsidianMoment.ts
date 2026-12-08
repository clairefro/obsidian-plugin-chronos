import { moment } from "obsidian";

// esbuild.config.mjs sends every "moment" import here, including the ones
// inside chronos-timeline-md, so the plugin uses Obsidian's own moment (which
// already has every locale) instead of bundling more copies of it.
export default moment;
