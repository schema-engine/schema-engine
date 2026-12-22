import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { answer, fakeServer, flush, projectionEntry, spyOnWarnings, start } from './async-fixtures';
import { pensionProjection, yearsToRetirement } from './fixtures';

const { warn } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

const yearsLeft = { $type: 'years-to-retirement', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } };

describe('getServerDerived', () => {
	test('answers what the runtime held before mount, whatever happened since, and starts nothing', async () => {
		const server = fakeServer();
		const { runtime } = start([yearsLeft, projectionEntry], {
			registrations: [yearsToRetirement, pensionProjection],
			fetch: server.fetch,
			defaults: { age: 40, salary: 1 },
		});
		runtime.getDerived('projection');
		server.requests[0]?.respond(answer(5));
		await flush();
		runtime.container.setValue('age', 50);

		expect(runtime.getServerDerived?.('years-left')).toEqual({ status: 'ready', value: 25 });
		expect(runtime.getServerDerived?.('projection')).toEqual({ status: 'idle', reason: 'unmounted' });
		expect(runtime.getServerDerived?.('nothing')).toBeUndefined();
		expect(runtime.getServerDerived?.('years-left')).toBe(runtime.getServerDerived?.('years-left'));
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 15 });
		expect(server.requests).toHaveLength(1);
	});
});
