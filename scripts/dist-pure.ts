import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { buildSync } from 'esbuild';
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

const MARK = /[@#]__PURE__/g;
const IDENTIFIER_PART = /[\w$]/;
const markedByEsbuild = new Map<string, boolean>();

/** Whether esbuild drops `f()` after `/* @__PURE__<character> *\/`, which is whether that character ends the mark. */
function esbuildEndsMarkAt(character: string): boolean {
	let ends = markedByEsbuild.get(character);
	if (ends === undefined) {
		const { outputFiles } = buildSync({
			stdin: { contents: `import { f } from 'x'; var a = /* @__PURE__${character} */ f();`, resolveDir: '.' },
			bundle: true,
			write: false,
			format: 'esm',
			external: ['x'],
			logLevel: 'silent',
		});
		ends = !outputFiles[0]?.text.includes('f()');
		markedByEsbuild.set(character, ends);
	}
	return ends;
}

/**
 * Whether the comments before a call hold `@__PURE__` or `#__PURE__` that no identifier character follows, as esbuild
 * reads it: `@__PURE__NOT` and `@__PURE__é` are not marks, and `@__PURE__ -x` is.
 *
 * @remarks
 * Which non-ASCII characters continue an identifier depends on the Unicode version of the lexer, and esbuild's is not
 * Node's, so a character outside ASCII is put to the pinned esbuild itself. The ASCII rule is checked against esbuild
 * in `dist-pure.test.ts`.
 */
function hasPureMark(leading: string): boolean {
	return [...leading.matchAll(MARK)].some((match) => {
		const next = leading.codePointAt(match.index + match[0].length);
		if (next === undefined) return true;
		const character = String.fromCodePoint(next);
		return next < 0x80 ? !IDENTIFIER_PART.test(character) : esbuildEndsMarkAt(character);
	});
}

type Known = 'truthy' | 'falsy' | undefined;

const unwrap = (node: ts.Expression): ts.Expression => {
	let expression = node;
	while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
	return expression;
};

/**
 * The globals the scan reads as constants (`undefined`, `NaN`) that the module does not declare itself.
 *
 * @remarks
 * A declaration of either name anywhere in the module, of any kind and in any scope, makes the name unknown everywhere:
 * the scan then reads more than it must and never less. Built entries declare neither, so a scope walk would add code
 * and no precision.
 */
function constantGlobals(source: ts.SourceFile): ReadonlySet<string> {
	const declared = new Set<string>();
	const visit = (node: ts.Node): void => {
		if (
			(ts.isVariableDeclaration(node) ||
				ts.isParameter(node) ||
				ts.isBindingElement(node) ||
				ts.isFunctionDeclaration(node) ||
				ts.isFunctionExpression(node) ||
				ts.isClassDeclaration(node) ||
				ts.isClassExpression(node) ||
				ts.isImportSpecifier(node) ||
				ts.isImportClause(node) ||
				ts.isNamespaceImport(node)) &&
			node.name !== undefined &&
			ts.isIdentifier(node.name)
		) {
			declared.add(node.name.text);
		}
		ts.forEachChild(node, visit);
	};
	visit(source);
	return new Set(['undefined', 'NaN'].filter((name) => !declared.has(name)));
}

/** Whether the text of a number or bigint literal is zero, which is falsy; `-0` is `-` applied to a zero. */
const isZero = (text: string): boolean => Number(text.replace(/n$/, '')) === 0;

/** Whether an expression is always nullish (`null`, `undefined`, `void x`), always defined (a literal), or unknown. */
function nullishness(node: ts.Expression, globals: ReadonlySet<string>): 'nullish' | 'defined' | undefined {
	const expression = unwrap(node);
	if (expression.kind === ts.SyntaxKind.NullKeyword || ts.isVoidExpression(expression)) return 'nullish';
	if (ts.isIdentifier(expression)) {
		if (expression.text === 'undefined' && globals.has('undefined')) return 'nullish';
		return expression.text === 'NaN' && globals.has('NaN') ? 'defined' : undefined;
	}
	if (
		expression.kind === ts.SyntaxKind.TrueKeyword ||
		expression.kind === ts.SyntaxKind.FalseKeyword ||
		ts.isNumericLiteral(expression) ||
		ts.isBigIntLiteral(expression) ||
		ts.isStringLiteralLike(expression) ||
		ts.isTemplateExpression(expression)
	) {
		return 'defined';
	}
	return undefined;
}

/**
 * Whether the value of an expression is known to be truthy or falsy whatever its operands do.
 *
 * @remarks
 * Only the answer is known: the operands of `f() && false` still run, so a caller reads them whatever this returns.
 * A template with substitutions is unknown, and a literal is judged by its value (`0`, `-0`, `0n`, `NaN`, `''`).
 */
function truthiness(node: ts.Expression, globals: ReadonlySet<string>): Known {
	const expression = unwrap(node);
	if (expression.kind === ts.SyntaxKind.TrueKeyword) return 'truthy';
	if (expression.kind === ts.SyntaxKind.FalseKeyword || nullishness(expression, globals) === 'nullish')
		return 'falsy';
	if (ts.isIdentifier(expression)) return expression.text === 'NaN' && globals.has('NaN') ? 'falsy' : undefined;
	if (ts.isNumericLiteral(expression) || ts.isBigIntLiteral(expression)) {
		return isZero(expression.text) ? 'falsy' : 'truthy';
	}
	if (ts.isStringLiteralLike(expression)) return expression.text === '' ? 'falsy' : 'truthy';
	if (ts.isPrefixUnaryExpression(expression)) {
		if (expression.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(expression.operand)) {
			return isZero(expression.operand.text) ? 'falsy' : 'truthy';
		}
		if (expression.operator === ts.SyntaxKind.ExclamationToken) {
			const operand = truthiness(expression.operand, globals);
			return operand === undefined ? undefined : operand === 'truthy' ? 'falsy' : 'truthy';
		}
	}
	if (ts.isBinaryExpression(expression)) {
		const operator = expression.operatorToken.kind;
		const right = truthiness(expression.right, globals);
		if (operator === ts.SyntaxKind.AmpersandAmpersandToken && right === 'falsy') return 'falsy';
		if (operator === ts.SyntaxKind.BarBarToken && right === 'truthy') return 'truthy';
		if (operator === ts.SyntaxKind.CommaToken) return right;
	}
	return undefined;
}

/** The nullish expression an optional chain short-circuits on, if any: nothing after it in the chain runs. */
function shortCircuitedOn(node: ts.Node, globals: ReadonlySet<string>): ts.Expression | undefined {
	let current: ts.Node = node;
	while (ts.isOptionalChain(current)) {
		if (
			'questionDotToken' in current &&
			current.questionDotToken !== undefined &&
			nullishness(current.expression, globals) === 'nullish'
		) {
			return current.expression;
		}
		current = current.expression;
	}
	return undefined;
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
 * and its static blocks when it is defined, so those are read. A branch that a condition known to be falsy or truthy
 * rules out, the right operand of a short-circuit that cannot reach it, and what an optional chain on a nullish value
 * skips are not read, while the operands that do run are, whatever they decide. A tagged template is listed even when
 * marked, because a bundler ignores the mark on it.
 *
 * Only built entry files are scanned (see {@link unannotatedEntryCalls}). The chunks they import are guarded by the
 * bundle budgets of `check:dist-bundle` and by `runtime-bundle.test.ts` in the forms package.
 */
export function unannotatedCalls(file: string, text: string): string[] {
	const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true);
	const found: string[] = [];
	const globals = constantGlobals(source);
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
		const skipped = shortCircuitedOn(node, globals);
		if (skipped !== undefined) {
			visit(skipped);
			return;
		}
		if (ts.isIfStatement(node)) {
			visit(node.expression);
			const known = truthiness(node.expression, globals);
			if (known !== 'falsy') visit(node.thenStatement);
			if (known !== 'truthy' && node.elseStatement !== undefined) visit(node.elseStatement);
			return;
		}
		if (ts.isConditionalExpression(node)) {
			visit(node.condition);
			const known = truthiness(node.condition, globals);
			if (known !== 'falsy') visit(node.whenTrue);
			if (known !== 'truthy') visit(node.whenFalse);
			return;
		}
		if (ts.isBinaryExpression(node)) {
			const operator = node.operatorToken.kind;
			const known = truthiness(node.left, globals);
			const skipsRight =
				(operator === ts.SyntaxKind.AmpersandAmpersandToken && known === 'falsy') ||
				(operator === ts.SyntaxKind.BarBarToken && known === 'truthy') ||
				(operator === ts.SyntaxKind.QuestionQuestionToken && nullishness(node.left, globals) === 'defined');
			if (skipsRight) {
				visit(node.left);
				return;
			}
		}
		if (ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isTaggedTemplateExpression(node)) {
			const marked = !ts.isTaggedTemplateExpression(node) && hasPureMark(text.slice(node.pos, node.getStart()));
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
