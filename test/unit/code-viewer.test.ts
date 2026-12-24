// @vitest-environment jsdom
// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  Unit tests for CodeViewer (src/renderer/viewers/code.ts) and its integration with
 *  DocumentView.
 *--------------------------------------------------------------------------------------------*/

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentView, type FindState } from '../../src/renderer/document';
import type { DocumentHost } from '../../src/renderer/host';
import { CodeViewer, HIGHLIGHT_MAX_BYTES, HIGHLIGHT_MAX_LINES } from '../../src/renderer/viewers/code';

const host: DocumentHost = {
	openExternal: async () => {},
	openPath: async () => {},
	readFile: async () => undefined,
};

function makeRoot(): HTMLElement {
	document.body.innerHTML = '<div id="viewer"><div id="markdown-body"></div></div>';
	return document.getElementById('markdown-body')!;
}

beforeEach(() => {
	window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as unknown as typeof window.matchMedia;
});

describe('CodeViewer', () => {
	it('renders plain text with line numbers and never loads Shiki tokens', async () => {
		const viewer = new CodeViewer();
		const root = makeRoot();
		const doc = { path: '/notes/todo.txt', text: 'first line\r\nsecond line\r\n' };

		await viewer.prepare(doc);
		const result = viewer.render({ root, document: doc, rootPath: undefined });

		expect(result.headings).toEqual([]);
		expect(root.querySelector('.mr-code-lang')?.textContent).toBe('Plain Text');
		expect(root.querySelector('.mr-code-meta')?.textContent).toBe('2 lines');
		expect(root.querySelectorAll('.mr-code-tok').length).toBe(0);
		const lines = [...root.querySelectorAll('.mr-code-line')];
		expect(lines.length).toBe(2);
		expect(lines[0].querySelector('.mr-code-ln')?.getAttribute('data-line')).toBe('1');
		expect(lines[0].querySelector('.mr-code-src')?.textContent).toBe('first line');
		expect(lines[1].querySelector('.mr-code-ln')?.getAttribute('data-line')).toBe('2');
		expect(lines[1].querySelector('.mr-code-src')?.textContent).toBe('second line');
	});

	it('highlights source code with dual-theme VS Code token variables', async () => {
		const viewer = new CodeViewer();
		const root = makeRoot();
		const doc = { path: '/src/main.rs', text: 'fn main() {\n    println!("hi");\n}\n' };

		await viewer.prepare(doc);
		viewer.render({ root, document: doc, rootPath: undefined });

		expect(root.querySelector('.mr-code-lang')?.textContent).toBe('Rust');
		expect(root.querySelectorAll('.mr-code-line').length).toBe(3);

		const tokens = [...root.querySelectorAll<HTMLElement>('.mr-code-tok')];
		expect(tokens.length).toBeGreaterThan(3);

		const fnToken = tokens.find(t => t.textContent === 'fn');
		expect(fnToken).toBeDefined();
		expect(fnToken!.style.getPropertyValue('--shiki-dark')).toMatch(/^#[0-9a-f]{6}$/i);
		expect(fnToken!.style.getPropertyValue('--shiki-light')).toMatch(/^#[0-9a-f]{6}$/i);
	});

	it('treats HTML and script content strictly as escaped text nodes', async () => {
		const viewer = new CodeViewer();
		const root = makeRoot();
		const doc = {
			path: '/web/xss.html',
			text: '<script>window.__pwned = true</script>\n<img src=x onerror="alert(1)">\n',
		};

		await viewer.prepare(doc);
		viewer.render({ root, document: doc, rootPath: undefined });

		expect(root.querySelector('script')).toBeNull();
		expect(root.querySelector('img')).toBeNull();
		expect(root.querySelector('.mr-code-lines')?.textContent).toContain('<script>window.__pwned = true</script>');
	});

	it('skips Shiki highlighting when a file exceeds the size or line limit', async () => {
		const viewer = new CodeViewer();
		const root = makeRoot();
		const oversized = { path: '/src/big.js', text: 'x'.repeat(HIGHLIGHT_MAX_BYTES + 1) };

		await viewer.prepare(oversized);
		viewer.render({ root, document: oversized, rootPath: undefined });

		expect(root.querySelectorAll('.mr-code-tok').length).toBe(0);
		expect(root.querySelector('.mr-code-meta')?.textContent).toContain('highlighting skipped');

		const manyLines = { path: '/src/many.js', text: 'a\n'.repeat(HIGHLIGHT_MAX_LINES + 1) };
		await viewer.prepare(manyLines);
		viewer.render({ root, document: manyLines, rootPath: undefined });
		expect(root.querySelectorAll('.mr-code-tok').length).toBe(0);
	});

	it('integrates with DocumentView find while ignoring the header and gutter', async () => {
		const root = makeRoot();
		const scroller = document.getElementById('viewer')!;
		scroller.scrollTo = vi.fn() as unknown as typeof scroller.scrollTo;
		const rangeProto = Range.prototype as Partial<Range>;
		rangeProto.getBoundingClientRect = () => ({ top: 0, height: 20 } as DOMRect);
		try {
			const view = new DocumentView({ root, host, scroller });

			const rendered = new Promise<void>(resolve => {
				const off = view.on('document', doc => {
					if (doc?.path === '/src/hello.rs') {
						off();
						resolve();
					}
				});
			});
			view.setDocument({ path: '/src/hello.rs', text: 'fn greet() {}\n// line 2\n' }, { preserveScroll: false });
			await rendered;

			const states: FindState[] = [];
			view.on('find', s => states.push(s));

			// Matches code content, not "Rust" / "2 lines" / "Copy" in the header or "1" in the gutter.
			view.runFind('greet');
			expect(states.at(-1)?.total).toBe(1);

			view.runFind('Rust');
			expect(states.at(-1)?.total).toBe(0);

			view.runFind('1');
			expect(states.at(-1)?.total).toBe(0);
		} finally {
			delete rangeProto.getBoundingClientRect;
		}
	});
});
