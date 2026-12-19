import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@/derivations/define-derivation';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { toHydration } from '@/state-container/hydration';
import { age, documentElements, yearsLeft } from './document-engine';
import { prefilled, startAsyncBound, startBound } from './bound-default-fixtures';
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

test('a write that gives a field back to the form lets it follow at once', () => {
	const form = startBound({ elements: [age, prefilled()], defaults: { age: 40 } });
	form.set('years', 7);

	form.runtime.container.write([{ path: 'years', value: 7, owned: false }]);

	expect([form.value('years'), form.runtime.container.getSnapshot().owned]).toEqual([25, undefined]);
});

test('a write keeps for the user a field it says is theirs, though it holds its default', () => {
	const form = startBound({ elements: [age, prefilled()], defaults: { age: 40 } });

	form.runtime.container.write([{ path: 'years', value: 25, owned: true }]);
	form.set('age', 45);

	expect([form.value('years'), form.runtime.container.getSnapshot().owned]).toEqual([25, ['years']]);
});

describe('a stored record that lists the fields the user had taken over', () => {
	const record = { age: 40, years: 20 };

	test('keeps a hand-edited field theirs when the values its derivation reads change', () => {
		const form = startBound({ defaults: { age: 30 } });
		form.runtime.container.reset(record, { owned: ['years'] });
		form.set('age', 50);
		expect(form.value('years')).toBe(20);
		expect(form.runtime.container.getSnapshot().owned).toEqual(['years']);
	});

	test('follows again when the record lists nothing, as a reset always did', () => {
		const form = startBound({ defaults: { age: 30 } });
		form.runtime.container.reset(record);
		expect(form.value('years')).toBe(20);
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
		expect(form.runtime.container.getSnapshot()).not.toHaveProperty('owned');
	});

	test('is not dirty once loaded', () => {
		const form = startBound({ defaults: { age: 30 } });
		form.runtime.container.reset(record, { owned: ['years'] });
		expect(form.runtime.container.getSnapshot().dirty).toEqual({});
		form.set('age', 40);
		expect(form.dirty('years')).toBe(false);
	});

	test('is given back by the next reset that lists nothing', () => {
		const form = startBound({ defaults: { age: 30 } });
		form.runtime.container.reset(record, { owned: ['years'] });
		form.runtime.container.reset();
		form.set('age', 50);
		expect(form.value('years')).toBe(15);
	});

	test('starts a runtime the same way through its options', () => {
		const owned = startBound({ defaults: record, owned: ['years'] });
		owned.set('age', 50);
		expect(owned.value('years')).toBe(20);
		expect(owned.dirty('years')).toBe(true);

		const unowned = startBound({ defaults: record });
		expect(unowned.runtime.container.getSnapshot().dirty).toEqual({});
		unowned.set('age', 50);
		expect(unowned.value('years')).toBe(15);
	});

	test('ignores a path that has no bound default, as a hydration does', () => {
		const form = startBound({ defaults: record, owned: ['age', 'nowhere', 'years'] });
		expect(form.runtime.container.getSnapshot().owned).toEqual(['years']);
		form.runtime.container.reset(record, { owned: ['age'] });
		expect(form.runtime.container.getSnapshot()).not.toHaveProperty('owned');
	});

	test('refuses a list that is not an array of paths', () => {
		const form = startBound({ defaults: record });
		expect(() => form.runtime.container.reset(record, { owned: 'years' as never })).toThrow('owned');
		expect(() => form.runtime.container.reset(record, { owned: [1] as never })).toThrow('owned');
		expect(() => startBound({ owned: 'years' as never })).toThrow('owned');
	});

	test('takes the list of a snapshot, which a runtime of the stored snapshot gives back', () => {
		const first = startBound({ defaults: record, owned: ['years'] });
		const stored = JSON.parse(JSON.stringify(toHydration(first.runtime.container.getSnapshot())));
		expect(stored.owned).toEqual(['years']);
		const reopened = startBound({ defaults: record, owned: stored.owned });
		reopened.set('age', 55);
		expect(reopened.value('years')).toBe(20);
	});

	test('is overruled by the list of a snapshot, which is the one the form had', () => {
		const server = startBound({ defaults: { age: 40 }, mounted: false });
		const snapshot = { ...toHydration(server.runtime.container.getSnapshot()), owned: [] };
		const client = createFormRuntime({
			engine: server.engine,
			config: server.config,
			defaults: { age: 40 },
			snapshot,
			owned: ['years'],
			host: { focus: vi.fn() },
		});
		client.mount();
		client.container.setValue('age', 50);
		expect(client.container.getValue('years')).toBe(15);
	});

	test('is ignored by a runtime that replaces another, which keeps what its user wrote', () => {
		const form = startBound({ defaults: { age: 40 } });
		const replacing = createFormRuntime({
			engine: form.engine,
			config: form.config,
			defaults: { age: 40 },
			owned: ['years'],
			previous: form.runtime,
			host: { focus: vi.fn() },
		});
		replacing.mount();
		replacing.container.setValue('age', 50);
		expect(replacing.container.getValue('years')).toBe(15);
	});

	test('keeps the field while the answer of an asynchronous derivation settles late', async () => {
		const form = startAsyncBound({ elements: [age, prefilled()], defaults: { age: 40 } });
		await flush();
		form.runtime.container.reset({ age: 40, years: 20 }, { owned: ['years'] });
		await flush();
		form.calls.splice(0).forEach((call) => call.resolve(25));
		await flush();
		expect(form.value('years')).toBe(20);
		form.set('age', 50);
		await flush();
		form.calls.splice(0).forEach((call) => call.resolve(15));
		await flush();
		expect(form.value('years')).toBe(20);
		expect(form.runtime.container.getSnapshot().owned).toEqual(['years']);
	});

	test('refuses a malformed list even where it would be ignored', () => {
		const form = startBound({ defaults: { age: 40 } });
		expect(() =>
			createFormRuntime({
				engine: form.engine,
				config: form.config,
				owned: 'years' as never,
				previous: form.runtime,
				host: { focus: vi.fn() },
			}),
		).toThrow('owned');
	});
});
