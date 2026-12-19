import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { toHydration } from '@/state-container/hydration';
import { age, documentElements, yearsLeft } from './document-engine';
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

describe('a field the user emptied over a bound default', () => {
	test('stays empty in the runtime that replaces this one, whatever the application gave it', () => {
		const defaults = { age: 40, years: 11 };
		const form = startBound({ defaults });
		form.set('years', undefined);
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
		expect(runtime.container.getValue('years')).toBeUndefined();
		runtime.container.setValue('age', 50);
		expect(runtime.container.getValue('years')).toBeUndefined();
	});
});

describe('a runtime that replaces this one', () => {
	const replace = (
		form: ReturnType<typeof startBound>,
		previous: ReturnType<typeof startBound>['runtime'],
		elements: unknown[],
		defaults?: Record<string, unknown>,
	) => {
		const config = form.engine.validateForm({
			id: form.config.id,
			derivations: [yearsLeft],
			steps: [{ id: 'one', title: 'One', elements }],
		});
		const runtime = createFormRuntime({
			engine: form.engine,
			config,
			defaults,
			previous,
			host: { focus: vi.fn() },
		});
		runtime.mount();
		return runtime;
	};

	test('keeps a field empty under a group the user cleared', () => {
		const elements = [age, prefilled({ name: 'quote.years' })];
		const form = startBound({ elements, defaults: { age: 40, quote: { years: 11 } } });
		form.set('quote', undefined);
		const runtime = replace(form, form.runtime, elements, { age: 40, quote: { years: 11 } });
		expect(runtime.container.getValue('quote.years')).toBeUndefined();
	});

	test('forgets whose a field was once a config gives it no bound default', () => {
		const form = startBound({ defaults: { age: 40 } });
		form.set('years', 20);
		const literal = replace(form, form.runtime, [age, { $type: 'number', name: 'years', defaultValue: 20 }]);
		expect(literal.container.getSnapshot()).not.toHaveProperty('owned');
		const bound = replace(form, literal, [age, prefilled()], { age: 50 });
		expect(bound.container.getValue('years')).toBe(15);
	});
});

describe('a runtime of an engine without derivations', () => {
	test('forgets whose a field was', () => {
		const server = startBound({ defaults: { age: 40 } });
		server.set('years', 20);
		const engine = createFormEngine({ elements: documentElements });
		const config = engine.validateForm({
			id: server.config.id,
			steps: [{ id: 'one', title: 'One', elements: [{ $type: 'number', name: 'years', defaultValue: 20 }] }],
		});
		const runtime = createFormRuntime({ engine, config, previous: server.runtime, host: { focus: vi.fn() } });
		expect(runtime.container.getSnapshot()).not.toHaveProperty('owned');
		expect(runtime.container.getServerSnapshot()).not.toHaveProperty('owned');
	});
});

describe('the client that hydrates a server render', () => {
	const hydrate = (form: ReturnType<typeof startBound>, snapshot: unknown) => {
		const client = createFormRuntime({
			engine: form.engine,
			config: form.config,
			defaults: { age: 40 },
			snapshot: snapshot as ReturnType<typeof toHydration>,
			host: { focus: vi.fn() },
		});
		client.mount();
		return client.container;
	};

	test('keeps the users field theirs when the render holds it at its default', () => {
		const server = answeredByTheDerivation();
		const snapshot = JSON.parse(JSON.stringify(toHydration(server.runtime.container.getSnapshot())));
		expect(snapshot.owned).toEqual(['years']);
		const client = hydrate(server, snapshot);
		client.setValue('age', 50);
		expect(client.getValue('years')).toBe(20);
		client.reset();
		expect(client.getSnapshot().owned).toBeUndefined();
	});

	test('lists nothing taken over when the render holds the answer of the derivation', () => {
		const server = startBound({ defaults: { age: 40 }, mounted: false });
		const client = hydrate(server, toHydration(server.runtime.container.getSnapshot()));
		expect(client.getSnapshot().values).toMatchObject({ years: 25 });
		expect(client.getSnapshot()).not.toHaveProperty('owned');
	});

	test('refuses a list of owned fields that is not one of paths', () => {
		const server = startBound({ defaults: { age: 40 }, mounted: false });
		const snapshot = toHydration(server.runtime.container.getSnapshot());
		expect(snapshot).not.toHaveProperty('owned');
		expect(() => hydrate(server, { ...snapshot, owned: 'years' })).toThrow('owned');
	});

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

test('the undo of a write gives back whose each field was', () => {
	const form = startBound({ elements: [age, prefilled()], defaults: { age: 40 } });
	const owned = () => form.runtime.container.getSnapshot().owned;

	const undo = form.runtime.container.write([
		{ path: 'age', value: 45 },
		{ path: 'years', value: 7 },
	]);
	expect(owned()).toEqual(['years']);
	undo();

	expect([form.value('age'), form.value('years'), owned()]).toEqual([40, 25, undefined]);
});

test('an undo that only hands a field back lets it follow at once', () => {
	const form = startBound({ elements: [age, prefilled()], defaults: { age: 40 } });
	const undo = form.runtime.container.write([{ path: 'years', value: 7 }]);
	form.set('age', 45);
	form.set('years', 25);

	undo();

	expect(form.value('years')).toBe(20);
});
