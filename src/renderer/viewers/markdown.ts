/*---------------------------------------------------------------------------------------------
 *  SPDX-License-Identifier: GPL-3.0-only
 *  SPDX-FileCopyrightText: 2026 DigiGate
 *  SPDX-FileCopyrightText: Microsoft Corporation — MIT, see licenses/vscode.txt
 *
 *  Contains code derived from Visual Studio Code. See licenses/NOTICE.md for what this file
 *  derives from and how much it changed.
 *--------------------------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------------------------
 *  The Markdown viewer — loaded on demand by `FormatResolver`.
 *
 *  Owns the Markdown-specific rendering pipeline: `MarkdownItEngine`, on-demand KaTeX and
 *  highlight.js loading, HTML sanitization, code-block copy buttons, table wrappers, and
 *  Mermaid diagram hydration. Kept in its own module so opening another format never pulls
 *  markdown-it, yaml, or mermaid into memory.
 *--------------------------------------------------------------------------------------------*/

import { getConfig } from '../config';
import { MarkdownItEngine } from '../engine';
import type { MarkDocument } from '../host';
import { ensureMath, prepareForDocument } from '../lazy';
import type { MermaidExtensionConfig } from '../mermaid/config';
import { placeSubgraphTitlesIn, subgraphTitleMargin } from '../mermaid/subgraphTitles';
import { VsCodeMermaidThemeTracker, vsCodeMermaidTheme } from '../mermaid/vsCodeTheme';
import { getPlugins } from '../plugins';
import { setDocumentHtml } from '../sanitizer';
import type { DocumentViewer, ViewerRenderContext, ViewerRenderResult } from '../viewer';

/**
 * VS Code's diagram theme for both light and dark, its default. `resolveMermaidTheme` reads
 * only these two fields; the rest of the type configures diagram controls this app lacks.
 */
const MERMAID_THEME_CONFIG = {
	darkModeTheme: vsCodeMermaidTheme,
	lightModeTheme: vsCodeMermaidTheme,
} as MermaidExtensionConfig;

export class MarkdownViewer implements DocumentViewer {
	readonly id = 'markdown';

	private engine = new MarkdownItEngine(getPlugins());
	private mermaidPromise: Promise<MermaidApi> | undefined;
	private mermaidRenderSeq = 0;
	private readonly mermaidTheme = new VsCodeMermaidThemeTracker();

	async prepare(doc: MarkDocument): Promise<void> {
		const prepared = await prepareForDocument(doc.text);
		if (prepared.pluginsChanged) {
			this.engine = new MarkdownItEngine(getPlugins());
		}
	}

	render(ctx: ViewerRenderContext): ViewerRenderResult {
		const output = this.engine.render(ctx.document.text, {
			documentPath: ctx.document.path,
			rootPath: ctx.rootPath,
		});

		setDocumentHtml(ctx.root, output.html, output.resolveResource);

		this.addCodeBlockCopyButtons(ctx.root);
		this.wrapWideTables(ctx.root);
		void this.renderMermaidBlocks(ctx.root);

		return { headings: output.headings };
	}

	async onConfigChanged(): Promise<void> {
		if (getConfig().math) {
			await ensureMath();
		}
		this.engine = new MarkdownItEngine(getPlugins());
	}

	onThemeChanged(root: HTMLElement): void {
		// Mermaid bakes theme colors into the SVG, so diagrams must be redrawn.
		if (root.querySelector('.mermaid-block')) {
			void this.renderMermaidBlocks(root);
		}
	}

	dispose(): void {
		// Abort any in-flight Mermaid hydration so it cannot write into another viewer's DOM.
		++this.mermaidRenderSeq;
	}

	/**
	 * Upstream's `addCodeBlockCopyButtons`, scoped to the root. `pre > code` also leaves out the
	 * mermaid fallback, which is a bare `<pre>`.
	 */
	private addCodeBlockCopyButtons(root: HTMLElement): void {
		for (const code of root.querySelectorAll('pre > code')) {
			const pre = code.parentElement!;

			// Inject copy button if not already present
			if (!pre.querySelector('.code-block-copy-button')) {
				const button = document.createElement('button');
				button.className = 'code-block-copy-button';
				button.setAttribute('aria-label', 'Copy code block');
				button.appendChild(createCopyIcon());
				button.addEventListener('click', async (e) => {
					e.preventDefault();
					e.stopPropagation();
					const text = code.textContent ?? '';
					try {
						await navigator.clipboard.writeText(text);
						button.replaceChildren(createCheckIcon());
						button.classList.add('copied');
						setTimeout(() => {
							button.replaceChildren(createCopyIcon());
							button.classList.remove('copied');
						}, 2000);
					} catch {
						const selection = window.getSelection();
						if (selection) {
							selection.removeAllRanges();
							const range = document.createRange();
							range.selectNodeContents(code);
							selection.addRange(range);
							document.execCommand('copy');
							selection.removeAllRanges();
						}
					}
				});
				pre.appendChild(button);
			}
		}
	}

	/** Wrap tables so an over-wide table scrolls itself instead of the page. */
	private wrapWideTables(root: HTMLElement): void {
		for (const table of root.querySelectorAll('table')) {
			if (table.parentElement?.classList.contains('table-wrapper') || table.classList.contains('frontmatter')) {
				continue;
			}
			const wrapper = document.createElement('div');
			wrapper.className = 'table-wrapper';
			table.parentNode?.insertBefore(wrapper, table);
			wrapper.appendChild(table);
		}
	}

