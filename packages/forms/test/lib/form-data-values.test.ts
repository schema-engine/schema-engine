import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineDerivation } from '@/derivations/define-derivation';
import { validateFormValues } from '@/engine/value-validation';
import { defaultElementContracts } from '@/default-elements';
import { createDebounceScope } from '@/lib/debounce';
import { formDataEntries } from '@/lib/form-data-entries';
import { formDataValues } from '@/lib/form-data-values';
import { createFormRuntime } from '@/runtime';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { animal, choiceElements, choiceEngine, choiceForm } from '../bindable/options';

const when = defineInput({
	$type: 'when',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('when') }),
	metadata: { name: 'When', category: 'input' },
	value: () => z.date(),
	render: () => null,
});

const engine = createFormEngine({
	elements: [...defaultElementContracts.all().map((contract) => ({ ...contract, render: () => null })), when],
});

const options = [
	{ value: 'news', label: 'News' },
	{ value: 2, label: 'Two' },
	{ value: 'sales', label: 'Sales' },
];

const config = engine.validateForm({
	id: 'native',
	payload: { source: 'landing', campaign: { id: 7 } },
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'name', name: 'name' },
				{ $type: 'textarea', id: 'bio', name: 'bio' },
				{ $type: 'input', id: 'street', name: 'address.street' },
				{ $type: 'number', id: 'age', name: 'age' },
				{ $type: 'slider', id: 'volume', name: 'volume' },
				{ $type: 'checkbox', id: 'newsletter', name: 'newsletter' },
				{ $type: 'switch', id: 'dark', name: 'dark' },
				{ $type: 'select', id: 'topic', name: 'topic', options },
				{ $type: 'select', id: 'topics', name: 'topics', multiple: true, options },
				{ $type: 'combobox', id: 'team', name: 'team', options },
				{ $type: 'radio', id: 'channel', name: 'channel', options },
				{ $type: 'checkbox-group', id: 'tags', name: 'tags', options },
				{ $type: 'drop-zone', id: 'files', name: 'files' },
				{ $type: 'masked-input', id: 'code', name: 'code', mask: '000' },
				{ $type: 'input-otp', id: 'otp', name: 'otp', length: 4 },
				{
					$type: 'fieldSet',
					id: 'prefs',
					name: 'prefs',
					elements: [
						{ $type: 'checkbox', id: 'email', name: 'email' },
						{ $type: 'number', id: 'limit', name: 'limit' },
					],
				},
				{
					$type: 'arrayElements',
					id: 'contacts',
					name: 'contacts',
					elements: [
						{ $type: 'input', id: 'contact-email', name: 'email' },
						{ $type: 'number', id: 'contact-age', name: 'age' },
						{ $type: 'checkbox', id: 'contact-primary', name: 'primary' },
						{ $type: 'select', id: 'contact-topics', name: 'topics', multiple: true, options },
					],
				},
				{
					$type: 'arrayElements',
					id: 'scores',
					name: 'scores',
					elements: [{ $type: 'number', id: 'score', name: 'score' }],
				},
				{ $type: 'when', id: 'when', name: 'when' },
			],
		},
	],
});

const decode = (values: Record<string, unknown>) => formDataValues(engine, config, formDataEntries(values));

