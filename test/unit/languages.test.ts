// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  Unit tests for language and file-type detection (src/renderer/languages.ts).
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from 'vitest';
import { detectLanguage, isCodeOrTextPath } from '../../src/renderer/languages';

describe('detectLanguage', () => {
	it('matches exact filenames before extensions', () => {
		expect(detectLanguage('/repo/Makefile')).toEqual({ id: 'make', label: 'Makefile' });
		expect(detectLanguage('/repo/Dockerfile')).toEqual({ id: 'docker', label: 'Dockerfile' });
		expect(detectLanguage('/repo/Dockerfile.prod')).toEqual({ id: 'docker', label: 'Dockerfile' });
		expect(detectLanguage('/repo/CMakeLists.txt')).toEqual({ id: 'cmake', label: 'CMake' });
		expect(detectLanguage('/repo/Cargo.lock')).toEqual({ id: 'toml', label: 'TOML' });
		expect(detectLanguage('/repo/tsconfig.json')).toEqual({ id: 'jsonc', label: 'JSON with Comments' });
		expect(detectLanguage('/repo/.env')).toEqual({ id: 'dotenv', label: 'Dotenv' });
		expect(detectLanguage('/repo/.env.staging')).toEqual({ id: 'dotenv', label: 'Dotenv' });
		expect(detectLanguage('/repo/LICENSE')).toEqual({ id: 'plaintext', label: 'Plain Text' });
	});

	it('matches common source and text extensions case-insensitively', () => {
		expect(detectLanguage('C:\\src\\main.RS').id).toBe('rust');
		expect(detectLanguage('/src/app.tsx').id).toBe('tsx');
		expect(detectLanguage('/src/index.mts').id).toBe('typescript');
		expect(detectLanguage('/src/script.py').id).toBe('python');
		expect(detectLanguage('/src/data.yaml').id).toBe('yaml');
		expect(detectLanguage('/notes/todo.txt').id).toBe('plaintext');
		expect(detectLanguage('/var/log/app.log').id).toBe('plaintext');
		// Markdown files opened explicitly in CodeViewer still get markdown highlighting.
		expect(detectLanguage('/docs/README.md').id).toBe('markdown');
	});

	it('falls back to first-line shebangs for extensionless scripts', () => {
		expect(detectLanguage('/usr/local/bin/deploy', '#!/usr/bin/env bash').id).toBe('shellscript');
		expect(detectLanguage('/usr/local/bin/tool', '#!/usr/bin/env python3.12').id).toBe('python');
		expect(detectLanguage('/usr/local/bin/cli', '#!/usr/bin/env -S deno run').id).toBe('typescript');
		expect(detectLanguage('/usr/local/bin/run', '#!/bin/sh').id).toBe('shellscript');
	});

	it('falls back to plaintext for unknown extensions with no shebang', () => {
		expect(detectLanguage('/tmp/notes.unknown', 'just some text')).toEqual({
			id: 'plaintext',
			label: 'Plain Text',
		});
	});
});

describe('isCodeOrTextPath', () => {
	it('claims known source code, config, and plain-text paths', () => {
		for (const file of [
			'/src/main.rs',
			'/src/app.ts',
			'/notes/todo.txt',
			'/logs/server.log',
			'/repo/Makefile',
			'/repo/Dockerfile',
			'/repo/.env.local',
			'/repo/LICENSE',
			'/repo/package.json',
		]) {
			expect(isCodeOrTextPath(file), file).toBe(true);
		}
	});

	it('leaves markdown and binary paths unclaimed', () => {
		for (const file of [
			'/docs/README.md',
			'/docs/notes.markdown',
			'/img/photo.png',
			'/docs/book.pdf',
			'/docs/report.docx',
			'/dist/archive.zip',
			'/bin/app.exe',
		]) {
			expect(isCodeOrTextPath(file), file).toBe(false);
		}
	});
});