	/** Mermaid is ~2.5MB, so it's only pulled in once a document actually contains a diagram. */
	private async loadMermaid(): Promise<MermaidApi> {
		this.mermaidPromise ??= import('mermaid').then(mod => mod.default as unknown as MermaidApi);
		return this.mermaidPromise;
	}

	private async renderMermaidBlocks(root: HTMLElement): Promise<void> {
		const blocks = Array.from(root.querySelectorAll<HTMLElement>('.mermaid-block'));
		if (!blocks.length || !getConfig().mermaid) {
			return;
		}

		let mermaid: MermaidApi;
		try {
			mermaid = await this.loadMermaid();
		} catch (e) {
			console.error('Failed to load mermaid', e);
			return;
		}

		// As upstream's preview does: re-resolve the colors before every render, since this
		// runs again on each theme switch.
		this.mermaidTheme.refresh();
		mermaid.initialize({
			startOnLoad: false,
			// Upstream's `buildMermaidConfig`: room above subgraph nodes for the title band that
			// `placeSubgraphTitlesIn` below moves titles within, and keep labels in theme colors
			// under Windows high-contrast forced colors.
			flowchart: { subGraphTitleMargin: { ...subgraphTitleMargin } },
			themeCSS: '* { forced-color-adjust: none; }',
			...this.mermaidTheme.resolveMermaidTheme(MERMAID_THEME_CONFIG),
			securityLevel: 'strict',
			// Without this, a diagram that fails to parse leaves mermaid's "Syntax error in text"
			// graphic behind in a `div#d<id>` on the body: it throws before removing its own
			// scratch element. Suppressed, it removes it and just throws, and the catch below
			// shows the source and the reason instead.
			suppressErrorRendering: true,
		});

		// Guards against a second render (theme switch, live reload) interleaving with this one.
		const seq = ++this.mermaidRenderSeq;

		for (const [index, block] of blocks.entries()) {
			// The fallback `<pre>` is the diagram's source of truth; see `#addMermaidRenderer`.
			// It survives hydration below, so a re-render (theme switch) still finds it.
			const source = block.querySelector('.mermaid-fallback')?.textContent;
			if (!source) {
				continue;
			}
			try {
				const { svg } = await mermaid.render(`mr-mermaid-${seq}-${index}`, source);
				if (seq !== this.mermaidRenderSeq || !block.isConnected) {
					return;
				}
				const fallback = block.querySelector('.mermaid-fallback');
				// Not routed through `setDocumentHtml`: mermaid's `securityLevel: 'strict'`
				// above already runs its own DOMPurify pass over this SVG, and our document
				// profile drops `foreignObject` — which is how mermaid draws HTML labels.
				block.innerHTML = svg;
				// As upstream's preview does, on the diagram just written: moves subgraph titles
				// clear of the edges that enter them.
				placeSubgraphTitlesIn(block);
				if (fallback) {
					block.appendChild(fallback);
				}
				block.classList.add('rendered');
				block.classList.remove('failed');
			} catch (e) {
				if (seq !== this.mermaidRenderSeq) {
					return;
				}
				// Leave the source visible and say why it didn't draw.
				block.classList.add('failed');
				block.classList.remove('rendered');
				if (!block.querySelector('.mermaid-error')) {
					const message = document.createElement('div');
					message.className = 'mermaid-error';
					message.textContent = `Mermaid diagram failed to render: ${(e as Error).message ?? e}`;
					block.insertBefore(message, block.firstChild);
				}
			}
		}
	}
}

type MermaidApi = {
	initialize(config: Record<string, unknown>): void;
	render(id: string, text: string): Promise<{ svg: string }>;
};

function createCopyIcon(): SVGElement {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('aria-hidden', 'true');
	svg.setAttribute('focusable', 'false');
	svg.setAttribute('width', '16');
	svg.setAttribute('height', '16');
	svg.setAttribute('viewBox', '0 0 16 16');
	svg.setAttribute('fill', 'none');
	const path1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path1.setAttribute('d', 'M4 4H2V14H11V12H4V4Z');
	path1.setAttribute('fill', 'currentColor');
	const path2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path2.setAttribute('fill-rule', 'evenodd');
	path2.setAttribute('clip-rule', 'evenodd');
	path2.setAttribute('d', 'M5 2H14V11H5V2ZM6 3H13V10H6V3Z');
	path2.setAttribute('fill', 'currentColor');
	svg.appendChild(path1);
	svg.appendChild(path2);
	return svg;
}

function createCheckIcon(): SVGElement {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	svg.setAttribute('aria-hidden', 'true');
	svg.setAttribute('focusable', 'false');
	svg.setAttribute('width', '16');
	svg.setAttribute('height', '16');
	svg.setAttribute('viewBox', '0 0 16 16');
	svg.setAttribute('fill', 'none');
	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path.setAttribute('d', 'M6.27 10.87L3.63 8.23L2.56 9.3L6.27 13.01L14.07 5.21L13 4.14L6.27 10.87Z');
	path.setAttribute('fill', 'currentColor');
	svg.appendChild(path);
	return svg;
}
