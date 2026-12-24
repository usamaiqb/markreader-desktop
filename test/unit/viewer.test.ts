// @vitest-environment jsdom
// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  Unit tests for FormatResolver (src/renderer/viewer.ts) and pluggable viewer lifecycle in
 *  DocumentView (src/renderer/document.ts).
 *--------------------------------------------------------------------------------------------*/

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentView } from '../../src/renderer/document';
import type { DocumentHost } from '../../src/renderer/host';
import {
	createDefaultFormatResolver,
	FormatResolver,
	type DocumentViewer,
	type ViewerRenderContext,
} from '../../src/renderer/viewer';

function stubViewer(
	id: string,
	renderImpl?: (ctx: ViewerRenderContext) => { headings: readonly never[] },
) {
	const prepare = vi.fn(async () => {});
	const render = vi.fn((ctx: ViewerRenderContext) => {
		if (renderImpl) {
			return renderImpl(ctx);
		}
		ctx.root.innerHTML = `<div class="viewer-${id}">${ctx.document.text}</div>`;
		return { headings: [] };
	});
	const onConfigChanged = vi.fn(async () => {});
	const onThemeChanged = vi.fn();
	const dispose = vi.fn();
	return {
		id,
		prepare,
		render,
		onConfigChanged,
		onThemeChanged,
		dispose,
	};
}

function makeHost(overrides: Partial<DocumentHost> = {}): DocumentHost {
	return {
		capabilities: { revealInFolder: true, windowBackground: false, watchesFiles: false },
		openExternal: vi.fn(async () => {}),
		openPath: vi.fn(async () => {}),
		readFile: vi.fn(async () => undefined),
		showInFolder: vi.fn(async () => {}),
		...overrides,
	};
}

function createView(formats: FormatResolver, host: DocumentHost = makeHost()) {
	document.body.innerHTML = '<div id="viewer"><div id="markdown-body"></div></div>';
	const root = document.getElementById('markdown-body')!;
	const scroller = document.getElementById('viewer')!;
	scroller.scrollTo = vi.fn() as unknown as typeof scroller.scrollTo;
	return { view: new DocumentView({ root, host, scroller, formats }), root, host };
}

async function waitForDocument(view: DocumentView, path: string): Promise<void> {
	return new Promise(resolve => {
		const off = view.on('document', doc => {
			if (doc?.path === path) {
				off();
				resolve();
			}
		});
	});
}

beforeEach(() => {
	window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as unknown as typeof window.matchMedia;
});

describe('FormatResolver', () => {
	it('picks the highest-priority matching viewer and lists all matches in priority order', () => {
		const resolver = new FormatResolver();
		resolver.register({ id: 'low', priority: 10, matches: () => true, load: async () => stubViewer('low') });
		resolver.register({ id: 'high', priority: 100, matches: p => p.endsWith('.md'), load: async () => stubViewer('high') });
		resolver.register({ id: 'mid', priority: 50, matches: p => p.endsWith('.md'), load: async () => stubViewer('mid') });

		expect(resolver.resolve({ path: '/a/readme.md' })?.id).toBe('high');
		expect(resolver.matchAll('/a/readme.md').map(v => v.id)).toEqual(['high', 'mid', 'low']);
		expect(resolver.resolve({ path: '/a/notes.txt' })?.id).toBe('low');
	});

	it('honors an explicit format override ahead of path matchers', () => {
		const resolver = new FormatResolver();
		resolver.register({ id: 'markdown', priority: 100, matches: p => p.endsWith('.md'), load: async () => stubViewer('markdown') });
		resolver.register({ id: 'code', priority: 50, matches: p => p.endsWith('.txt'), load: async () => stubViewer('code') });

		expect(resolver.resolve({ path: 'About MarkReader', format: 'markdown' })?.id).toBe('markdown');
		expect(resolver.resolve({ path: '/a/readme.md', format: 'code' })?.id).toBe('code');
	});

	it('falls back only for resolve(), never for canOpen()', () => {
		const resolver = new FormatResolver();
		resolver.register({ id: 'markdown', priority: 100, matches: p => p.endsWith('.md'), load: async () => stubViewer('markdown') });
		resolver.setFallback('markdown');

		expect(resolver.resolve({ path: '/a/unknown.bin' })?.id).toBe('markdown');
		expect(resolver.canOpen('/a/readme.md')).toBe(true);
		expect(resolver.canOpen('/a/archive.zip')).toBe(false);
	});

	it('default resolver routes markdown, code/text, virtual docs, and binary links', () => {
		const resolver = createDefaultFormatResolver();
		expect(resolver.resolve({ path: '/notes/a.md' })?.id).toBe('markdown');
		expect(resolver.resolve({ path: 'About MarkReader', format: 'markdown' })?.id).toBe('markdown');
		expect(resolver.resolve({ path: '/src/main.rs' })?.id).toBe('code');
		expect(resolver.resolve({ path: '/notes/todo.txt' })?.id).toBe('code');
		expect(resolver.resolve({ path: '/repo/Makefile' })?.id).toBe('code');
		expect(resolver.resolve({ path: '/tmp/no-ext' })?.id).toBe('code');
		expect(resolver.canOpen('/notes/a.markdown')).toBe(true);
		expect(resolver.canOpen('/src/main.rs')).toBe(true);
		expect(resolver.canOpen('/notes/todo.txt')).toBe(true);
		expect(resolver.canOpen('/notes/image.png')).toBe(false);
	});
});

