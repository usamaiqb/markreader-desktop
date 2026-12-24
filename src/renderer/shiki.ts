// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  On-demand Shiki highlighter for `CodeViewer`.
 *
 *  Loaded dynamically only when a code file needs syntax highlighting (never for Markdown or
 *  plain text). Each TextMate grammar is a separate dynamic import so opening a Rust file
 *  loads only Rust, never Python or TypeScript. Uses Shiki's pure-JS RegExp engine so strict
 *  CSP stays free of `wasm-unsafe-eval`.
 *--------------------------------------------------------------------------------------------*/

import type { ShikiLangId } from './languages';
import {
	createHighlighterCore,
	createJavaScriptRegexEngine,
	darkPlus,
	lightPlus,
	type HighlighterCore,
	type LanguageRegistration,
	type ThemedTokenWithVariants,
} from './shiki-runtime';

type LangModule = { readonly default: LanguageRegistration[] };

const LANG_LOADERS: Readonly<Record<ShikiLangId, () => Promise<LangModule>>> = {
	astro: () => import('@shikijs/langs/astro'),
	bat: () => import('@shikijs/langs/bat'),
	c: () => import('@shikijs/langs/c'),
	clojure: () => import('@shikijs/langs/clojure'),
	cmake: () => import('@shikijs/langs/cmake'),
	cpp: () => import('@shikijs/langs/cpp'),
	csharp: () => import('@shikijs/langs/csharp'),
	css: () => import('@shikijs/langs/css'),
	dart: () => import('@shikijs/langs/dart'),
	diff: () => import('@shikijs/langs/diff'),
	docker: () => import('@shikijs/langs/docker'),
	dotenv: () => import('@shikijs/langs/dotenv'),
	elixir: () => import('@shikijs/langs/elixir'),
	fsharp: () => import('@shikijs/langs/fsharp'),
	go: () => import('@shikijs/langs/go'),
	graphql: () => import('@shikijs/langs/graphql'),
	groovy: () => import('@shikijs/langs/groovy'),
	haskell: () => import('@shikijs/langs/haskell'),
	html: () => import('@shikijs/langs/html'),
	ini: () => import('@shikijs/langs/ini'),
	java: () => import('@shikijs/langs/java'),
	javascript: () => import('@shikijs/langs/javascript'),
	json: () => import('@shikijs/langs/json'),
	jsonc: () => import('@shikijs/langs/jsonc'),
	jsx: () => import('@shikijs/langs/jsx'),
	julia: () => import('@shikijs/langs/julia'),
	kotlin: () => import('@shikijs/langs/kotlin'),
	latex: () => import('@shikijs/langs/latex'),
	less: () => import('@shikijs/langs/less'),
	lua: () => import('@shikijs/langs/lua'),
	make: () => import('@shikijs/langs/make'),
	markdown: () => import('@shikijs/langs/markdown'),
	nginx: () => import('@shikijs/langs/nginx'),
	nix: () => import('@shikijs/langs/nix'),
	'objective-c': () => import('@shikijs/langs/objective-c'),
	perl: () => import('@shikijs/langs/perl'),
	php: () => import('@shikijs/langs/php'),
	powershell: () => import('@shikijs/langs/powershell'),
	prisma: () => import('@shikijs/langs/prisma'),
	proto: () => import('@shikijs/langs/proto'),
	python: () => import('@shikijs/langs/python'),
	r: () => import('@shikijs/langs/r'),
	ruby: () => import('@shikijs/langs/ruby'),
	rust: () => import('@shikijs/langs/rust'),
	scala: () => import('@shikijs/langs/scala'),
	scss: () => import('@shikijs/langs/scss'),
	shellscript: () => import('@shikijs/langs/shellscript'),
	sql: () => import('@shikijs/langs/sql'),
	svelte: () => import('@shikijs/langs/svelte'),
	swift: () => import('@shikijs/langs/swift'),
	terraform: () => import('@shikijs/langs/terraform'),
	toml: () => import('@shikijs/langs/toml'),
	tsx: () => import('@shikijs/langs/tsx'),
	typescript: () => import('@shikijs/langs/typescript'),
	vue: () => import('@shikijs/langs/vue'),
	wasm: () => import('@shikijs/langs/wasm'),
	xml: () => import('@shikijs/langs/xml'),
	yaml: () => import('@shikijs/langs/yaml'),
	zig: () => import('@shikijs/langs/zig'),
};

let highlighter: HighlighterCore | undefined;
let highlighterPromise: Promise<HighlighterCore> | undefined;
const loadedLangs = new Set<ShikiLangId>();
const loadingLangs = new Map<ShikiLangId, Promise<void>>();

async function getHighlighter(): Promise<HighlighterCore> {
	if (highlighter) {
		return highlighter;
	}
	highlighterPromise ??= createHighlighterCore({
		themes: [darkPlus, lightPlus],
		langs: [],
		engine: createJavaScriptRegexEngine({ forgiving: true }),
	}).then(instance => {
		highlighter = instance;
		return instance;
	});
	return highlighterPromise;
}

/** Ensures Shiki and `lang`'s TextMate grammar are loaded before rendering. */
export async function ensureShikiLanguage(lang: ShikiLangId): Promise<void> {
	if (loadedLangs.has(lang)) {
		return;
	}
	let pending = loadingLangs.get(lang);
	if (!pending) {
		pending = (async () => {
			const [instance, mod] = await Promise.all([getHighlighter(), LANG_LOADERS[lang]()]);
			await instance.loadLanguage(mod.default);
			loadedLangs.add(lang);
		})().finally(() => {
			loadingLangs.delete(lang);
		});
		loadingLangs.set(lang, pending);
	}
	await pending;
}

/**
 * Tokenizes `text` into per-line dual-theme tokens (`dark-plus` and `light-plus`).
 * Returns `undefined` if `lang` is not loaded or tokenization fails, so the caller degrades to
 * plain text instead of breaking the view.
 */
export function tokenizeCode(text: string, lang: ShikiLangId): ThemedTokenWithVariants[][] | undefined {
	if (!highlighter || !loadedLangs.has(lang)) {
		return undefined;
	}
	try {
		return highlighter.codeToTokensWithThemes(text, {
			lang,
			themes: { dark: 'dark-plus', light: 'light-plus' },
		});
	} catch (error) {
		console.error(`Shiki failed to tokenize ${lang}`, error);
		return undefined;
	}
}