describe('the values formDataEntries writes come back', () => {
	const file = new File(['a'], 'a.txt', { type: 'text/plain' });
	const cases: Array<[string, Record<string, unknown>]> = [
		[
			'every kind of field, filled',
			{
				name: 'Ada',
				bio: 'Line one\nLine two',
				address: { street: 'Main 1' },
				age: 36,
				volume: 40,
				newsletter: true,
				dark: false,
				topic: 2,
				topics: ['news', 2],
				team: 'sales',
				channel: 'news',
				tags: [2, 'sales'],
				files: [file, file],
				code: '123',
				otp: '0042',
				prefs: { email: true, limit: 2.5 },
				contacts: [
					{ email: 'a@x.co', age: -1, primary: true, topics: [2] },
					{ email: 'b@x.co', age: 0, primary: false, topics: ['news', 'sales'] },
				],
				scores: [1, 0.5, 1e21],
				source: 'landing',
				campaign: { id: 7 },
			},
		],
		[
			'empty text, an empty number and an empty choice',
			{
				name: '',
				age: '',
				topic: '',
				newsletter: false,
				dark: false,
				prefs: { email: false, limit: '' },
				source: 'landing',
				campaign: { id: 7 },
			},
		],
		[
			'a form with nothing sent',
			{ newsletter: false, dark: false, prefs: { email: false }, source: 'landing', campaign: { id: 7 } },
		],
	];

	test.each(cases)('%s', (_name, values) => {
		expect(decode(values)).toEqual({ success: true, values });
	});

	test('a value schema with no JSON Schema of its own receives the text as it was sent', () => {
		const result = decode({ when: new Date('2026-01-02T03:04:05.000Z') });
		expect(result.values).toMatchObject({ when: '2026-01-02T03:04:05.000Z' });
	});

	test('names no field declares are ignored, and the payload is the config one', () => {
		const result = formDataValues(engine, config, [
			['name', 'Ada'],
			['_csrf', 'token'],
			['source', 'forged'],
			['address.city', 'Nowhere'],
		]);
		expect(result).toEqual({
			success: true,
			values: {
				name: 'Ada',
				newsletter: false,
				dark: false,
				prefs: { email: false },
				source: 'landing',
				campaign: { id: 7 },
			},
		});
	});

	test('an undeclared name never adds a row or fills a gap', () => {
		const result = formDataValues(engine, config, [
			['contacts.0.email', 'ada@example.com'],
			['contacts.2.email', 'grace@example.com'],
			['contacts.4.nickname', 'Lin'],
		]);
		expect(result.success).toBe(true);
		expect(result.values.contacts).toEqual([
			{ email: 'ada@example.com', primary: false },
			{},
			{ email: 'grace@example.com', primary: false },
		]);
	});

	test('reports an indexed list with too many gaps and keeps other fields', () => {
		const result = formDataValues(engine, config, [
			['name', 'Ada'],
			['contacts.1001.email', 'ada@example.com'],
		]);
		expect(result).toMatchObject({
			success: false,
			issues: { contacts: [{ type: 'valueMismatch', params: { expected: 'row index' } }] },
			values: { name: 'Ada' },
		});
		expect(result.values).not.toHaveProperty('contacts');
	});

	test('reads a FormData', () => {
		const formData = new FormData();
		formData.append('age', '12');
		formData.append('files', file);
		expect(formDataValues(engine, config, formData).values).toMatchObject({ age: 12, files: [file] });
	});
});

describe('a text that is not its field value', () => {
	test.each([
		['age', 'abc', 'number'],
		['age', '0x10', 'number'],
		['age', '1e309', 'number'],
		['age', ' ', 'number'],
		['newsletter', 'yes', 'on'],
		['topic', 'sports', 'option'],
		['topics', 'sports', 'option'],
		['contacts.1.age', 'ten', 'number'],
	])('%s=%s is an issue at that path', (name, text, expected) => {
		const result = formDataValues(engine, config, [
			['name', 'Ada'],
			[name, text],
		]);

		expect(result).toMatchObject({
			success: false,
			values: { name: 'Ada' },
			issues: { [name]: [{ type: 'valueMismatch', params: { expected } }] },
		});
		expect(Object.keys(result.success ? {} : result.issues)).toEqual([name]);
	});

	test('two entries for a field of one value, and a file for text, are issues', () => {
		const result = formDataValues(engine, config, [
			['age', '1'],
			['age', '2'],
			['name', new Blob(['x'])],
		]);

		expect(result.success ? {} : result.issues).toEqual({
			age: [{ type: 'valueMismatch', params: { expected: 'one value' } }],
			name: [{ type: 'valueMismatch', params: { expected: 'text' } }],
		});
		expect(result.values).not.toHaveProperty('age');
		expect(result.values).not.toHaveProperty('name');
	});
});

const ruled = engine.validateForm({
	id: 'ruled',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'email', name: 'email', rules: [{ $type: 'required' }, { $type: 'email' }] },
				{ $type: 'number', id: 'age', name: 'age', min: 18 },
				{ $type: 'checkbox', id: 'terms', name: 'terms', rules: [{ $type: 'required' }] },
				{ $type: 'select', id: 'topics', name: 'topics', multiple: true, options },
			],
		},
	],
});

const check = async (values: Record<string, unknown>) => ({
	schema: 'issues' in engine.submissionSchema(ruled)['~standard'].validate(values) ? 'refused' : 'passed',
	validation: (
		await validateFormValues({
			steps: ruled.steps,
			values,
			registry: engine.validations,
			debounceScope: createDebounceScope(),
		})
	).issues,
});

test('decoded values pass validateFormValues and the submission schema as the values of onSubmit do', async () => {
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({ engine, config: ruled, host: { focus: vi.fn() }, onSubmit });
	runtime.mount();
	runtime.container.setValue('email', 'ada@example.com');
	runtime.container.setValue('age', 36);
	runtime.container.setValue('terms', true);
	runtime.container.setValue('topics', [2, 'news']);

	expect(await runtime.submit()).toBe('submitted');
	const submitted = onSubmit.mock.calls[0]?.[0] as Record<string, unknown>;
	const decoded = formDataValues(engine, ruled, formDataEntries(submitted));

	expect(decoded).toEqual({ success: true, values: submitted });
	expect(await check(decoded.values)).toEqual({ schema: 'passed', validation: {} });
});

