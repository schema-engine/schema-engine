import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vitest';
import { schemaFormRegistrations } from '@/registrations';
import { lazySchemaFormRegistrations } from '@/registrations/lazy';

const lazyDir = path.resolve(import.meta.dirname, '../../src/registrations/lazy');
const widgetsModule = 'widgets.ts';
const factoryModules = readdirSync(lazyDir)
	.filter((file) => file !== widgetsModule && file !== 'load-widgets.ts')
	.toSorted();

/** Every module a file loads, and whether each load is a dynamic `import()`. */
function loads(file: string): { specifier: string; dynamic: boolean }[] {
	const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
	const found: { specifier: string; dynamic: boolean }[] = [];
	const visit = (node: ts.Node): void => {
		if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
			found.push({ specifier: node.moduleSpecifier.text, dynamic: false });
		}
		if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
			const [argument] = node.arguments;
			if (argument !== undefined && ts.isStringLiteralLike(argument)) {
				found.push({ specifier: argument.text, dynamic: true });
			}
		}
		ts.forEachChild(node, visit);
	};
	visit(source);
	return found;
}

test('the lazy list is the eager one in the same order, with the same type, schema and metadata of every element', () => {
	expect(lazySchemaFormRegistrations.map(({ $type }) => $type)).toEqual(
		schemaFormRegistrations.map(({ $type }) => $type),
	);
	for (const [index, lazy] of lazySchemaFormRegistrations.entries()) {
		const eager = schemaFormRegistrations[index]!;
		expect(lazy.schema).toBe(eager.schema);
		expect(lazy.metadata).toEqual(eager.metadata);
	}
});

test('nine elements load on first use and eight are the eager registrations themselves', () => {
	const lazy = lazySchemaFormRegistrations.filter(
		(registration, index) => registration !== schemaFormRegistrations[index],
	);

	expect(lazy.map(({ $type }) => $type)).toEqual([
		'number',
		'checkbox-group',
		'radio',
		'slider',
		'combobox',
		'drop-zone',
		'input-otp',
		'masked-input',
		'submission-alert',
	]);
});

test.each(factoryModules)(
	'registrations/lazy/%s imports the view of its widget and never the module that defines it',
	(file) => {
		const specifiers = loads(path.join(lazyDir, file));

		expect(specifiers.filter(({ dynamic }) => dynamic)).toEqual([]);
		expect(
			specifiers.filter(({ specifier }) => /elements\/(inputs|content)\/form-[a-z-]+\.js$/.test(specifier)),
		).toEqual([]);
	},
);

test('the nine widgets load as one chunk: a dynamic import of one module that names them all, and no other dynamic import', () => {
	const sources = [
		path.resolve(import.meta.dirname, '../../src/registrations/lazy.ts'),
		...readdirSync(lazyDir).map((file) => path.join(lazyDir, file)),
	];
	const dynamic = sources.flatMap((file) =>
		loads(file)
			.filter(({ dynamic: isDynamic }) => isDynamic)
			.map(({ specifier }) => `${path.basename(file)} -> ${specifier}`),
	);
	expect(dynamic).toEqual(['load-widgets.ts -> ./widgets.js']);

	const named = loads(path.join(lazyDir, widgetsModule)).map(({ specifier }) => path.basename(specifier, '.js'));
	expect(named.toSorted()).toEqual(
		factoryModules
			.map((file) =>
				file === 'submission-alert.ts' ? 'form-submission-alert' : `form-${path.basename(file, '.ts')}`,
			)
			.toSorted(),
	);
});
