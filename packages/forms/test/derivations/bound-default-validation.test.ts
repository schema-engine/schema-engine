import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { resolveBoundProps } from '@/lib/bound-props';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput, defineStatic } from '@/types';
import { age, documentElements, engine, form, issuesOf, useFreshFormId, yearsLeft } from './document-engine';
import { prefilled } from './bound-default-fixtures';
import { yearsToRetirement } from './fixtures';
import { generateFormConfigSchema } from '@/json-schema';

const document = (elements: unknown[] = [age, prefilled()]) => {
	useFreshFormId();
	return form([yearsLeft], elements);
};

const elementOf = (config: ReturnType<typeof engine.validateForm>, index = 1) =>
	config.steps[0]!.elements[index]! as unknown as Record<string, unknown>;

const codesAt = (issues: ReturnType<typeof issuesOf>) =>
	issues.map((issue) => ({ code: (issue as { code?: string }).code, path: issue.path.join('.') }));

const reasonsOf = (issues: ReturnType<typeof issuesOf>) =>
	issues.map((issue) => (issue as { params?: { reason?: string } }).params?.reason);

describe('a normalized element with a bound default', () => {
	test('has no defaultValue, so no reader takes the reference for a value', () => {
		const element = elementOf(engine.validateForm(document()));
		expect(element.defaultValue).toBeUndefined();
		expect('defaultValue' in element).toBe(false);
		expect(Object.keys(element)).not.toContain('toJSON');
	});

	test('travels as JSON with the reference, and binds again when it is validated', () => {
		const config = engine.validateForm(document());
		const json = JSON.parse(JSON.stringify(config)) as Record<string, any>;
		expect(json.steps[0].elements[1].defaultValue).toEqual({ $from: 'years-left' });
		const again = engine.validateForm(json);
		expect('defaultValue' in elementOf(again)).toBe(false);
		const read = () => ({ status: 'ready', value: 9 }) as const;
		expect(resolveBoundProps(engine, elementOf(again), read)).toMatchObject({
			derived: { defaultValue: { status: 'ready', value: 9 } },
		});
	});

	test('keeps its binding when a new document is written around it', () => {
		const bound = elementOf(engine.validateForm(document()));
		const again = engine.validateForm(document([age, bound]));
		expect(JSON.parse(JSON.stringify(elementOf(again))).defaultValue).toEqual({ $from: 'years-left' });
	});

	test('still reads its derivation when the normalized form is checked strict', () => {
		const config = engine.validateForm(document());
		expect(issuesOf(config, { strict: true })).toEqual([]);
		expect(issuesOf(document(), { strict: true })).toEqual([]);
	});

	test('needs no id', () => {
		expect(issuesOf(document())).toEqual([]);
	});

	test('is refused by an engine that registers no derivation, instead of read as a literal default', () => {
		const plain = createFormEngine({ elements: documentElements });
		const bound = { $type: 'input', name: 'a', label: 'A', defaultValue: { $from: 'x' } };
		const result = plain.safeValidateForm({ id: 'plain', steps: [{ id: 'a', title: 'A', elements: [bound] }] });
		expect(result.success).toBe(false);
	});
});

