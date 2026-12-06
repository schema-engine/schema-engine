import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { validateFormValues } from '@/engine/value-validation';
import { createDebounceScope } from '@/lib/debounce';
import { PhoneInputElementContract } from '@/default-elements';
import { PhoneRuleSchema, type PhoneRule, type ValidationRegistration } from '@/schemas/validation';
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
		const { outcome } = await container.submit();
		const error = container.getSnapshot().errors.phone;
		return { outcome, issues: (error?.all ?? []).map(({ type, message }) => ({ type, message })) };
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
		expect(await inContainer('+15555551234')).toEqual({ outcome: 'passed', issues: [] });
	});

	test('passes an optional phone-input left empty', async () => {
		const { onServer, inContainer } = setup({});
		for (const empty of ['', undefined]) {
			expect(await onServer(empty)).toEqual([]);
			expect(await inContainer(empty)).toEqual({ outcome: 'passed', issues: [] });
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
		expect(await inContainer('local 0')).toEqual({ outcome: 'passed', issues: [] });
	});
});