describe('DocumentView viewer isolation and lifecycle', () => {
	it('loads only the viewer needed for the opened format and caches it', async () => {
		const mdViewer = stubViewer('markdown');
		const codeViewer = stubViewer('code');
		const loadMd = vi.fn(async () => mdViewer);
		const loadCode = vi.fn(async () => codeViewer);

		const formats = new FormatResolver();
		formats.register({ id: 'markdown', priority: 100, matches: p => p.endsWith('.md'), load: loadMd });
		formats.register({ id: 'code', priority: 50, matches: p => p.endsWith('.rs'), load: loadCode });

		const { view, root } = createView(formats);

		let done = waitForDocument(view, '/src/main.rs');
		view.setDocument({ path: '/src/main.rs', text: 'fn main() {}' }, { preserveScroll: false });
		await done;

		expect(loadCode).toHaveBeenCalledTimes(1);
		expect(loadMd).not.toHaveBeenCalled();
		expect(root.dataset.viewer).toBe('code');
		expect(root.textContent).toBe('fn main() {}');

		// A second code file reuses the cached viewer without calling load() again.
		done = waitForDocument(view, '/src/lib.rs');
		view.setDocument({ path: '/src/lib.rs', text: 'pub fn x() {}' }, { preserveScroll: false });
		await done;

		expect(loadCode).toHaveBeenCalledTimes(1);
		expect(loadMd).not.toHaveBeenCalled();
		expect(codeViewer.dispose).not.toHaveBeenCalled();
	});

	it('disposes the previous viewer when switching formats or clearing', async () => {
		const mdViewer = stubViewer('markdown');
		const codeViewer = stubViewer('code');
		const formats = new FormatResolver();
		formats.register({ id: 'markdown', priority: 100, matches: p => p.endsWith('.md'), load: async () => mdViewer });
		formats.register({ id: 'code', priority: 50, matches: p => p.endsWith('.rs'), load: async () => codeViewer });

		const { view, root } = createView(formats);

		let done = waitForDocument(view, '/docs/a.md');
		view.setDocument({ path: '/docs/a.md', text: '# Hi' }, { preserveScroll: false });
		await done;
		expect(root.dataset.viewer).toBe('markdown');

		done = waitForDocument(view, '/src/main.rs');
		view.setDocument({ path: '/src/main.rs', text: 'fn main() {}' }, { preserveScroll: false });
		await done;

		expect(mdViewer.dispose).toHaveBeenCalledTimes(1);
		expect(root.dataset.viewer).toBe('code');

		view.clearDocument();
		expect(codeViewer.dispose).toHaveBeenCalledTimes(1);
		expect(root.dataset.viewer).toBeUndefined();
		expect(root.innerHTML).toBe('');
	});

	it('drops a slow viewer load if a newer document overtakes it', async () => {
		let resolveSlow!: (viewer: DocumentViewer) => void;
		const slowViewer = stubViewer('slow');
		const fastViewer = stubViewer('fast');

		const formats = new FormatResolver();
		formats.register({
			id: 'slow',
			priority: 100,
			matches: p => p.endsWith('.slow'),
			load: () => new Promise(resolve => { resolveSlow = resolve; }),
		});
		formats.register({
			id: 'fast',
			priority: 100,
			matches: p => p.endsWith('.fast'),
			load: async () => fastViewer,
		});

		const { view, root } = createView(formats);
		view.setDocument({ path: '/a.slow', text: 'old' }, { preserveScroll: false });

		const done = waitForDocument(view, '/b.fast');
		view.setDocument({ path: '/b.fast', text: 'new' }, { preserveScroll: false });
		await done;

		resolveSlow(slowViewer);
		await Promise.resolve();
		await Promise.resolve();

		expect(slowViewer.render).not.toHaveBeenCalled();
		expect(root.dataset.viewer).toBe('fast');
		expect(root.textContent).toBe('new');
	});

	it('forwards theme and config changes to the active viewer', async () => {
		const viewer = stubViewer('code');
		const formats = new FormatResolver();
		formats.register({ id: 'code', priority: 50, matches: () => true, load: async () => viewer });

		const { view, root } = createView(formats);
		const done = waitForDocument(view, '/src/a.rs');
		view.setDocument({ path: '/src/a.rs', text: 'let x = 1;' }, { preserveScroll: false });
		await done;

		view.applyTheme();
		expect(viewer.onThemeChanged).toHaveBeenCalledWith(root, expect.any(Boolean));

		viewer.render.mockClear();
		view.rebuildEngine();
		await Promise.resolve();
		await Promise.resolve();
		expect(viewer.onConfigChanged).toHaveBeenCalledTimes(1);
		expect(viewer.render).toHaveBeenCalledTimes(1);
	});

	it('routes local link clicks through formats.canOpen()', async () => {
		const viewer = stubViewer('markdown', ctx => {
			ctx.root.innerHTML =
				'<a id="rs-link" href="main.rs" data-resolved-path="/repo/main.rs">code</a>'
				+ '<a id="zip-link" href="a.zip" data-resolved-path="/repo/a.zip">zip</a>';
			return { headings: [] };
		});

		const formats = new FormatResolver();
		formats.register({ id: 'markdown', priority: 100, matches: p => p.endsWith('.md'), load: async () => viewer });
		formats.register({ id: 'code', priority: 50, matches: p => p.endsWith('.rs'), load: async () => stubViewer('code') });

		const host = makeHost();
		const { view, root } = createView(formats, host);

		const done = waitForDocument(view, '/repo/README.md');
		view.setDocument({ path: '/repo/README.md', text: '' }, { preserveScroll: false });
		await done;

		root.querySelector<HTMLAnchorElement>('#rs-link')!.click();
		expect(host.openPath).toHaveBeenCalledWith('/repo/main.rs', { background: false });

		root.querySelector<HTMLAnchorElement>('#zip-link')!.click();
		expect(host.showInFolder).toHaveBeenCalledWith('/repo/a.zip');
	});
});