describe('a bound default the document gets wrong', () => {
	const at = 'steps.0.elements.1.defaultValue';

	test('that names no derivation, or a member its answer does not have', () => {
		expect(codesAt(issuesOf(document([age, prefilled({ defaultValue: { $from: 'none' } })])))).toContainEqual({
			code: 'forms/unknown-derivation',
			path: `${at}.$from`,
		});
		useFreshFormId();
		const projected = form(
			[{ $type: 'projection', id: 'p', inputs: { salary: 'salary' } }],
			[
				{ $type: 'number', name: 'salary', label: 'Salary' },
				prefilled({ defaultValue: { $from: 'p', path: 'nope' } }),
			],
		);
		expect(codesAt(issuesOf(projected))).toContainEqual({ code: 'forms/derivation-path', path: `${at}.path` });
	});

	test('that closes a cycle with the derivation it reads', () => {
		useFreshFormId();
		const own = form([{ ...yearsLeft, inputs: { age: 'years' } }], [age, prefilled()]);
		expect(codesAt(issuesOf(own)).map(({ code }) => code)).toEqual(['forms/derivation-cycle']);
	});

	test.each([
		{ $form: 'years-left' },
		{ $from: 'years-left', extra: true },
		{ $from: '' },
		{ $from: 'years-left', path: '' },
		{ a: 1, $b: 2 },
	])('refuses %j as a reference written wrong, not as a literal default', (defaultValue) => {
		expect(codesAt(issuesOf(document([age, prefilled({ defaultValue })])))).toContainEqual({
			code: 'forms/malformed-reference',
			path: at,
		});
	});

	test('keeps an object default with no $ key as a literal', () => {
		const custom = defineInput({
			$type: 'money',
			schema: z.extend(BaseFieldSchema, { $type: z.literal('money') }),
			metadata: { name: 'Money', category: 'input' },
			value: () => z.object({ amount: z.number() }),
			render: () => null,
		});
		const own = createFormEngine({ elements: [custom], derivations: [yearsToRetirement] });
		const result = own.safeValidateForm({
			id: 'money',
			steps: [{ id: 'a', title: 'A', elements: [{ $type: 'money', name: 'm', defaultValue: { amount: 1 } }] }],
		});
		expect(result.success).toBe(true);
	});

	test('on a static element, a group, a list or a field inside a row', () => {
		const note = defineStatic({
			$type: 'note',
			schema: z.strictObject({ $type: z.literal('note') }),
			metadata: { name: 'Note', category: 'content' },
			render: () => null,
		});
		const own = createFormEngine({
			elements: [...documentElements, note],
			derivations: [yearsToRetirement],
		});
		const refused = (element: unknown) => {
			useFreshFormId();
			const result = own.safeValidateForm(form([yearsLeft], [age, element]));
			return result.success ? [] : result.issues;
		};
		const reference = { $from: 'years-left' };
		expect(reasonsOf(refused({ $type: 'note', defaultValue: reference }))).toEqual(['static']);
		expect(
			reasonsOf(
				refused({
					$type: 'fieldSet',
					name: 'g',
					defaultValue: reference,
					elements: [{ $type: 'input', name: 'a', label: 'A' }],
				}),
			),
		).toEqual(['container']);
		expect(
			reasonsOf(
				refused({
					$type: 'arrayElements',
					name: 'list',
					label: 'List',
					defaultValue: reference,
					elements: [{ $type: 'input', name: 'a', label: 'A' }],
				}),
			),
		).toEqual(['container']);
		const inRow = refused({ $type: 'arrayElements', name: 'list', label: 'List', elements: [prefilled()] });
		expect(reasonsOf(inRow)).toEqual(['row']);
		expect(codesAt(inRow)[0]).toEqual({
			code: 'forms/unbindable-key',
			path: 'steps.0.elements.1.elements.0.defaultValue',
		});
	});

	test('on a field whose own schema lacks or requires defaultValue, and not on one that types it', () => {
		const of = (name: string, shape: Record<string, z.ZodMiniType>) =>
			defineInput({
				$type: name,
				schema: z.strictObject({
					$type: z.literal(name),
					name: z.string(),
					...shape,
				}),
				metadata: { name, category: 'input' },
				value: () => z.number(),
				render: () => null,
			});
		const own = createFormEngine({
			elements: [
				of('typed', { defaultValue: z.optional(z.number()) }),
				of('lacks', {}),
				of('requires', { defaultValue: z.number() }),
			],
			derivations: [yearsToRetirement],
		});
		const check = ($type: string) => {
			useFreshFormId();
			const result = own.safeValidateForm(
				form(
					[{ ...yearsLeft, inputs: { age: 'other' } }],
					[
						{ $type: 'typed', name: 'other' },
						{ $type, name: 'years', defaultValue: { $from: 'years-left' } },
					],
				),
			);
			return result.success ? [] : result.issues;
		};
		expect(check('typed')).toEqual([]);
		expect(reasonsOf(check('lacks'))).toEqual(['missing']);
		expect(reasonsOf(check('requires'))).toEqual(['required']);
		const exported = JSON.stringify(generateFormConfigSchema(own));
		expect(exported).toContain('$from');
		expect(exported).toContain('"defaultValue":{"anyOf"');
	});

	const amount = z.number();
	const library = {
		'~standard': {
			version: 1,
			vendor: 'test',
			validate: (value: unknown) => ({ value }),
			jsonSchema: {
				input: () => ({
					type: 'object',
					properties: { defaultValue: { type: 'number' } },
					required: ['defaultValue'],
				}),
				output: () => ({
					type: 'object',
					properties: { defaultValue: { type: 'number' } },
					required: ['defaultValue'],
				}),
			},
		},
	};

	test.each([
		['a Zod schema', z.strictObject({ $type: z.literal('requires'), name: z.string(), defaultValue: amount })],
		['a schema of another library', library],
	])('exports a required defaultValue of %s as it is, since it takes no reference', (_, schema) => {
		const requires = defineInput({
			$type: 'requires',
			schema: schema as z.ZodMiniType,
			metadata: { name: 'Requires', category: 'input' },
			value: () => z.number(),
			render: () => null,
		});
		const exportOf = (derivations: NonNullable<Parameters<typeof createFormEngine>[0]>['derivations']) =>
			JSON.stringify(generateFormConfigSchema(createFormEngine({ elements: [requires], derivations })));
		const elementOf = (exported: string) => exported.match(/"defaultValue":\{.{0,40}/g);
		expect(elementOf(exportOf([yearsToRetirement]))).toEqual(elementOf(exportOf([])));
	});
});

describe('a standalone element with a bound default, on an engine with derivations', () => {
	const issuesOfElement = (config: unknown, derivations?: readonly string[]) => {
		try {
			engine.validateElement(config, derivations ? { derivations } : undefined);
			return [];
		} catch (error) {
			return (error as { issues: ReturnType<typeof issuesOf> }).issues;
		}
	};

	test('passes when it is not told which derivations it is used with', () => {
		expect(issuesOfElement(prefilled({ defaultValue: { $from: 'anything' } }))).toEqual([]);
	});

	test('passes a reference to a derivation it is told about', () => {
		expect(issuesOfElement(prefilled(), ['years-left'])).toEqual([]);
	});

	test('refuses a reference to another derivation, at its $from relative to the element', () => {
		expect(codesAt(issuesOfElement(prefilled({ defaultValue: { $from: 'none' } }), ['years-left']))).toEqual([
			{ code: 'forms/unknown-derivation', path: 'defaultValue.$from' },
		]);
	});

	test('refuses every reference when it is told of none', () => {
		expect(codesAt(issuesOfElement(prefilled(), []))).toEqual([
			{ code: 'forms/unknown-derivation', path: 'defaultValue.$from' },
		]);
	});

	test('refuses a reference inside a container at the path of the nested element', () => {
		expect(
			codesAt(
				issuesOfElement(
					{ $type: 'fieldSet', name: 'group', elements: [prefilled({ defaultValue: { $from: 'none' } })] },
					['years-left'],
				),
			),
		).toEqual([{ code: 'forms/unknown-derivation', path: 'elements.0.defaultValue.$from' }]);
	});
});

describe('the other bound-prop checks of a standalone element told its derivations', () => {
	const codesOf = (config: unknown) => {
		try {
			engine.validateElement(config, { derivations: ['years-left'] });
			return [];
		} catch (error) {
			return (error as { issues: { code?: string; path: (string | number)[] }[] }).issues.map(
				({ code, path }) => ({ code, path: path.join('.') }),
			);
		}
	};

	test('refuses a bound default inside the rows of a list', () => {
		expect(codesOf({ $type: 'arrayElements', name: 'rows', elements: [prefilled()] })).toEqual([
			{ code: 'forms/unbindable-key', path: 'elements.0.defaultValue' },
		]);
	});
});
