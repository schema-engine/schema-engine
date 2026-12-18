import ts from 'typescript';

/**
 * The members of zod's namespaces that a bundler keeps whole, with every locale, once one is read as a value.
 *
 * @remarks
 * Measured with esbuild: `z.core` and `z.locales` hold all 64 locales (263,831 bytes), while `z.regexes`, `z.util`
 * and `z.iso` hold none, so they are free to read. Zod has no named path for `regexes` or `util` either.
 */
const NAMESPACE_MEMBERS = new Set(['core', 'locales']);

/** The specifiers that give a namespace object holding the members above. */
const ZOD_MODULES = new Set([
	'zod',
	'zod/mini',
	'zod/v4',
	'zod/v4/mini',
	'zod/v4-mini',
	'zod/v4/classic',
	'zod/v4/core',
]);

export interface ZodNamespaceRead {
	/** The line the read is on, from 1. */
	readonly line: number;
	/** The member that is read: `core` or `locales`. */
	readonly member: string;
	/** The code of the read as written, such as `z.core`. */
	readonly text: string;
}

const snippetName = (index: number): string => `snippet-${index}.tsx`;

/** One program over parsed snippets that never resolve a module or a library, so the compiler only binds them. */
function parse(sources: readonly string[]): { files: ts.SourceFile[]; checker: ts.TypeChecker } {
	const files = sources.map((source, index) =>
		ts.createSourceFile(snippetName(index), source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX),
	);
	const byName = new Map(files.map((file) => [file.fileName, file]));
	const host: ts.CompilerHost = {
		getSourceFile: (name) => byName.get(name),
		getDefaultLibFileName: () => 'lib.d.ts',
		writeFile: () => undefined,
		getCurrentDirectory: () => '',
		getCanonicalFileName: (name) => name,
		useCaseSensitiveFileNames: () => true,
		getNewLine: () => '\n',
		fileExists: (name) => byName.has(name),
		readFile: () => undefined,
	};
	const program = ts.createProgram(
		[...byName.keys()],
		{ noResolve: true, noLib: true, types: [], jsx: ts.JsxEmit.Preserve },
		host,
	);
	return { files, checker: program.getTypeChecker() };
}

/** Whether a node is erased by the compiler: a type annotation, a `typeof` query, or the heritage of an interface or an `implements` clause. */
function isTypePosition(node: ts.Node): boolean {
	for (let current = node.parent; current !== undefined; current = current.parent) {
		if (ts.isExpressionWithTypeArguments(current)) {
			const clause = current.parent;
			return (
				ts.isHeritageClause(clause) &&
				(clause.token === ts.SyntaxKind.ImplementsKeyword || ts.isInterfaceDeclaration(clause.parent))
			);
		}
		if (ts.isTypeNode(current)) return true;
		if (ts.isStatement(current)) return false;
	}
	return false;
}

const memberName = (name: ts.PropertyName | undefined): string | undefined =>
	name !== undefined && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : undefined;

/**
 * The reads of zod's `core` and `locales` as values, found by what a name is bound to and not by how it is spelled.
 *
 * @remarks
 * A bundler keeps the whole namespace object once a member is read as a value, and zod's `core` re-exports every
 * locale, so one `z.core.clone(...)` ships all of them, while a named import from `zod/v4/core` or `zod/v4/locales`
 * ships only what it names. The check follows names to their import with the compiler's symbols, so a local that
 * shadows `z` is not a read. It sees: a namespace, default or `z` import from any zod specifier read as `z.core`,
 * `z['core']` or `const { core } = z`; a named import of `core` or `locales` used as a value; and a named re-export of
 * either. A class `extends` is a read, since it runs, while a type annotation, a `typeof`, an `implements` clause and
 * the heritage of an interface are erased and are not.
 *
 * A source whose text never says `zod` has no zod import to follow, so it is skipped before the compiler builds a program for
 * it. Within a source the walk asks the cheap syntactic questions first (a member named `core` or `locales`, a
 * binding pattern, whether any named import of a member exists) and only then asks the checker for a symbol, since
 * resolving the symbol of every identifier is what made a scan of every source and snippet of the repository take seconds.
 *
 * It does not see a namespace that is passed along as a value (`f(z)`, `const alias = z`), a re-export through another
 * module of the project (`export * as z from 'zod/mini'`), `require` or a dynamic `import()`. The bundle check of
 * `check-dist-bundle.ts` is the net for those, since it measures what the built packages ship.
 */
export function findZodNamespaceReads(source: string): ZodNamespaceRead[] {
	return findZodNamespaceReadsInAll([source])[0] ?? [];
}

