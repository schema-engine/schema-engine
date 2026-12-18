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
 * `@__PURE__` or `#__PURE__` that no identifier character follows, as esbuild reads it: `@__PURE__NOT`, `@__PURE__é` and
 * `@__PURE` are not marks, and `@__PURE__ -x` is.
 */
const PURE_MARK = /[@#]__PURE__(?![\p{ID_Continue}$\u200c\u200d])/u;

/** The value of a literal `true` or `false`, parentheses aside, and `undefined` for any other expression. */
function literalBoolean(node: ts.Expression): boolean | undefined {
	let expression = node;
	while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
	if (expression.kind === ts.SyntaxKind.TrueKeyword) return true;
	return expression.kind === ts.SyntaxKind.FalseKeyword ? false : undefined;
}

/**
 * The calls, `new` expressions and tagged templates of a module that run when it loads and carry no `@__PURE__` or
 * `#__PURE__` mark.
 *
 * @remarks
 * A bundler cannot tell that a call runs no code of its own, so it keeps an unmarked top-level call, and with it
 * everything the call reads, even when the bound value is never used. A built entry re-exports its members by name, so
 * the entry module counts as used and an unmarked call keeps all that it reaches in every app that imports any member.
 *
 * The code a function or a method holds runs later and is not listed, but its computed name runs when it is defined, so
 * that is read. A class runs its heritage, its decorators, its computed member keys, its static property initializers
 * and its static blocks when it is defined, so those are read. The branch of a literal `true` or `false` condition that
 * cannot run is not read. A tagged template is listed even when marked, because a bundler ignores the mark on it.
 *
 * Only built entry files are scanned (see {@link unannotatedEntryCalls}). The chunks they import are guarded by the
 * bundle budgets of `check:dist-bundle` and by `runtime-bundle.test.ts` in the forms package.
 */
export function unannotatedCalls(file: string, text: string): string[] {
	const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true);
	const found: string[] = [];
	const visitMember = (member: ts.ClassElement): void => {
		if (ts.isClassStaticBlockDeclaration(member)) visit(member.body);
		if (ts.canHaveDecorators(member)) ts.getDecorators(member)?.forEach(visit);
		if (member.name !== undefined && ts.isComputedPropertyName(member.name)) visit(member.name.expression);
		const isStatic = ts
			.getModifiers(member as ts.HasModifiers)
			?.some((kind) => kind.kind === ts.SyntaxKind.StaticKeyword);
		if (ts.isPropertyDeclaration(member) && isStatic && member.initializer !== undefined) visit(member.initializer);
	};
	const visit = (node: ts.Node): void => {
		if (ts.isClassLike(node)) {
			ts.forEachChild(node, (child) => (ts.isClassElement(child) ? visitMember(child) : visit(child)));
			return;
		}
		if (ts.isFunctionLike(node)) {
			if ('name' in node && node.name !== undefined && ts.isComputedPropertyName(node.name)) {
				visit(node.name.expression);
			}
			return;
		}
		if (ts.isIfStatement(node)) {
			visit(node.expression);
			const taken = literalBoolean(node.expression);
			if (taken !== false) visit(node.thenStatement);
			if (taken !== true && node.elseStatement !== undefined) visit(node.elseStatement);
			return;
		}
		if (ts.isConditionalExpression(node)) {
			visit(node.condition);
			const taken = literalBoolean(node.condition);
			if (taken !== false) visit(node.whenTrue);
			if (taken !== true) visit(node.whenFalse);
			return;
		}
		if (ts.isBinaryExpression(node)) {
			const left = literalBoolean(node.left);
			const operator = node.operatorToken.kind;
			const skipsRight =
				(operator === ts.SyntaxKind.AmpersandAmpersandToken && left === false) ||
				(operator === ts.SyntaxKind.BarBarToken && left === true) ||
				(operator === ts.SyntaxKind.QuestionQuestionToken && left !== undefined);
			if (skipsRight) {
				visit(node.left);
				return;
			}
		}
		if (ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isTaggedTemplateExpression(node)) {
			const marked =
				!ts.isTaggedTemplateExpression(node) && PURE_MARK.test(text.slice(node.pos, node.getStart()));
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

/**
 * The unmarked top-level calls of every built entry file that {@link ALLOWED_CALLS} does not name, one line each.
 *
 * @remarks Entry files only: a chunk is guarded by the bundle budgets and by `runtime-bundle.test.ts`.
 */
export function unannotatedEntryCalls(): string[] {
	return builtEntryFiles().flatMap((file) =>
		unannotatedCalls(file, readFileSync(path.join(packagesDirectory, file), 'utf8'))
			.filter((call) => !ALLOWED_CALLS.some((allowed) => allowed.file === file && call.startsWith(allowed.call)))
			.map((call) => `${file}: ${call}`),
	);
}
