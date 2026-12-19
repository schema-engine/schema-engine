import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { toHydration } from '@/state-container/hydration';
import { age, yearsLeft } from './document-engine';
import { prefilled, startBound } from './bound-default-fixtures';
import { flush, spyOnWarnings } from './async-fixtures';

const { warn } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

/** A field the user has typed 20 into, whose derivation has since come to answer 20 too. */
const answeredByTheDerivation = () => {
	const form = startBound({ defaults: { age: 40 } });
	form.set('years', 20);
	form.set('age', 45);
	return form;
};

describe('a field the user wrote a bound default over', () => {
	test('stays theirs when the derivation comes to answer their value', () => {
		const form = answeredByTheDerivation();
		expect(form.value('years')).toBe(20);
		expect(form.dirty('years')).toBe(false);
		form.set('age', 50);
		expect(form.value('years')).toBe(20);
		expect(form.dirty('years')).toBe(true);
	});

	test('is not given back by a write that leaves its value as it was', () => {
		const form = answeredByTheDerivation();
		form.runtime.container.setValues({ age: 46, years: 20 });
		form.set('years', 20);
		form.set('age', 50);
		expect(form.value('years')).toBe(20);
	});

	test('is given back when the user types the suggestion', () => {
		const form = answeredByTheDerivation();
		form.set('years', 10);
		form.set('years', 20);
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
	});

	test('is given back by a reset', () => {
		const form = answeredByTheDerivation();
		form.runtime.container.reset();
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
		expect(form.dirty('years')).toBe(false);
	});

	test.each([{ age: 40 }, { age: 40, years: 20 }])(
		'stays theirs in the runtime that replaces this one over a changed config, starting from %j',
		(defaults) => {
			const form = answeredByTheDerivation();
			const config = form.engine.validateForm({
				id: form.config.id,
				derivations: [yearsLeft],
				steps: [{ id: 'one', title: 'Changed', elements: [age, prefilled()] }],
			});
			const runtime = createFormRuntime({
				engine: form.engine,
				config,
				defaults,
				previous: form.runtime,
				host: { focus: vi.fn() },
			});
			runtime.mount();
			expect(runtime.container.getValue('years')).toBe(20);
			runtime.container.setValue('age', 50);
			expect(runtime.container.getValue('years')).toBe(20);
		},
	);

	test('includes a list the user added a row to', () => {
		const tags = defineInput({
			$type: 'tags',
			schema: z.extend(BaseFieldSchema, { $type: z.literal('tags') }),
			metadata: { name: 'Tags', category: 'input' },
			value: () => z.array(z.string()),
			render: () => null,
		});
		const suggestedTags = defineDerivation({
			$type: 'suggested-tags',
			metadata: { name: 'Suggested tags' },
			schema: z.strictObject({}),
			input: z.strictObject({ name: z.string() }),
			output: z.array(z.string()),
			derive: ({ inputs }) => [inputs.name],
		});
		const text = defineInput({
			$type: 'text',
			schema: z.extend(BaseFieldSchema, { $type: z.literal('text') }),
			metadata: { name: 'Text', category: 'input' },
			value: () => z.string(),
			render: () => null,
		});
		const engine = createFormEngine({ elements: [tags, text], derivations: [suggestedTags] });
		const config = engine.validateForm({
			id: 'tagged',
			derivations: [{ $type: 'suggested-tags', id: 'tags', inputs: { name: 'name' } }],
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [
						{ $type: 'text', name: 'name' },
						{ $type: 'tags', name: 'tags', defaultValue: { $from: 'tags' } },
					],
				},
			],
		});
		const runtime = createFormRuntime({ engine, config, defaults: { name: 'a' }, host: { focus: vi.fn() } });
		runtime.mount();
		runtime.container.fieldArray('tags').append('mine');
		runtime.container.setValue('name', 'b');
		expect(runtime.container.getValue('tags')).toEqual(['a', 'mine']);
	});
});

describe('the client that hydrates a server render', () => {
	test('takes no field for the users own, and keeps one the render holds beside the answer', async () => {
		const server = startBound({ defaults: { age: 40 }, mounted: false });
		const hydrate = () => {
			const client = createFormRuntime({
				engine: server.engine,
				config: server.config,
				defaults: { age: 40 },
				snapshot: toHydration(server.runtime.container.getSnapshot()),
				host: { focus: vi.fn() },
			});
			client.mount();
			return client.container;
		};
		const clean = hydrate();
		clean.setValue('age', 45);
		expect(clean.getValue('years')).toBe(20);

		server.set('years', 3);
		const kept = hydrate();
		await flush();
		kept.setValue('age', 62);
		expect(kept.getValue('years')).toBe(3);
		kept.setValue('age', 50);
		expect(kept.getValue('years')).toBe(3);
	});
});
