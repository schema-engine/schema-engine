import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createFormRuntime } from '@schema-engine/forms';
import { runDerivation } from '@schema-engine/forms/testing';
import { profile, savedProfile } from './config';
import { LANGUAGES, languagesOf, PROFESSIONS, professionsOf } from './derivations';
import { CATALOGUE_ORIGIN, catalogueServer } from './catalogue-server.helper';
import { engine as reactEngine } from './profession-by-country.react';
import { engine as radiantEngine } from './profession-by-country.radiant';

const host = { focus: vi.fn(), sync: vi.fn() };

describe.each([
	['React', reactEngine],
	['Radiant', radiantEngine],
])('the profile in the %s engine', (_renderer, engine) => {
	const config = engine.validateForm(profile);
	const start = (defaults: Record<string, unknown> = {}) => {
		const runtime = createFormRuntime({ engine, config, defaults, host });
		const stop = runtime.mount();
		return { runtime, stop };
	};

	beforeEach(() => {
		vi.useFakeTimers();
		catalogueServer.latency = 200;
		catalogueServer.outcome = 'ok';
		catalogueServer.requests.length = 0;
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test('is a valid form whose two selects keep their references to the derivations', () => {
		const [, , profession, languages] = config.steps[0]!.elements;
		expect(profession).toMatchObject({ options: { $from: 'professions' } });
		expect(languages).toMatchObject({ multiple: true, options: { $from: 'languages' } });
	});

	test('asks for the professions of the country in the edition, and for the languages of the country', async () => {
		const { runtime, stop } = start({ country: 'nl', edition: '2025' });
		runtime.getDerived('professions');
		runtime.getDerived('languages');
		await vi.advanceTimersByTimeAsync(300);
		expect(runtime.getDerived('professions')).toEqual({ status: 'ready', value: PROFESSIONS['2025'].nl });
		expect(runtime.getDerived('languages')).toEqual({ status: 'ready', value: LANGUAGES.nl });
		expect(catalogueServer.requests.map(({ list, country, edition }) => [list, country, edition])).toEqual([
			['professions', 'nl', '2025'],
			['languages', 'nl', undefined],
		]);
		stop();
	});

	test('keeps the profession a refreshed list no longer holds, and refuses it when the form is checked', async () => {
		const { runtime, stop } = start({ country: 'nl', edition: '2025', profession: 'tailor' });
		const checked = runtime.container.validate(['profession']);
		await vi.advanceTimersByTimeAsync(300);
		expect((await checked).outcome).toBe('passed');

		runtime.container.setValue('edition', '2026');
		expect(runtime.getDerived('professions')).toEqual({ status: 'pending', value: PROFESSIONS['2025'].nl });
		const refused = runtime.container.validate(['profession']);
		await vi.advanceTimersByTimeAsync(300);
		expect((await refused).outcome).toBe('invalid');
		expect(runtime.container.getSnapshot().errors.profession?.all).toEqual([
			{ type: 'valueMismatch', source: 'validation' },
		]);
		expect(runtime.container.getValue('profession')).toBe('tailor');

		runtime.container.setValue('profession', 'developer');
		expect((await runtime.container.validate(['profession'])).outcome).toBe('passed');
		stop();
	});

	test('keeps a restored profession while its list is on its way, and judges it when the list lands', async () => {
		const { runtime, stop } = start(savedProfile);
		expect(runtime.container.getValue('profession')).toBe('tailor');
		const checked = runtime.container.validate(['profession', 'languages']);
		expect(runtime.getDerived('professions')).toEqual({ status: 'pending', value: undefined });
		await vi.advanceTimersByTimeAsync(300);
		expect((await checked).outcome).toBe('passed');
		stop();
	});

	test('refuses the whole list of languages when one of them is not an option, as a select that takes several does', async () => {
		const { runtime, stop } = start({ country: 'nl', edition: '2025', languages: ['nl', 'en'] });
		const checked = runtime.container.validate(['languages']);
		await vi.advanceTimersByTimeAsync(300);
		expect((await checked).outcome).toBe('passed');
		runtime.container.setValue('country', 'de');
		const refused = runtime.container.validate(['languages']);
		await vi.advanceTimersByTimeAsync(300);
		expect((await refused).outcome).toBe('invalid');
		expect(runtime.container.getValue('languages')).toEqual(['nl', 'en']);
		runtime.container.setValue('languages', ['de', 'en']);
		expect((await runtime.container.validate(['languages'])).outcome).toBe('passed');
		stop();
	});

	test('drops the answer of an edition the visitor has already left', async () => {
		catalogueServer.latency = 1000;
		const { runtime, stop } = start({ country: 'nl', edition: '2025' });
		runtime.getDerived('professions');
		await vi.advanceTimersByTimeAsync(300);
		runtime.container.setValue('edition', '2026');
		catalogueServer.latency = 100;
		runtime.getDerived('professions');
		await vi.advanceTimersByTimeAsync(400);
		expect(
			catalogueServer.requests.filter(({ list }) => list === 'professions').map(({ aborted }) => aborted),
		).toEqual([true, false]);
		await vi.advanceTimersByTimeAsync(2000);
		expect(runtime.getDerived('professions')).toEqual({ status: 'ready', value: PROFESSIONS['2026'].nl });
		stop();
	});

	test('is an error with no text of the engine when the server fails, and the select offers nothing to choose', async () => {
		catalogueServer.outcome = 'server-error';
		const { runtime, stop } = start({ country: 'nl', edition: '2025', profession: 'baker' });
		runtime.getDerived('professions');
		await vi.advanceTimersByTimeAsync(300);
		const failed = runtime.getDerived('professions');
		expect(failed).toMatchObject({ status: 'error', issues: [{ type: 'derivationFailed' }] });
		expect(JSON.stringify(failed)).not.toContain('message');
		const refused = runtime.container.validate(['profession']);
		await vi.advanceTimersByTimeAsync(300);
		expect((await refused).outcome).toBe('invalid');
		expect(runtime.container.getValue('profession')).toBe('baker');
		stop();
	});
});

describe('the derivations', () => {
	test('professions-of asks the server for the country and the edition', async () => {
		const fetch = vi.fn(async () => new Response(JSON.stringify(PROFESSIONS['2026'].de)));
		const result = await runDerivation(professionsOf, {
			config: { url: `${CATALOGUE_ORIGIN}/professions` },
			inputs: { country: 'de', edition: '2026' },
			fetch,
			origins: [CATALOGUE_ORIGIN],
		});
		expect(result).toEqual({ status: 'ready', value: PROFESSIONS['2026'].de });
		expect(fetch).toHaveBeenCalledWith(
			`${CATALOGUE_ORIGIN}/professions?country=de&edition=2026`,
			expect.anything(),
		);
	});

	test('languages-of is idle for a country it does not know', async () => {
		const result = await runDerivation(languagesOf, {
			config: { url: `${CATALOGUE_ORIGIN}/languages` },
			inputs: { country: 'fr' },
			fetch: vi.fn(),
			origins: [CATALOGUE_ORIGIN],
		});
		expect(result).toMatchObject({ status: 'idle', reason: 'invalid' });
	});
});