/**
 * The reads of each source, in the order of the sources, found with one compiler program and checker for all of them.
 *
 * @remarks
 * For a scan of many sources, where a program per source costs more than the walk. A name resolves to the import of
 * its own source whichever other sources are in the program, so the result for a source is the one that
 * {@link findZodNamespaceReads} gives it alone.
 */
export function findZodNamespaceReadsInAll(sources: readonly string[]): ZodNamespaceRead[][] {
	const candidates = sources.flatMap((source, index) => (source.includes('zod') ? [index] : []));
	if (candidates.length === 0) return sources.map(() => []);
	const { files, checker } = parse(candidates.map((index) => sources[index] ?? ''));
	const results: ZodNamespaceRead[][] = sources.map(() => []);
	for (const [position, file] of files.entries()) {
		const index = candidates[position];
		if (index !== undefined) results[index] = scan(file, checker);
	}
	return results;
}

function scan(file: ts.SourceFile, checker: ts.TypeChecker): ZodNamespaceRead[] {
	const namespaces = new Set<ts.Symbol>();
	const members = new Set<ts.Symbol>();
	const reads: ZodNamespaceRead[] = [];
	const report = (node: ts.Node, member: string, text = node.getText(file)): void => {
		reads.push({ line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1, member, text });
	};
	const bind = (name: ts.Identifier, into: Set<ts.Symbol>): void => {
		const symbol = checker.getSymbolAtLocation(name);
		if (symbol) into.add(symbol);
	};

	for (const statement of file.statements) {
		if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
		const clause = statement.importClause;
		if (!ZOD_MODULES.has(statement.moduleSpecifier.text) || clause === undefined || clause.isTypeOnly) continue;
		if (clause.name) bind(clause.name, namespaces);
		const bindings = clause.namedBindings;
		if (bindings && ts.isNamespaceImport(bindings)) bind(bindings.name, namespaces);
		if (bindings && ts.isNamedImports(bindings)) {
			for (const element of bindings.elements) {
				const imported = (element.propertyName ?? element.name).text;
				if (element.isTypeOnly) continue;
				if (imported === 'z' || imported === 'default') bind(element.name, namespaces);
				else if (NAMESPACE_MEMBERS.has(imported)) bind(element.name, members);
			}
		}
	}

	const isNamespace = (node: ts.Node): boolean => {
		if (!ts.isIdentifier(node)) return false;
		const symbol = checker.getSymbolAtLocation(node);
		return symbol !== undefined && namespaces.has(symbol);
	};

	const visit = (node: ts.Node): void => {
		if (
			ts.isPropertyAccessExpression(node) &&
			NAMESPACE_MEMBERS.has(node.name.text) &&
			isNamespace(node.expression)
		) {
			if (!isTypePosition(node)) report(node, node.name.text);
		} else if (ts.isElementAccessExpression(node)) {
			const argument = node.argumentExpression;
			if (
				ts.isStringLiteralLike(argument) &&
				NAMESPACE_MEMBERS.has(argument.text) &&
				isNamespace(node.expression) &&
				!isTypePosition(node)
			) {
				report(node, argument.text);
			}
		} else if (
			ts.isVariableDeclaration(node) &&
			ts.isObjectBindingPattern(node.name) &&
			node.initializer !== undefined &&
			isNamespace(node.initializer)
		) {
			for (const element of node.name.elements) {
				const member =
					memberName(element.propertyName) ?? (ts.isIdentifier(element.name) ? element.name.text : undefined);
				if (member !== undefined && NAMESPACE_MEMBERS.has(member)) report(element, member);
			}
		} else if (members.size > 0 && ts.isIdentifier(node) && !ts.isImportSpecifier(node.parent)) {
			const symbol = checker.getSymbolAtLocation(node);
			if (symbol !== undefined && members.has(symbol) && !isTypePosition(node)) report(node, node.text);
		} else if (
			ts.isExportDeclaration(node) &&
			!node.isTypeOnly &&
			node.moduleSpecifier !== undefined &&
			ts.isStringLiteral(node.moduleSpecifier) &&
			ZOD_MODULES.has(node.moduleSpecifier.text) &&
			node.exportClause !== undefined &&
			ts.isNamedExports(node.exportClause)
		) {
			for (const element of node.exportClause.elements) {
				const exported = (element.propertyName ?? element.name).text;
				if (!element.isTypeOnly && NAMESPACE_MEMBERS.has(exported)) report(element, exported);
			}
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return reads;
}
