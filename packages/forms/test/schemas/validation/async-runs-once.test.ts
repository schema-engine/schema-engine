import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createDebounceScope } from '@/lib/debounce';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { runDerivation } from '@/testing/run-derivation';
import { defineInput } from '@/types';
import { anyValue } from '../../lib/any-value';
import { validateFieldValue } from '@/engine/value-validation';
import { markNormalizedElementConfig } from '@/lib/normalized-form-config';
import {
	createAsyncRuleHandler,
	type AsyncCheckAnswer,
	type AsyncRuleOptions,
} from '@/schemas/validation/async/handler';
import { REPORTED_PARAMS, ValidationUnavailable } from '@/schemas/validation/errors';
import type { ValidationRegistration } from '@/schemas/validation/types';
import { createValidationContext, createZodSchemaFromRules } from '@/schemas/validation/utils';
import { createValidationRegistry } from '@/schemas/validation/validation-registry';

const unhandled: unknown[] = [];
const record = (reason: unknown): void => void unhandled.push(reason);

beforeAll(() => void process.on('unhandledRejection', record));
afterEach(async () => {
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(unhandled.splice(0)).toEqual([]);
});
afterAll(() => void process.off('unhandledRejection', record));

const input = defineInput({
	value: anyValue,
	$type: 'input',
	schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
	metadata: { name: 'Input', category: 'input' },
	render: (_props: Record<string, unknown>) => null,
});

const rule = { $type: 'vat' };
const element = markNormalizedElementConfig({ $type: 'input', name: 'vat', rules: [rule] });

const setup = (
	category: ValidationRegistration['category'],
	check: () => Promise<AsyncCheckAnswer>,
	options: AsyncRuleOptions = {},
) => {
	const run = vi.fn(check);
	const registry = createValidationRegistry([
		{
			$type: 'vat',
			category,
			metadata: { name: 'VAT' },
			schema: z.looseObject({ $type: z.literal('vat') }),
			handler: createAsyncRuleHandler(run, options),
		},
	]);
	const debounceScope = createDebounceScope();
	const validate = (value: string) =>
		validateFieldValue({
			element,
			value,
			values: { vat: value },
			fieldPath: 'vat',
			registry,
			debounceScope,
		});
	return { run, registry, validate };
};

describe.each(['string', 'date', 'number', 'generic'] as const)('an async rule of the %s category', (category) => {
	test('is checked once, and a refusal keeps its params', async () => {
		const { run, validate } = setup(category, async () => ({ valid: false, params: { reason: 'r' } }));

		const result = await validate('a');

		expect(run).toHaveBeenCalledOnce();
		expect(result.issues).toEqual([{ type: 'vat', params: { reason: 'r' }, severity: 'error' }]);
	});

	test('is checked once when the service is unavailable and the rule blocks', async () => {
		const { run, validate } = setup(category, async () => {
			throw new ValidationUnavailable();
		});

		const result = await validate('a');

		expect(run).toHaveBeenCalledOnce();
		expect(result.failures).toMatchObject([{ reason: 'unavailable' }]);
	});

	test('is checked once when the service is unavailable and the rule lets the value pass', async () => {
		const { run, validate } = setup(
			category,
			async () => {
				throw new ValidationUnavailable();
			},
			{ onUnavailable: 'pass' },
		);

		const result = await validate('a');

		expect(run).toHaveBeenCalledOnce();
		expect(result).toEqual({ issues: [], failures: [], superseded: false });
	});

	test('reports an overtaken check as superseded and checks only the newer value', async () => {
		const { run, validate } = setup(category, async () => true, { debounce: 20 });

		const [older, newer] = await Promise.all([validate('a'), validate('ab')]);

		expect(older.superseded).toBe(true);
		expect(newer).toEqual({ issues: [], failures: [], superseded: false });
		expect(run).toHaveBeenCalledOnce();
	});

	test('parses asynchronously once, keeping the code and params of the issue', async () => {
		const { run, registry } = setup(category, async () => ({ valid: false, params: { reason: 'r' } }));

		const result = await createZodSchemaFromRules([rule], createValidationContext(), registry).safeParseAsync('a');

		expect(run).toHaveBeenCalledOnce();
		expect(result.error?.issues).toMatchObject([
			{ code: 'custom', path: [], params: { [REPORTED_PARAMS]: { reason: 'r' } } },
		]);
	});
});

describe('a synchronous format rule', () => {
	const registry = createValidationRegistry([
		{
			$type: 'nested',
			category: 'string',
			metadata: { name: 'Nested' },
			schema: z.looseObject({ $type: z.literal('nested') }),
			handler: () => z.object({ part: z.string().check(z.minLength(3)) }),
		},
	]);
	const schema = createZodSchemaFromRules([{ $type: 'nested' }], createValidationContext(), registry);

	test('still parses synchronously, keeping the code, path and limits of its issue', () => {
		const result = z.safeParse(schema, { part: 'a' });

		expect(result.error?.issues).toMatchObject([{ code: 'too_small', minimum: 3, path: ['part'] }]);
	});

	test('passes an empty value and keeps the value it was given', () => {
		const given = { part: 'abc', extra: true };

		expect(z.safeParse(schema, '')).toEqual({ success: true, data: '' });
		expect(z.safeParse(schema, given).data).toBe(given);
	});
});

