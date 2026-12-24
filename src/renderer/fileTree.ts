// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  Hierarchical folder tree model for the desktop sidebar.
 *
 *  Converts the backend's flat `TreeEntry[]` list into a sorted folder/file hierarchy
 *  (folders first, then files, alphabetical at each level) and flattens only expanded folders
 *  so large repositories render only visible rows.
 *--------------------------------------------------------------------------------------------*/

import type { TreeEntry } from './host';

export interface FolderNode {
	readonly kind: 'folder';
	readonly name: string;
	/** Forward-slash path relative to the opened root, e.g. `src/renderer`. */
	readonly path: string;
	readonly children: readonly TreeNode[];
}

export interface FileNode {
	readonly kind: 'file';
	readonly name: string;
	readonly entry: TreeEntry;
}

export type TreeNode = FolderNode | FileNode;

export interface VisibleTreeRow {
	readonly node: TreeNode;
	readonly depth: number;
	readonly expanded: boolean;
}

interface MutableFolder {
	readonly name: string;
	readonly path: string;
	readonly folders: Map<string, MutableFolder>;
	readonly files: FileNode[];
}

function compareNames(a: string, b: string): number {
	const al = a.toLowerCase();
	const bl = b.toLowerCase();
	if (al < bl) {
		return -1;
	}
	if (al > bl) {
		return 1;
	}
	return a < b ? -1 : a > b ? 1 : 0;
}

function freezeFolder(folder: MutableFolder): readonly TreeNode[] {
	const childFolders: FolderNode[] = [...folder.folders.values()]
		.sort((a, b) => compareNames(a.name, b.name))
		.map(sub => ({
			kind: 'folder',
			name: sub.name,
			path: sub.path,
			children: freezeFolder(sub),
		}));

	const childFiles = [...folder.files].sort((a, b) => compareNames(a.name, b.name));
	return [...childFolders, ...childFiles];
}

/** Builds a VS Code Explorer-style tree (folders first, then files, sorted at each level). */
export function buildFileTree(entries: readonly TreeEntry[]): readonly TreeNode[] {
	const root: MutableFolder = { name: '', path: '', folders: new Map(), files: [] };

	for (const entry of entries) {
		const segments = entry.relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
		if (!segments.length) {
			continue;
		}

		let current = root;
		for (let i = 0; i < segments.length - 1; i++) {
			const segment = segments[i];
			let next = current.folders.get(segment);
			if (!next) {
				next = {
					name: segment,
					path: current.path ? `${current.path}/${segment}` : segment,
					folders: new Map(),
					files: [],
				};
				current.folders.set(segment, next);
			}
			current = next;
		}

		current.files.push({
			kind: 'file',
			name: segments[segments.length - 1],
			entry,
		});
	}

	return freezeFolder(root);
}

/**
 * Every parent folder path for `relativePath`, shallowest first.
 * For `src/renderer/shell.ts`, returns `['src', 'src/renderer']`.
 */
export function ancestorFolders(relativePath: string): string[] {
	const segments = relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
	const ancestors: string[] = [];
	let acc = '';
	for (let i = 0; i < segments.length - 1; i++) {
		acc = acc ? `${acc}/${segments[i]}` : segments[i];
		ancestors.push(acc);
	}
	return ancestors;
}

/** Flattens only the currently visible rows so collapsed subtrees stay out of the DOM. */
export function flattenVisibleTree(
	nodes: readonly TreeNode[],
	expanded: ReadonlySet<string>,
	depth = 0,
): VisibleTreeRow[] {
	const rows: VisibleTreeRow[] = [];
	for (const node of nodes) {
		if (node.kind === 'folder') {
			const isExpanded = expanded.has(node.path);
			rows.push({ node, depth, expanded: isExpanded });
			if (isExpanded) {
				rows.push(...flattenVisibleTree(node.children, expanded, depth + 1));
			}
		} else {
			rows.push({ node, depth, expanded: false });
		}
	}
	return rows;
}
