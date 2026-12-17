import ts from 'typescript';

/** The members of zod's namespaces that a bundler keeps whole, with every locale, once one member is read as a value. */
const NAMESPACE_MEMBERS = new Set(['core', 'locales', 'regexes', 'util']);

const ZOD_MODULES = new Set(['zod', 'zod/mini']);

export interface ZodNamespaceRead {
	/** The line the read is on, from 1. */
	readonly line: number;
	/** The expression as written, such as `z.core.clone`. */
	readonly text: string;
}

/**
 * The reads of `core`, `locales`, `regexes` and `util` through a namespace import of zod, as a value.
 *
 * @remarks
 * A bundler keeps the whole namespace object once a member is read as a value, and zod's `core` re-exports
 * `locales`, so one `z.core.clone(...)` ships every locale, while a named import from `zod/v4/core` or
 * `zod/v4/locales` ships only what it names. A type position (`z.core.$ZodType` in an annotation or a
 * `typeof`) is erased by the compiler and is not a read, and `z.iso.*` stays: it is small. The namespace is
 * whichever name a file imports from `zod` or `zod/mini` with `import * as`.
 */
export function findZodNamespaceReads(source: string, fileName: string): ZodNamespaceRead[] {
	const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX);
	const namespaces = new Set<string>();
	for (const statement of file.statements) {
		if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
		const bindings = statement.importClause?.namedBindings;
		if (ZOD_MODULES.has(statement.moduleSpecifier.text) && bindings && ts.isNamespaceImport(bindings)) {
			namespaces.add(bindings.name.text);
		}
	}
	const reads: ZodNamespaceRead[] = [];
	const visit = (node: ts.Node): void => {
		if (
			ts.isPropertyAccessExpression(node) &&
			ts.isIdentifier(node.expression) &&
			namespaces.has(node.expression.text) &&
			NAMESPACE_MEMBERS.has(node.name.text)
		) {
			reads.push({
				line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
				text: node.parent.getText(file),
			});
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return reads;
}
