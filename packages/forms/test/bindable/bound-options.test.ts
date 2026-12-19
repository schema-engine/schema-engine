import { describe, expect, test, vi } from 'vitest';
import type { SchemaObject } from 'ajv';
import { createFormRuntime } from '@/runtime';
import { compileDocument } from '../lib/compile-json-schema';
import { animal, choiceElements, choiceEngine, choiceForm } from './options';
import { createFormEngine } from '@/engine/create-form-engine';
import { generateFormConfigSchema, withJsonSchema } from '@/json-schema';

const breed = { $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } };
const target = { target: 'draft-2020-12' } as const;

const submission = (config: unknown) => choiceEngine.submissionSchema(config as never);
const accepts = (config: unknown, value: Record<string, unknown>) =>
	submission(config)['~standard'].validate(value) instanceof Promise
		? false
		: !('issues' in (submission(config)['~standard'].validate(value) as object));

const choiceJson = (config: unknown) => {
	const { properties } = withJsonSchema(submission(config))['~standard'].jsonSchema.input(target) as {
		properties: Record<string, unknown>;
	};
	return JSON.stringify(properties.choice);
};

describe.each(['select', 'radio', 'checkbox-group', 'combobox'])('the options of %s', ($type) => {
	const many = $type === 'checkbox-group';
	const choice = (options?: unknown) => ({
		$type,
		name: 'choice',
		label: 'Choice',
		...(options === undefined ? {} : { options }),
	});

	test('are required: a document with neither a list nor a reference is refused at the key', () => {
		for (const engine of [choiceEngine, createFormEngine({ elements: choiceElements })]) {
			const result = engine.safeValidateForm({ id: 'f', steps: [{ id: 's', title: 'S', elements: [choice()] }] });
			expect(result).toMatchObject({
				success: false,
				issues: [{ path: ['steps', 0, 'elements', 0, 'options'], code: 'invalid_type' }],
			});
		}
	});

	test('may be an empty list, and then no value is held', () => {
		const result = choiceEngine.safeValidateForm({
			id: 'f',
			steps: [{ id: 's', title: 'S', elements: [choice([])] }],
		});
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.steps[0]?.elements[0]).toMatchObject({ options: [] });
		expect(accepts(result.data, { choice: many ? ['a'] : 'a' })).toBe(false);
		expect(accepts(result.data, { choice: many ? [] : 'a' })).toBe(many);
	});

	test('keeps a list a document writes as it was', () => {
		const options = [
			{ value: 'a', label: 'A' },
			{ value: 2, label: 'Two', disabled: true },
		];
		const result = choiceEngine.safeValidateForm({
			id: 'f',
			steps: [{ id: 's', title: 'S', elements: [choice(options)] }],
		});
		expect(result.success && result.data.steps[0]?.elements[0]).toMatchObject({ options });
	});

	test('keep the reference in the normalized element, never the default list', () => {
		const result = choiceEngine.safeValidateForm(
			choiceForm([{ $type, id: 'choice', name: 'choice', label: 'Choice', options: { $from: 'breeds' } }]),
		);
		expect(result.success).toBe(true);
		if (!result.success) return;
		expect(result.data.steps[0]?.elements[1]).toMatchObject({ options: { $from: 'breeds' } });
	});

	test('check the type of a value and not its membership where the list is bound', () => {
		const config = choiceEngine.validateForm(
			choiceForm([{ $type, id: 'choice', name: 'choice', label: 'Choice', options: { $from: 'breeds' } }]),
		);
		expect(accepts(config, { choice: many ? ['anything', 7] : 'anything' })).toBe(true);
		expect(accepts(config, { choice: many ? [7] : 7 })).toBe(true);
		expect(accepts(config, { choice: many ? [true] : true })).toBe(false);
		expect(accepts(config, { choice: many ? ['x', 'x'] : { x: 1 } })).toBe(false);
	});

	test('write the type of the value and no enum in the submission JSON Schema where the list is bound', () => {
		const bound = choiceEngine.validateForm(
			choiceForm([{ $type, id: 'choice', name: 'choice', label: 'Choice', options: { $from: 'breeds' } }]),
		);
		const literal = choiceEngine.validateForm(
			choiceForm([
				choice([
					{ value: 'a', label: 'A' },
					{ value: 'b', label: 'B' },
				]),
			]),
		);
		expect(choiceJson(literal)).toContain('"enum"');
		expect(choiceJson(literal)).not.toContain('"string","number"');
		expect(choiceJson(bound)).not.toContain('"enum"');
		expect(choiceJson(bound)).toContain('"string","number"');
	});
});

