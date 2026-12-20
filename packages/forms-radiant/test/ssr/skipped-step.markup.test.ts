import { expect, test } from 'vitest';
import { renderToString } from '@ecopages/jsx/server';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import { withRadiantServerCustomElementRenderBridge } from '@ecopages/radiant/server/radiant-element-ssr';
import { FormInstance } from '@/components/form-instance';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';
import { CardRecipe, WizardRecipe } from '@/recipes';

const engine = createFormEngine({ elements: schemaFormRegistrations, recipes: [WizardRecipe, CardRecipe] });

const config = engine.validateForm({
	id: 'survey',
	view: { $type: 'wizard' },
	steps: [
		{ id: 'experience', title: 'Experience', elements: [{ $type: 'input', id: 'rating', name: 'rating' }] },
		{
			id: 'problem',
			title: 'Problem',
			constraints: [{ field: 'rating', operator: 'equals', value: 'poor', $type: 'show' }],
			elements: [
				{ $type: 'input', id: 'reason', name: 'reason' },
				{
					$type: 'input',
					id: 'details',
					name: 'details',
					constraints: [{ field: 'reason', operator: 'equals', value: 'other', $type: 'show' }],
				},
			],
		},
	],
});

test('a step the values skip still has its fields in the markup, so the step is not empty when it opens', () => {
	const html = renderToString(jsx(FormInstance, { config, engine }));

	expect(html).toContain('name="reason"');
	expect(html).toMatch(/<se-form-step[^>]*hidden[^>]*data-se-step="problem"/);
});

test('a field of that step with a constraint of its own is rendered hidden, not left out', () => {
	const html = renderToString(jsx(FormInstance, { config, engine }));

	expect(html).toMatch(/<se-constraint[^>]*data-se-constraint-field="details"[^>]*hidden/);
	expect(html).toContain('name="details"');
});

test('a skipped step is hidden at its host when the form is on one page, and the steps around it are not', () => {
	const form = engine.validateForm({
		id: 'survey',
		view: { $type: 'card' },
		steps: [
			{ id: 'experience', title: 'Experience', elements: [{ $type: 'input', id: 'rating', name: 'rating' }] },
			{
				id: 'problem',
				title: 'Problem',
				constraints: [{ field: 'rating', operator: 'equals', value: 'poor', $type: 'show' }],
				elements: [{ $type: 'input', id: 'reason', name: 'reason' }],
			},
			{ id: 'thanks', title: 'Thanks', elements: [{ $type: 'input', id: 'note', name: 'note' }] },
		],
	});

	const html = renderToString(jsx(FormInstance, { config: form, engine }));
	const hosts = [...html.matchAll(/<se-form-step\b[^>]*>/g)].map((match) => match[0]);

	expect(hosts).toHaveLength(3);
	expect(hosts.map((host) => /\bhidden\b/.test(host))).toEqual([false, true, false]);
	expect(html).toContain('name="reason"');
});

test('the server renders the step state a step that starts skipped gives the client: its header and its hidden host', () => {
	const form = engine.validateForm({
		id: 'survey',
		title: 'Survey',
		view: { $type: 'card' },
		steps: [
			{ id: 'basics', title: 'Basics', elements: [{ $type: 'input', id: 'rating', name: 'rating' }] },
			{
				id: 'follow-up',
				title: 'Follow-up',
				constraints: [{ field: 'rating', operator: 'equals', value: 'poor', $type: 'show' }],
				elements: [{ $type: 'input', id: 'reason', name: 'reason' }],
			},
		],
	});

	const html = withRadiantServerCustomElementRenderBridge(() =>
		renderToString(jsx(FormInstance, { config: form, engine }), { mode: 'hydrate' }),
	);
	const header = /<se-step-header[\s\S]*?<\/se-step-header>/.exec(html)?.[0] ?? '';
	const hosts = [...html.matchAll(/<se-form-step\b[^>]*>/g)].map((match) => match[0]);

	expect(header).toMatch(/>Basics</);
	expect(header).not.toMatch(/>Survey</);
	expect(hosts.map((host) => /\bhidden\b/.test(host))).toEqual([false, true]);
});
