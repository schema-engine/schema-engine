import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { validateFormValues } from '@/engine/value-validation';
import { createDebounceScope } from '@/lib/debounce';
import { PhoneInputElementContract } from '@/default-elements';
import {
	createDefaultValidationRegistry,
	createValidationContext,
	PhoneRuleSchema,
	type PhoneRule,
	type ValidationRegistration,
} from '@/schemas/validation';
import { createFormStateContainer } from '@/state-container/create-form-state-container';

const phoneInput = { ...PhoneInputElementContract, render: () => null };

/** A host's `phone` rule, registered as the copy-in widgets register theirs: it accepts only numbers that end in `0`. */
const hostPhone: ValidationRegistration<PhoneRule> = {
	$type: 'phone',
	schema: PhoneRuleSchema,
	metadata: { name: 'Phone', description: 'The text is a complete phone number.' },
	category: 'string',
	handler: (rule) => z.string().check(z.refine((value) => value.endsWith('0'), rule.message)),
	message: () => 'host',
	defaultFor: ['phone-input'],
};

/** The issues a `phone` field with `element`'s keys gets for one value, on the server and in the form state container. */
function setup(element: Record<string, unknown>, validations: ValidationRegistration<PhoneRule>[] = []) {
	const engine = createFormEngine({ elements: [phoneInput], validations });
	const config = engine.validateForm({
		id: 'f',
		steps: [{ id: 's', title: 'S', elements: [{ $type: 'phone-input', name: 'phone', ...element }] }],
	});
	const onServer = async (phone: unknown) => {
		const outcome = await validateFormValues({
			steps: config.steps,
			values: phone === undefined ? {} : { phone },
			registry: engine.validations,
			debounceScope: createDebounceScope(),
		});
		return (outcome.issues.phone ?? []).map(({ type, message }) => ({ type, message }));
	};
	const inContainer = async (phone: unknown) => {
		const container = createFormStateContainer({ config, registry: engine.validations });
		if (phone !== undefined) container.setValue('phone', phone);
		const result = await container.submit();
		const error = container.getSnapshot().errors.phone;
		return {
			outcome: result.outcome,
			issues: (error?.all ?? []).map(({ type, message }) => ({ type, message })),
			submitted: result.outcome === 'passed' ? result.values.phone : undefined,
		};
	};
	return { onServer, inContainer };
}

describe('the default phone rule of phone-input', () => {
	test('refuses a value that is not E.164 on a phone-input without rules', async () => {
		const { onServer, inContainer } = setup({});
		const refused = [{ type: 'phone', message: undefined }];
		expect(await onServer('555 1234')).toEqual(refused);
		expect(await inContainer('555 1234')).toEqual({ outcome: 'invalid', issues: refused });
		expect(await onServer('+15555551234')).toEqual([]);
		expect(await inContainer('+15555551234')).toMatchObject({ outcome: 'passed', issues: [] });
	});

	test('ignores spaces, dashes, dots and brackets, and submits the number as typed', async () => {
		const { onServer, inContainer } = setup({});
		for (const typed of ['+49 30 1234567', '+49-30-1234567', '+49 (30) 1234567', '+49.30.123.4567']) {
			expect(await onServer(typed)).toEqual([]);
			expect(await inContainer(typed)).toEqual({ outcome: 'passed', issues: [], submitted: typed });
		}
	});

	test('still refuses what E.164 refuses once the separators are gone', async () => {
		const { onServer, inContainer } = setup({});
		const refused = [{ type: 'phone', message: undefined }];
		for (const typed of [
			'49 30 1234567',
			'+49 30 123456a',
			'+1 23 45',
			'+1 234 567 890 123 456',
			'+0 30 1234567',
		]) {
			expect(await onServer(typed)).toEqual(refused);
			expect(await inContainer(typed)).toEqual({ outcome: 'invalid', issues: refused });
		}
	});

	test("an authored phone rule and its schema's JSON Schema pattern accept the same numbers", async () => {
		const { onServer } = setup({ rules: [{ $type: 'phone' }] });
		const schema = createDefaultValidationRegistry().createSchema({ $type: 'phone' }, createValidationContext());
		const { pattern } = z.toJSONSchema(schema) as { pattern?: string };
		if (pattern === undefined) throw new Error('Expected the phone rule to export a pattern');
		for (const [typed, passes] of [
			['+49 (30) 123-4567', true],
			['+49.30.1234567', true],
			['49 30 1234567', false],
			['+1 23 45', false],
		] as const) {
			expect(await onServer(typed)).toEqual(passes ? [] : [{ type: 'phone', message: undefined }]);
			expect(new RegExp(pattern, 'u').test(typed)).toBe(passes);
		}
	});

	test('passes an optional phone-input left empty', async () => {
		const { onServer, inContainer } = setup({});
		for (const empty of ['', undefined]) {
			expect(await onServer(empty)).toEqual([]);
			expect(await inContainer(empty)).toMatchObject({ outcome: 'passed', issues: [] });
		}
	});

	test('reports once when the element names a phone rule of its own', async () => {
		const { onServer, inContainer } = setup({ rules: [{ $type: 'phone', message: 'Use +country code' }] });
		const refused = [{ type: 'phone', message: 'Use +country code' }];
		expect(await onServer('555 1234')).toEqual(refused);
		expect(await inContainer('555 1234')).toEqual({ outcome: 'invalid', issues: refused });
	});

	test("runs a host's phone registration in place of the core one", async () => {
		const { onServer, inContainer } = setup({}, [hostPhone]);
		const refused = [{ type: 'phone', message: 'host' }];
		expect(await onServer('+15555551231')).toEqual(refused);
		expect(await inContainer('+15555551231')).toEqual({ outcome: 'invalid', issues: refused });
		expect(await onServer('local 0')).toEqual([]);
		expect(await inContainer('local 0')).toEqual({ outcome: 'passed', issues: [], submitted: 'local 0' });
	});
});