const refineOnce = (answer: () => Promise<boolean>) => {
	const check = vi.fn(answer);
	return { check, schema: z.string().check(z.refine(check, { params: { reason: 'taken' } })) };
};

/** An engine and a form with one field whose value schema is `schema`. */
const elementWith = (schema: z.ZodMiniString) => {
	const handle = defineInput({
		value: () => schema,
		$type: 'handle',
		schema: z.looseObject({ $type: z.literal('handle'), name: z.string() }),
		metadata: { name: 'Handle', category: 'input' },
		render: (_props: Record<string, unknown>) => null,
	});
	const engine = createFormEngine({ elements: [handle] });
	const config = engine.validateForm({
		id: 'f',
		steps: [{ id: 's', title: 'S', elements: [{ $type: 'handle', name: 'handle' }] }],
	});
	return { engine, config };
};

describe('an asynchronous value schema of a Zod element', () => {
	const fieldOf = (schema: z.ZodMiniString) => {
		const { engine, config } = elementWith(schema);
		return validateFieldValue({
			element: config.steps[0].elements[0],
			value: 'ada',
			values: { handle: 'ada' },
			fieldPath: 'handle',
			registry: engine.validations,
			debounceScope: createDebounceScope(),
		});
	};

	test('runs once when a field is validated, and keeps the params of its refusal', async () => {
		const { check, schema } = refineOnce(async () => false);

		const result = await fieldOf(schema);

		expect(check).toHaveBeenCalledOnce();
		expect(result.issues).toEqual([{ type: 'valueMismatch', params: { reason: 'taken' }, severity: 'error' }]);
	});

	test('runs once when it rejects, and the rejection is the failure of the check', async () => {
		const { check, schema } = refineOnce(async () => {
			throw new Error('down');
		});

		const result = await fieldOf(schema);

		expect(check).toHaveBeenCalledOnce();
		expect(result.failures).toMatchObject([{ reason: 'error' }]);
	});

	test('runs once, with its rejection handled, in the submission schema, which must answer at once', () => {
		const { check, schema } = refineOnce(async () => {
			throw new Error('down');
		});
		const { engine, config } = elementWith(schema);

		expect(() => engine.submissionSchema(config)['~standard'].validate({ handle: 'ada' })).toThrow(
			'Async Standard Schema',
		);
		expect(check).toHaveBeenCalledOnce();
	});
});

describe('an asynchronous schema of the application or of a derivation', () => {
	test('of the application runs once per submission', async () => {
		const { check, schema } = refineOnce(async () => true);
		const engine = createFormEngine({ elements: [input] });
		const runtime = createFormRuntime({
			engine,
			config: engine.validateForm(
				{ id: 'f', steps: [{ id: 's', title: 'S', elements: [{ $type: 'input', name: 'handle' }] }] },
				{ values: z.looseObject({ handle: schema }) },
			),
			host: { focus: () => {} },
		});
		runtime.mount();
		runtime.container.setValue('handle', 'ada');

		await expect(runtime.submit()).resolves.toBe('submitted');

		expect(check).toHaveBeenCalledOnce();
	});

	test('of the config of an element runs once, and validateForm throws', () => {
		const { check, schema } = refineOnce(async () => {
			throw new Error('down');
		});
		const note = defineInput({
			value: anyValue,
			$type: 'note',
			schema: z.looseObject({ $type: z.literal('note'), name: z.string(), label: schema }),
			metadata: { name: 'Note', category: 'input' },
			render: (_props: Record<string, unknown>) => null,
		});
		const engine = createFormEngine({ elements: [note] });

		expect(() =>
			engine.validateForm({
				id: 'f',
				steps: [{ id: 's', title: 'S', elements: [{ $type: 'note', name: 'n', label: 'ada' }] }],
			}),
		).toThrow('Async Standard Schema');
		expect(check).toHaveBeenCalledOnce();
	});

	test.each(['input', 'output'] as const)('as the %s of a derivation runs once, and is an error', (side) => {
		const { check, schema } = refineOnce(async () => {
			throw new Error('down');
		});
		const derivation = defineDerivation({
			$type: 'echo',
			metadata: { name: 'Echo' },
			schema: z.strictObject({}),
			input: side === 'input' ? z.object({ word: schema }) : z.object({ word: z.string() }),
			output: side === 'output' ? schema : z.string(),
			derive: ({ inputs }) => (inputs as { word: string }).word,
		});

		const result = runDerivation(derivation, { config: {}, inputs: { word: 'ada' } });

		expect(result).toMatchObject({ status: 'error' });
		expect(check).toHaveBeenCalledOnce();
	});
});

describe('a rule whose schema transforms asynchronously', () => {
	test('runs once and is awaited by the wrapper of a format rule', async () => {
		const later = vi.fn(async (value: string, context: { issues: unknown[] }) => {
			await Promise.resolve();
			context.issues.push({ code: 'custom', input: value, message: 'refused later' });
			return value;
		});
		const registry = createValidationRegistry([
			{
				$type: 'later',
				category: 'string',
				metadata: { name: 'Later' },
				schema: z.looseObject({ $type: z.literal('later') }),
				handler: () => z.pipe(z.string(), z.transform(later as never)),
			},
		]);
		const schema = createZodSchemaFromRules([{ $type: 'later' }], createValidationContext(), registry);

		const result = await schema.safeParseAsync('a');

		expect(result.error?.issues).toMatchObject([{ message: 'refused later' }]);
		expect(later).toHaveBeenCalledOnce();
	});
});
