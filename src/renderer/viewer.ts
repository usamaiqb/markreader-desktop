// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  The pluggable viewer contract and format resolver.
 *
 *  Modelled on VS Code's `EditorPane` and `IEditorResolverService`: each format family owns
 *  its own viewer module loaded on demand, so opening a document of one format never loads
 *  the parser or libraries of another. `DocumentView` owns everything shared across formats
 *  (scrolling, outline state, find, theme classes, links) and delegates only rendering here.
 *--------------------------------------------------------------------------------------------*/

import type { HeadingInfo } from './engine';
import type { MarkDocument } from './host';
import { isCodeOrTextPath } from './languages';
import { isMarkdownPath } from './paths';

export interface ViewerRenderContext {
	readonly root: HTMLElement;
	readonly document: MarkDocument;
	readonly rootPath: string | undefined;
}

export interface ViewerRenderResult {
	readonly headings: readonly HeadingInfo[];
}

/**
 * Renders one format family into `DocumentView`'s root.
 *
 * Viewers are instantiated lazily through `ViewerRegistration.load()` and cached per view.
 * They touch no DOM outside `ctx.root`, preserving the shared-renderer contract across hosts.
 */
export interface DocumentViewer {
	readonly id: string;
	/** Load whatever modules `doc` needs before painting, so it renders once without reflow. */
	prepare?(doc: MarkDocument): Promise<void>;
	/** Render `ctx.document` into `ctx.root` and return any outline headings. */
	render(ctx: ViewerRenderContext): ViewerRenderResult;
	/** Rebuild internal state after a config change (such as toggling math). */
	onConfigChanged?(): Promise<void> | void;
	/** Update rendered output that bakes theme colors in (such as Mermaid SVGs). */
	onThemeChanged?(root: HTMLElement, dark: boolean): void;
	/** Cancel in-flight work when this viewer is cleared or replaced by another format. */
	dispose?(root: HTMLElement): void;
}

export interface ViewerRegistration {
	readonly id: string;
	/** Higher priority wins when more than one viewer matches the same path. */
	readonly priority: number;
	/** Whether this viewer claims files at `path`. */
	matches(path: string): boolean;
	/** Dynamically imports and constructs the viewer on first use. */
	load(): Promise<DocumentViewer>;
}

/**
 * Resolves a document to the viewer that should render it.
 *
 * Explicit `doc.format` overrides win first (used by virtual documents and future "view as"
 * toggles), followed by the highest-priority registered matcher, and finally the fallback
 * viewer for files opened explicitly without a matching extension.
 */
export class FormatResolver {
	private readonly byId = new Map<string, ViewerRegistration>();
	private readonly ordered: ViewerRegistration[] = [];
	private fallbackId: string | undefined;

	register(registration: ViewerRegistration): void {
		const existing = this.byId.get(registration.id);
		if (existing) {
			const index = this.ordered.indexOf(existing);
			if (index !== -1) {
				this.ordered.splice(index, 1);
			}
		}
		this.byId.set(registration.id, registration);

		// Keep highest priority first while preserving registration order on ties.
		const insertAt = this.ordered.findIndex(item => item.priority < registration.priority);
		if (insertAt === -1) {
			this.ordered.push(registration);
		} else {
			this.ordered.splice(insertAt, 0, registration);
		}
	}

	setFallback(id: string): void {
		this.fallbackId = id;
	}

	get(id: string): ViewerRegistration | undefined {
		return this.byId.get(id);
	}

	/** Every viewer that claims `path`, highest priority first. */
	matchAll(path: string): readonly ViewerRegistration[] {
		return this.ordered.filter(reg => reg.matches(path));
	}

	/** The viewer that should render `doc`, or undefined if none is registered. */
	resolve(doc: Pick<MarkDocument, 'path' | 'format'>): ViewerRegistration | undefined {
		if (doc.format) {
			return this.byId.get(doc.format);
		}
		const matched = this.ordered.find(reg => reg.matches(doc.path));
		if (matched) {
			return matched;
		}
		return this.fallbackId ? this.byId.get(this.fallbackId) : undefined;
	}

	/**
	 * Whether a local link to `path` should open inside the reader rather than falling back to
	 * the host's file manager. Deliberately ignores the fallback viewer so links to binary
	 * assets still reveal in folder.
	 */
	canOpen(path: string): boolean {
		return this.ordered.some(reg => reg.matches(path));
	}
}

export function createDefaultFormatResolver(): FormatResolver {
	const resolver = new FormatResolver();
	resolver.register({
		id: 'markdown',
		priority: 100,
		matches: isMarkdownPath,
		async load() {
			const { MarkdownViewer } = await import('./viewers/markdown');
			return new MarkdownViewer();
		},
	});
	resolver.register({
		id: 'code',
		priority: 50,
		matches: isCodeOrTextPath,
		async load() {
			const { CodeViewer } = await import('./viewers/code');
			return new CodeViewer();
		},
	});
	resolver.setFallback('code');
	return resolver;
}
