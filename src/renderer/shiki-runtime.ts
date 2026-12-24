// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  Aggregation entry for Shiki's runtime, JS regex engine, and VS Code Dark+/Light+ themes.
 *
 *  Kept as one module so `scripts/build-esm.mjs` can bundle it into `vendor/shiki.js` without
 *  duplicating `@shikijs/*` internals across separate vendor files — the same pattern
 *  `highlight.ts` uses for highlight.js.
 *--------------------------------------------------------------------------------------------*/

import {
	createHighlighterCore,
	type HighlighterCore,
	type LanguageRegistration,
	type ThemedTokenWithVariants,
} from '@shikijs/core';
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript';
import darkPlus from '@shikijs/themes/dark-plus';
import lightPlus from '@shikijs/themes/light-plus';

export type { HighlighterCore, LanguageRegistration, ThemedTokenWithVariants };
export { createHighlighterCore, createJavaScriptRegexEngine, darkPlus, lightPlus };
