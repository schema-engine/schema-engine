import { expect, test } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { DateElementRegistration } from '@/components/schema-engine/forms/inputs/form-date.registration';
import { generateFormConfigSchema } from '@schema-engine/forms/json-schema';

const engine = createFormEngine({ elements: [DateElementRegistration] });

const rulesOf = (element: Record<string, unknown>) =>
	engine.validateForm({
		id: 'form',
		steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'date', name: 'day', ...element }] }],
	}).steps[0]?.elements[0]?.rules;

test('a date derives its date rule, which an authored date rule takes the place of', () => {
	expect(rulesOf({})).toEqual([{ $type: 'date' }]);
	expect(rulesOf({ rules: [{ $type: 'date', message: 'Pick a day' }] })).toEqual([
		{ $type: 'date', message: 'Pick a day' },
	]);
	expect(rulesOf({ rules: [{ $type: 'required' }] })).toEqual([{ $type: 'required' }, { $type: 'date' }]);
});

test('a date schema pipes no transform, so the output side of the config has a JSON Schema', () => {
	expect(() => generateFormConfigSchema(engine, { io: 'output' })).not.toThrow();
});
