// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  Unit tests for the sidebar folder tree model (src/renderer/fileTree.ts).
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import { ancestorFolders, buildFileTree, flattenVisibleTree } from '../../src/renderer/fileTree';
import type { TreeEntry } from '../../src/renderer/host';

function entry(relativePath: string): TreeEntry {
	const name = relativePath.split('/').pop()!;
	return { path: `/repo/${relativePath}`, relativePath, name };
}

describe('buildFileTree', () => {
	it('places folders before files and sorts each group alphabetically', () => {
		const tree = buildFileTree([
			entry('README.md'),
			entry('src/z.ts'),
			entry('src/a.ts'),
			entry('docs/guide.md'),
			entry('package.json'),
			entry('src/sub/deep.ts'),
		]);

		expect(tree.map(n => `${n.kind}:${n.name}`)).toEqual([
			'folder:docs',
			'folder:src',
			'file:package.json',
			'file:README.md',
		]);

		const src = tree[1];
		expect(src.kind).toBe('folder');
		if (src.kind === 'folder') {
			expect(src.children.map(n => `${n.kind}:${n.name}`)).toEqual([
				'folder:sub',
				'file:a.ts',
				'file:z.ts',
			]);
		}
	});
});

describe('ancestorFolders', () => {
	it('returns every parent folder from shallowest to deepest', () => {
		expect(ancestorFolders('README.md')).toEqual([]);
		expect(ancestorFolders('docs/guide.md')).toEqual(['docs']);
		expect(ancestorFolders('src/renderer/viewers/code.ts')).toEqual([
			'src',
			'src/renderer',
			'src/renderer/viewers',
		]);
	});
});

describe('flattenVisibleTree', () => {
	it('omits children of collapsed folders and includes expanded subtrees with depth', () => {
		const tree = buildFileTree([
			entry('README.md'),
			entry('src/main.rs'),
			entry('src/nested/deep.rs'),
			entry('docs/guide.md'),
		]);

		// All collapsed: only top-level folders and root files appear.
		expect(flattenVisibleTree(tree, new Set()).map(r => `${r.depth}:${r.node.name}`)).toEqual([
			'0:docs',
			'0:src',
			'0:README.md',
		]);

		// Expanding `src` reveals direct children only (`nested` remains collapsed).
		expect(flattenVisibleTree(tree, new Set(['src'])).map(r => `${r.depth}:${r.node.name}`)).toEqual([
			'0:docs',
			'0:src',
			'1:nested',
			'1:main.rs',
			'0:README.md',
		]);

		// Expanding `src` and `src/nested` reveals the deep file at depth 2.
		expect(
			flattenVisibleTree(tree, new Set(['src', 'src/nested'])).map(r => `${r.depth}:${r.node.name}`),
		).toEqual([
			'0:docs',
			'0:src',
			'1:nested',
			'2:deep.rs',
			'1:main.rs',
			'0:README.md',
		]);
	});
});
