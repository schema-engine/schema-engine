import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const packagesDirectory = path.resolve(import.meta.dirname, '../packages');

/**
 * A top-level call that may stay unannotated in a built entry file, with the reason.
 *
 * @remarks
 * Empty today: every top-level call of an entry is marked pure. Add one only for a call whose side effect is the
 * point, such as a registration that must run when the entry loads, and name that reason here.
 */
export interface AllowedCall {
	/** The entry file, relative to `packages`, such as `forms/dist/index.js`. */
	readonly file: string;
	/** The start of the call as `unannotatedCalls` prints it. */
	readonly call: string;
	readonly reason: string;
}

export const ALLOWED_CALLS: readonly AllowedCall[] = [];

/**
 * The calls and `new` expressions of a module that run when it loads and carry no `@__PURE__` or `#__PURE__` mark.
 *
 * @remarks
 * A bundler cannot tell that a call runs no code of its own, so it keeps an unmarked top-level call, and with it
 * everything the call reads, even when the bound value is never used. A built entry re-exports its members by name, so
 * the entry module counts as used and an unmarked call keeps all that it reaches in every app that imports any member.
 * Calls inside a function or a class body run later and are not listed.
 */
export function unannotatedCalls(file: string, text: string): string[] {
	const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true);
	const found: string[] = [];
	const visit = (node: ts.Node): void => {
		if (ts.isFunctionLike(node) || ts.isClassLike(node)) return;
		if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
			const marked = /[@#]__PURE__/.test(text.slice(node.pos, node.getStart()));
			if (!marked) found.push(text.slice(node.getStart(), node.getStart() + 60).split('\n')[0] ?? '');
		}
		ts.forEachChild(node, visit);
	};
	for (const statement of source.statements) {
		if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) visit(statement);
	}
	return found;
}

/** The built entry files of every package: each `exports` target under `dist` that is a script. */
export function builtEntryFiles(): string[] {
	return readdirSync(packagesDirectory).flatMap((directory) => {
		const manifest = JSON.parse(readFileSync(path.join(packagesDirectory, directory, 'package.json'), 'utf8')) as {
			exports?: Record<string, string | { import?: string }>;
		};
		return Object.values(manifest.exports ?? {}).flatMap((target) => {
			const file = typeof target === 'string' ? target : target.import;
			return file !== undefined && /^\.\/dist\/.+\.js$/.test(file) ? [path.posix.join(directory, file)] : [];
		});
	});
}

/** The unmarked top-level calls of every built entry file that {@link ALLOWED_CALLS} does not name, one line each. */
export function unannotatedEntryCalls(): string[] {
	return builtEntryFiles().flatMap((file) =>
		unannotatedCalls(file, readFileSync(path.join(packagesDirectory, file), 'utf8'))
			.filter((call) => !ALLOWED_CALLS.some((allowed) => allowed.file === file && call.startsWith(allowed.call)))
			.map((call) => `${file}: ${call}`),
	);
}