describe('a bound select', () => {
	const config = choiceEngine.validateForm(choiceForm([breed]));

	test('lets the values it restores through, so the list that is not there yet refuses nothing', () => {
		const runtime = createFormRuntime({
			engine: choiceEngine,
			config,
			host: { focus: vi.fn() },
			defaults: { animal: 'dog', breed: 'lab' },
		});
		expect(runtime.container.getValue('breed')).toBe('lab');
	});

	test('keeps a restored number option, since only the type is checked', () => {
		const sizes = choiceEngine.validateForm(
			choiceForm([{ $type: 'select', id: 'size', name: 'size', label: 'Size', options: { $from: 'sizes' } }]),
		);
		const runtime = createFormRuntime({
			engine: choiceEngine,
			config: sizes,
			host: { focus: vi.fn() },
			defaults: { animal: 'dog', size: 3 },
		});
		expect(runtime.container.getValue('size')).toBe(3);
	});

	test('gives no forms/constraint-value to a constraint on a value its list may hold', () => {
		const result = choiceEngine.safeValidateForm(
			choiceForm([
				breed,
				{
					$type: 'input',
					name: 'note',
					constraints: [{ $type: 'show', field: 'breed', operator: 'equals', value: 'x' }],
				},
			]),
		);
		expect(result.success).toBe(true);
	});

	test('still gives it to a constraint on a value a literal list can never hold', () => {
		const result = choiceEngine.safeValidateForm({
			id: 'f',
			steps: [
				{
					id: 's',
					title: 'S',
					elements: [
						animal,
						{
							$type: 'input',
							name: 'note',
							constraints: [{ $type: 'show', field: 'animal', operator: 'equals', value: 'x' }],
						},
					],
				},
			],
		});
		expect(result).toMatchObject({ success: false, issues: [{ code: 'forms/constraint-value' }] });
	});
});

describe('the JSON Schema of the form config for a choice element', () => {
	const json = generateFormConfigSchema(choiceEngine, target);
	const select = findByType(json, 'select') as {
		properties: { options: { anyOf?: unknown[]; default?: unknown } };
		required?: string[];
	};
	const accepted = compileDocument(json as unknown as SchemaObject, 'draft-2020-12');

	test('requires the options, as the list or a reference, with no default', () => {
		expect(select.properties.options.anyOf).toHaveLength(2);
		expect(JSON.stringify(select.properties.options.anyOf)).toContain('"$from"');
		expect(JSON.stringify(select.properties.options)).not.toContain('"default"');
		expect(select.required).toContain('options');
	});

	test('accepts a list and a reference, and refuses a document with no options', () => {
		expect(accepted(formWith({}))).toBe(false);
		expect(accepted(formWith({ options: [{ value: 'a', label: 'A' }] }))).toBe(true);
		expect(accepted(formWith({ options: { $from: 'breeds' } }))).toBe(true);
		expect(accepted(formWith({ options: 'nope' }))).toBe(false);
	});
});

describe('the JSON Schema of the form config without derivations', () => {
	const own = createFormEngine({ elements: choiceElements });
	const json = generateFormConfigSchema(own, target);
	const select = findByType(json, 'select') as { properties: { options: object }; required?: string[] };

	test('has no reference at the options, and requires them', () => {
		expect(JSON.stringify(select.properties.options)).not.toContain('"$from"');
		expect(JSON.stringify(select.properties.options)).not.toContain('"default"');
		expect(select.required).toContain('options');
	});
});

const formWith = (options: object) => choiceForm([{ $type: 'select', id: 'x', name: 'x', label: 'X', ...options }]);

function findByType(schema: unknown, $type: string): unknown {
	const stack: unknown[] = [schema];
	while (stack.length > 0) {
		const node = stack.pop();
		if (typeof node !== 'object' || node === null) continue;
		const record = node as Record<string, unknown>;
		const properties = record.properties as Record<string, { const?: unknown }> | undefined;
		if (properties?.$type?.const === $type) return node;
		stack.push(...Object.values(record));
	}
	return undefined;
}
