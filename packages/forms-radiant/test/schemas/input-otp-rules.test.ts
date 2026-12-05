import { expect, test } from 'vitest';
import { createDefaultValidationRegistry, createDebounceScope, validateFormValues } from '@schema-engine/forms';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
const code = { $type: 'input-otp', id: 'code', name: 'code', label: 'Code', length: 6 };

async function errorFor(element: Record<string, unknown>, value = '123') {
	const config = engine.validateForm({ id: 'otp-form', steps: [{ id: 'main', title: 'Main', elements: [element] }] });
	const { issues } = await validateFormValues({
		steps: config.steps,
		values: { code: value },
		registry: createDefaultValidationRegistry(),
		debounceScope: createDebounceScope(),
	});
	return issues.code?.[0];
}

test('headless validation rejects an incomplete code, for the issue formatter to word, and accepts an empty or complete one', async () => {
	expect(await errorFor(code)).toEqual({
		type: 'minLength',
		ruleId: 'complete-code',
		params: { minLength: 6 },
		severity: 'error',
	});
	expect(await errorFor(code, '')).toBeUndefined();
	expect(await errorFor(code, '123456')).toBeUndefined();
});

test('the incomplete-code message is configurable and an authored length rule replaces the default', async () => {
	expect((await errorFor({ ...code, incompleteMessage: 'Finish the code' }))?.message).toBe('Finish the code');
	expect(
		await errorFor({ ...code, rules: [{ $type: 'minLength', value: 2, message: 'Too short' }] }),
	).toBeUndefined();
});
