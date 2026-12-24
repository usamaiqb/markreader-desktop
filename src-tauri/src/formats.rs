// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 DigiGate

/*---------------------------------------------------------------------------------------------
 *  Supported file formats for the desktop shell — shared by the folder scanner (`tree.rs`)
 *  and the open-file dialog (`commands.rs`). Mirrors `src/renderer/paths.ts` and
 *  `src/renderer/languages.ts`.
 *--------------------------------------------------------------------------------------------*/

use std::path::Path;

pub const MARKDOWN_EXTENSIONS: &[&str] = &[
	"md", "markdown", "mdown", "mkdn", "mkd", "mdwn", "mdtxt", "mdtext", "workbook",
];

pub const CODE_AND_TEXT_EXTENSIONS: &[&str] = &[
	// Plain text & data
	"txt", "text", "log", "out", "csv", "tsv", "srt", "vtt", "lock",
	// Web & JS/TS
	"js", "mjs", "cjs", "jsx", "ts", "mts", "cts", "tsx", "html", "htm", "xhtml", "css", "scss",
	"sass", "less", "vue", "svelte", "astro", "gql", "graphql",
	// Systems & native
	"c", "h", "cc", "cpp", "cxx", "hh", "hpp", "hxx", "rs", "go", "zig", "swift", "m", "mm",
	"wat", "wast",
	// JVM, .NET & functional
	"java", "kt", "kts", "scala", "sc", "groovy", "gradle", "cs", "fs", "fsx", "clj", "cljs",
	"cljc", "edn", "ex", "exs", "hs", "dart",
	// Scripting & scientific
	"py", "pyw", "pyi", "rb", "php", "phtml", "pl", "pm", "lua", "r", "jl",
	// Shell, build & infra
	"sh", "bash", "zsh", "ksh", "ps1", "psm1", "psd1", "bat", "cmd", "dockerfile", "mk", "cmake",
	"nix", "tf", "tfvars", "hcl",
	// Config, schema & markup
	"json", "jsonc", "geojson", "yaml", "yml", "toml", "xml", "xsl", "xsd", "plist", "csproj",
	"svg", "ini", "cfg", "conf", "properties", "env", "sql", "prisma", "proto", "diff", "patch",
	"tex", "latex", "sty", "cls",
];

/// Exact lowercased filenames supported without a matching extension.
const SUPPORTED_FILENAMES: &[&str] = &[
	"makefile", "gnumakefile", "dockerfile", "containerfile", "cmakelists.txt", "cargo.lock",
	"gemfile", "rakefile", "vagrantfile", "podfile", "jenkinsfile", "nginx.conf", ".env",
	".bashrc", ".bash_profile", ".zshrc", ".zprofile", ".profile", ".editorconfig", ".gitconfig",
	".npmrc", ".prettierrc", ".eslintrc", ".babelrc", "tsconfig.json", "jsconfig.json",
	".gitignore", ".gitattributes", ".gitmodules", ".dockerignore", ".npmignore", ".eslintignore",
	".prettierignore", "license", "licence", "copying", "notice", "authors", "readme",
	"changelog", "contributing", "todo", "procfile", "go.mod", "go.sum", "requirements.txt",
];

pub fn all_supported_extensions() -> Vec<&'static str> {
	MARKDOWN_EXTENSIONS
		.iter()
		.chain(CODE_AND_TEXT_EXTENSIONS.iter())
		.copied()
		.collect()
}

pub fn is_markdown(path: &Path) -> bool {
	path.extension()
		.and_then(|e| e.to_str())
		.map(|e| MARKDOWN_EXTENSIONS.contains(&e.to_lowercase().as_str()))
		.unwrap_or(false)
}

pub fn is_supported_file(path: &Path) -> bool {
	if is_markdown(path) {
		return true;
	}
	if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
		let lower = name.to_lowercase();
		if SUPPORTED_FILENAMES.contains(&lower.as_str())
			|| lower.starts_with(".env.")
			|| lower.starts_with("dockerfile.")
		{
			return true;
		}
	}
	path.extension()
		.and_then(|e| e.to_str())
		.map(|e| CODE_AND_TEXT_EXTENSIONS.contains(&e.to_lowercase().as_str()))
		.unwrap_or(false)
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn accepts_markdown_code_text_and_known_filenames() {
		for path in [
			"README.md",
			"notes.MARKDOWN",
			"todo.txt",
			"server.log",
			"src/main.rs",
			"src/App.TSX",
			"Makefile",
			"Dockerfile",
			"Dockerfile.prod",
			".env",
			".env.local",
			"LICENSE",
			".gitignore",
			"package.json",
		] {
			assert!(is_supported_file(Path::new(path)), "{path} should be supported");
		}
	}

	#[test]
	fn rejects_binary_and_unknown_files() {
		for path in ["photo.png", "archive.zip", "app.exe", "book.pdf", "doc.docx", "file.bin", "a.md5"] {
			assert!(!is_supported_file(Path::new(path)), "{path} should not be supported");
		}
	}
}
