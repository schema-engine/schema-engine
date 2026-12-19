import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { FormActionTriggerOptions, FormActionTriggerSchema } from '@/actions/triggers';
import { SubmitActionRegistration } from '@/actions/plugins/form-submit.registration';
import { generateActionConfigSchema } from '@/json-schema';

const engine = createFormEngine({ actions: [SubmitActionRegistration] });

function validate(action: Record<string, unknown>) {
	return engine.safeValidateForm({
		id: 'contact',
		steps: [{ id: 'main', title: 'Main', elements: [] }],
		actions: [{ $type: 'submit', endpoint: '/api', ...action }],
	});
}

describe('the keys every action entry carries', () => {
	test('an entry names its id, and the trigger names a form dispatches', () => {
		expect(validate({ id: 'send', triggers: ['form_submit'], enabled: false }).success).toBe(true);
		expect(validate({}).success).toBe(false);
	});

	test.each(['step_submit', 'step_view'])('rejects the %s trigger, which no renderer dispatches', (trigger) => {
		const result = validate({ id: 'send', triggers: [trigger] });

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([['actions', 0, 'triggers', 0]]);
	});

	test('parses a trigger name to an item, so the entry holds one shape', () => {
		const result = validate({ id: 'send', triggers: ['form_submit', { trigger: 'form_submit_success' }] });

		if (!result.success) throw new Error('expected the form to validate');
		expect(result.data.actions?.[0]).toMatchObject({
			triggers: [{ trigger: 'form_submit' }, { trigger: 'form_submit_success' }],
		});
	});

	test.each([300, { wait: 300, maxWait: 900 }])('lets form_change take debounce as %j', (debounce) => {
		const result = validate({ id: 'save', triggers: [{ trigger: 'form_change', debounce }] });

		if (!result.success) throw new Error('expected the form to validate');
		expect(result.data.actions?.[0]).toMatchObject({ triggers: [{ trigger: 'form_change', debounce }] });
	});

	test.each(['field_focus', 'field_commit'])('lets %s take debounce, as form_change does', (trigger) => {
		const result = validate({ id: 'save', triggers: [{ trigger, debounce: { wait: 300, maxWait: 900 } }] });

		if (!result.success) throw new Error('expected the form to validate');
		expect(result.data.actions?.[0]).toMatchObject({
			triggers: [{ trigger, debounce: { wait: 300, maxWait: 900 } }],
		});
	});

	test.each(['field_focus', 'field_commit'])('lets %s take fields beside its debounce', (trigger) => {
		const item = { trigger, debounce: 300, fields: ['email', 'contacts.*.email'] };
		const result = validate({ id: 'save', triggers: [item] });

		if (!result.success) throw new Error('expected the form to validate');
		expect(result.data.actions?.[0]).toMatchObject({ triggers: [item] });
	});

	test('lets form_change take fields beside its debounce', () => {
		const item = { trigger: 'form_change', debounce: 300, fields: ['email'] };
		const result = validate({ id: 'save', triggers: [item] });

		if (!result.success) throw new Error('expected the form to validate');
		expect(result.data.actions?.[0]).toMatchObject({ triggers: [item] });
	});

	test.each(['any', 'valid', 'invalid'])('lets field_commit take validity %s', (validity) => {
		const result = validate({ id: 'save', triggers: [{ trigger: 'field_commit', validity }] });

		if (!result.success) throw new Error('expected the form to validate');
		expect(result.data.actions?.[0]).toMatchObject({ triggers: [{ trigger: 'field_commit', validity }] });
	});

	test.each([
		[{ trigger: 'field_commit', validity: 'maybe' }, 'validity'],
		[{ trigger: 'field_focus', validity: 'valid' }, 'validity'],
		[{ trigger: 'form_change', validity: 'valid' }, 'validity'],
		[{ trigger: 'field_commit', fields: [] }, 'fields'],
		[{ trigger: 'field_commit', fields: ['contacts..email'] }, 'fields'],
		[{ trigger: 'field_focus', fields: ['.email'] }, 'fields'],
		[{ trigger: 'form_change', fields: 'email' }, 'fields'],
		[{ trigger: 'form_submit', fields: ['email'] }, 'fields'],
	])('refuses %j, at the option %s', (item, option) => {
		const result = validate({ id: 'save', triggers: [item] });

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path?.slice(0, 5))).toEqual([['actions', 0, 'triggers', 0, option]]);
	});

	test('refuses a debounce that is not a delay, at the option', () => {
		const result = validate({ id: 'save', triggers: [{ trigger: 'form_change', debounce: -5 }] });

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([['actions', 0, 'triggers', 0, 'debounce']]);
	});

	test('refuses a debounce in a group, whose members share one cancellation', () => {
		const result = engine.safeValidateForm({
			id: 'contact',
			steps: [{ id: 'main', title: 'Main', elements: [] }],
			actions: [
				[
					{ $type: 'submit', endpoint: '/api', id: 'a', triggers: [{ trigger: 'form_change', debounce: 5 }] },
					{ $type: 'submit', endpoint: '/api', id: 'b', triggers: ['form_change'] },
				],
			],
		});

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([['actions', 0, 0, 'triggers', 0, 'debounce']]);
	});

	test('refuses an option the trigger does not take, at the option', () => {
		const result = validate({ id: 'send', triggers: ['form_change', { trigger: 'form_submit', debounce: 500 }] });

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([['actions', 0, 'triggers', 1, 'debounce']]);
	});

	test('refuses an unknown trigger written as an item, at its name', () => {
		const result = validate({ id: 'send', triggers: [{ trigger: 'step_view' }] });

		expect(result.success).toBe(false);
		if (result.success) return;
		expect(result.issues.map((issue) => issue.path)).toEqual([['actions', 0, 'triggers', 0, 'trigger']]);
	});

	test('checks the default triggers of a registration like authored ones, when the entry has none', () => {
		const careless = createFormEngine({
			actions: [
				{
					...SubmitActionRegistration,
					metadata: {
						...SubmitActionRegistration.metadata,
						defaultTriggers: [{ trigger: 'form_submit', debounce: 500 }],
					},
				},
			],
		});
		const check = (action: Record<string, unknown>) =>
			careless.safeValidateForm({
				id: 'contact',
				steps: [{ id: 'main', title: 'Main', elements: [] }],
				actions: [{ $type: 'submit', endpoint: '/api', id: 'send', ...action }],
			});

		expect(check({}).success).toBe(false);
		expect(check({ triggers: ['form_submit'] }).success).toBe(true);
	});

	test('gives the parsed entry its default triggers and no enabled when the author left them out', () => {
		const result = validate({ id: 'send' });

		if (!result.success) throw new Error('expected the form to validate');
		expect(result.data.actions?.[0]).toEqual({
			id: 'send',
			$type: 'submit',
			endpoint: '/api',
			method: 'POST',
			triggers: [{ trigger: 'form_submit' }],
		});
	});

	test('lists them in the JSON Schema of the action, beside its own arguments', () => {
		const document = generateActionConfigSchema(engine, 'submit') as unknown as {
			$defs: Record<string, { properties: Record<string, { const?: string; description?: string }> }>;
		};
		const { properties } = document.$defs['action:submit'];

		expect(Object.keys(properties)).toEqual(
			expect.arrayContaining(['$type', 'enabled', 'endpoint', 'id', 'method', 'triggers']),
		);
		expect(properties.$type.const).toBe('submit');
		expect(properties.enabled.description).toBe('Whether this action runs. Defaults to true.');
	});
});

