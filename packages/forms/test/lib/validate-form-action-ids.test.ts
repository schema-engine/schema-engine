import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { formSubmitPlugin } from '@/actions';
import { defineFormRecipe } from '@/recipes/define-form-recipe';
import { cardSpec, wizardSpec } from '@/recipes/built-in-specs';

const engine = createFormEngine({
	actions: [formSubmitPlugin()],
	recipes: [defineFormRecipe(cardSpec, { shell: null, slots: {} }), defineFormRecipe(wizardSpec, { slots: {} })],
});

const submit = (id: string) => ({ id, $type: 'submit', endpoint: `/${id}` });
const step = (id: string, actions?: unknown[]) => ({ id, title: id, elements: [], ...(actions ? { actions } : {}) });

const issuesOf = (config: Record<string, unknown>) => {
	const result = engine.safeValidateForm({ id: 'f', ...config });
	return result.success ? [] : result.issues;
};

describe('action ids of a form', () => {
	test('an id used in the form actions and in a step is refused at the step entry, naming the first', () => {
		expect(issuesOf({ actions: [submit('save')], steps: [step('a', [submit('other'), submit('save')])] })).toEqual([
			{
				path: ['steps', 0, 'actions', 1, 'id'],
				message: "Action id 'save' is already used at actions[0].id: it must be unique.",
				code: 'registry/duplicate-identity',
				params: { received: 'save' },
			},
		]);
	});

	test('the same id on two steps that never run together is allowed', () => {
		expect(issuesOf({ steps: [step('a', [submit('notify')]), step('b', [[submit('notify')]])] })).toEqual([]);
	});

	test('a repeat inside one step, or inside the form list, is refused once', () => {
		const inStep = issuesOf({ steps: [step('a', [submit('x'), [submit('y'), submit('x')]])] });
		expect(inStep.map(({ path }) => path)).toEqual([['steps', 0, 'actions', 1, 1, 'id']]);
		expect(inStep[0]?.message).toContain('steps[0].actions[0].id');
		const inForm = issuesOf({ actions: [submit('x'), submit('x')], steps: [step('a')] });
		expect(inForm.map(({ path }) => path)).toEqual([['actions', 1, 'id']]);
	});

	test('an id of the form list repeated by two steps is refused at each step', () => {
		const issues = issuesOf({
			actions: [submit('save')],
			steps: [step('a', [submit('save')]), step('b', [submit('save')])],
		});
		expect(issues.map(({ path }) => path)).toEqual([
			['steps', 0, 'actions', 0, 'id'],
			['steps', 1, 'actions', 0, 'id'],
		]);
	});

	test('the form list is checked even when it has another issue', () => {
		const issues = issuesOf({
			actions: [{ id: 'save', $type: 'nope' }],
			steps: [step('a', [submit('save')])],
		});
		expect(issues.map(({ code, path }) => [code, path])).toEqual([
			['registry/duplicate-identity', ['steps', 0, 'actions', 0, 'id']],
			['registry/unregistered-type', ['actions', 0, '$type']],
		]);
	});

	test('two steps with one id keep their issue at the second step, through the same check', () => {
		expect(issuesOf({ steps: [step('details'), step('details')] })).toEqual([
			{
				path: ['steps', 1, 'id'],
				message: "Step id 'details' is already used at steps[0].id: it must be unique.",
				code: 'forms/duplicate-step-id',
				params: { id: 'details' },
			},
		]);
	});

	test('on one page every step runs together, so the same id on two steps is refused there only', () => {
		const steps = [step('a', [submit('notify')]), step('b', [submit('notify')])];
		expect(issuesOf({ view: { $type: 'wizard' }, steps })).toEqual([]);
		const onePage = issuesOf({ view: { $type: 'card' }, steps });
		expect(onePage.map(({ code, path }) => [code, path])).toEqual([
			['registry/duplicate-identity', ['steps', 1, 'actions', 0, 'id']],
		]);
		expect(onePage[0]?.message).toContain('steps[0].actions[0].id');
	});
});