test('decoded values fail validateFormValues and the submission schema where the values they came from fail', async () => {
	const refused = { email: 'not-an-email', age: 12, terms: false, topics: [2] };
	const decoded = formDataValues(engine, ruled, formDataEntries(refused));
	if (!decoded.success) throw new Error('Expected the values to decode');

	const outcome = await check(decoded.values);
	expect(outcome).toEqual(await check(refused));
	expect(outcome.schema).toBe('refused');
	expect(Object.keys(outcome.validation).toSorted()).toEqual(['age', 'email', 'terms']);
});

const boundForm = () =>
	choiceEngine.validateForm(
		choiceForm([
			{ $type: 'select', id: 'size', name: 'size', label: 'Size', options: { $from: 'sizes' } },
			{ $type: 'checkbox-group', id: 'sizes', name: 'sizes', label: 'Sizes', options: { $from: 'sizes' } },
			{ $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } },
		]),
	);

describe('formDataValues for a field whose options are bound to a derivation', () => {
	const post = (entries: [string, string][]) => formDataValues(choiceEngine, boundForm(), entries);

	test('reads a number the derivation declares for its options as a number, in one value and in a list', () => {
		expect(
			post([
				['size', '3'],
				['sizes', '3'],
				['sizes', '1'],
			]),
		).toMatchObject({
			success: true,
			values: { size: 3, sizes: [3, 1] },
		});
	});

	test('reads text the derivation declares as text, and a source that declares nothing as text', () => {
		expect(post([['breed', 'lab']])).toMatchObject({ success: true, values: { breed: 'lab' } });
		expect(formDataValues({ elements: choiceEngine.elements }, boundForm(), [['size', '3']])).toMatchObject({
			values: { size: '3' },
		});
	});

	test('refuses text that is no number where the derivation declares numbers', () => {
		expect(post([['size', 'big']])).toMatchObject({
			success: false,
			issues: { size: [{ type: 'valueMismatch', params: { expected: 'number' } }] },
		});
	});
});

describe('formDataValues reads what a derivation declares for its option values, without judging membership', () => {
	const option = <TValue extends z.ZodMiniType>(value: TValue) => z.strictObject({ value, label: z.string() });

	/** A post for one bound select whose derivation declares `output`, read at `path`. */
	const post = (output: z.ZodMiniType, sent: string[], path?: string) => {
		const listing = defineDerivation({
			$type: 'listing',
			metadata: { name: 'Listing' },
			schema: z.strictObject({}),
			input: z.strictObject({ animal: z.string() }),
			output,
			derive: () => undefined as never,
		});
		const own = createFormEngine({ elements: choiceElements, derivations: [listing] });
		const posted = own.validateForm({
			id: 'posted',
			derivations: [{ $type: 'listing', id: 'listing', inputs: { animal: 'animal' } }],
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [
						animal,
						{
							$type: 'select',
							id: 'size',
							name: 'size',
							label: 'Size',
							multiple: sent.length > 1,
							options: { $from: 'listing', ...(path === undefined ? {} : { path }) },
						},
					],
				},
			],
		});
		return formDataValues(
			own,
			posted,
			sent.map((entry): [string, string] => ['size', entry]),
		);
	};
	const read = (value: unknown) => ({ success: true, values: { size: value } });

	test('a number that is none of an enum is read as a number, for the check against the list to refuse', () => {
		expect(post(z.array(option(z.literal([1, 2]))), ['3'])).toMatchObject(read(3));
	});

	test('a text beside numbers is read as the text, and a number as the number', () => {
		const output = z.array(option(z.union([z.literal('later'), z.number()])));
		expect(post(output, ['later'])).toMatchObject(read('later'));
		expect(post(output, ['5'])).toMatchObject(read(5));
		expect(post(output, ['soon'])).toMatchObject(read('soon'));
		expect(post(z.array(option(z.union([z.literal('1'), z.number()]))), ['1'])).toMatchObject(read('1'));
		expect(post(z.array(option(z.union([z.string(), z.number()]))), ['5'])).toMatchObject(read('5'));
	});

	test('follows a path through a tuple and through the branches of a union', () => {
		const numbers = z.array(option(z.number()));
		expect(post(z.tuple([numbers, z.string()]), ['3'], '0')).toMatchObject(read(3));
		const branches = z.union([
			z.strictObject({ list: numbers }),
			z.strictObject({ list: numbers, more: z.string() }),
		]);
		expect(post(branches, ['3'], 'list')).toMatchObject(read(3));
		expect(post(z.array(z.union([option(z.number()), option(z.number())])), ['3'])).toMatchObject(read(3));
	});

	test('keeps the wire of the field when the output says nothing usable', () => {
		const dated = z.array(z.strictObject({ value: z.string(), label: z.string(), at: z.date() }));
		expect(post(dated, ['a', 'b'])).toMatchObject(read(['a', 'b']));
	});
});