describe('the JSON Schema of the trigger items', () => {
	type Items = {
		anyOf: Array<{
			enum?: string[];
			type?: string;
			properties?: Record<string, { const?: string }>;
			additionalProperties?: boolean;
		}>;
	};

	function items(): Items {
		const document = generateActionConfigSchema(engine, 'submit') as unknown as {
			$defs: Record<string, { properties: { triggers: { items: Items } } }>;
		};
		return document.$defs['action:submit'].properties.triggers.items;
	}

	test('lists each trigger name, and one object per trigger with its name as a constant', () => {
		const { anyOf } = items();
		const names = FormActionTriggerSchema.options;

		expect(anyOf[0].enum).toEqual(names);
		expect(anyOf.slice(1).map((item) => item.properties?.trigger?.const)).toEqual(names);
		expect(anyOf.slice(1).every((item) => item.type === 'object')).toBe(true);
	});

	test('refuses an option the trigger does not take, as validateForm does', () => {
		expect(
			items()
				.anyOf.slice(1)
				.map((item) => item.additionalProperties),
		).toEqual(FormActionTriggerSchema.options.map(() => false));
	});

	test('lists the options of a trigger beside its name, and none for a trigger that takes none', () => {
		const objects = items().anyOf.slice(1);

		expect(objects.map((item) => Object.keys(item.properties ?? {}))).toEqual(
			FormActionTriggerSchema.options.map((trigger) => [
				'trigger',
				...Object.keys(FormActionTriggerOptions[trigger]?.shape ?? {}),
			]),
		);
	});
});
