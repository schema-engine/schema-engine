import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { yearsToRetirement } from './fixtures';
import { answer, API, controlled, fakeServer, flush, projectionEntry, spyOnWarnings, start } from './async-fixtures';

const { warn, failures } = spyOnWarnings();

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	warn.mockClear();
});

const setup = (entry: Record<string, unknown> = projectionEntry) => {
	const server = fakeServer();
	const form = start([entry], { fetch: server.fetch, defaults: { age: 40, salary: 52000 } });
	form.runtime.getDerived('projection');
	return { ...server, ...form };
};

describe('an asynchronous derivation that fails', () => {
	test.each([404, 500, 503])(
		'with a %i response is error with derivationFailed and the status, and no text of the engine',
		async (status) => {
			const { runtime, requests } = setup();
			requests[0]?.respond(answer(0, status));
			await flush();
			const result = runtime.getDerived('projection');
			expect(result).toEqual({
				status: 'error',
				value: undefined,
				issues: [
					{
						type: 'derivationFailed',
						source: 'derivation',
						params: {
							derivation: 'projection',
							derivationType: 'pension-projection',
							reason: 'status',
							status,
						},
					},
				],
			});
		},
	);

	test('keeps the last answer as its value, and runs again for the next inputs', async () => {
		const { runtime, requests } = setup();
		requests[0]?.respond(answer(1200));
		await flush();
		runtime.container.setValue('age', 41);
		runtime.getDerived('projection');
		await flush();
		requests[1]?.respond(answer(0, 500));
		await flush();
		expect(runtime.getDerived('projection')).toMatchObject({
			status: 'error',
			value: { monthlyPension: 1200 },
			issues: [{ type: 'derivationFailed', params: { status: 500 } }],
		});
		runtime.container.setValue('age', 42);
		expect(runtime.getDerived('projection')).toMatchObject({
			status: 'pending',
			value: { monthlyPension: 1200 },
		});
	});

	test('with a network failure is error with derivationFailed and the reason network', async () => {
		const { runtime, requests } = setup();
		requests[0]?.fail(new TypeError('Failed to fetch'));
		await flush();
		expect(runtime.getDerived('projection')).toMatchObject({
			status: 'error',
			issues: [{ type: 'derivationFailed', params: { reason: 'network' } }],
		});
		expect(runtime.getDerived('projection')).not.toHaveProperty('issues.0.message');
	});

	test('with an answer the output schema refuses is error with outputMismatch at the path, and no value in it', async () => {
		const { runtime, requests } = setup();
		requests[0]?.respond(new Response(JSON.stringify({ monthlyPension: 'a lot' })));
		await flush();
		const result = runtime.getDerived('projection');
		expect(result).toMatchObject({
			status: 'error',
			issues: [{ type: 'outputMismatch', params: { path: 'monthlyPension' } }],
		});
		expect(JSON.stringify(result)).not.toContain('a lot');
	});

	test("with a rejection of its own carries the message of the Error, which is the application's text", async () => {
		const { calls, registration, entry } = controlled();
		const { runtime } = start([entry], { registrations: [registration], defaults: { age: 40 } });
		runtime.getDerived('years-left');
		calls[0]?.reject(new Error('Too busy, try later'));
		await flush();
		expect(runtime.getDerived('years-left')).toMatchObject({
			status: 'error',
			issues: [{ type: 'derivationFailed', message: 'Too busy, try later' }],
		});
	});

	test('to a URL outside the origins is error with originRefused and the origin, and nothing is requested', async () => {
		const { runtime, requests } = setup({ ...projectionEntry, url: 'https://evil.example.com/p' });
		await flush();
		expect(requests).toHaveLength(0);
		expect(runtime.getDerived('projection')).toEqual({
			status: 'error',
			value: undefined,
			issues: [
				{
					type: 'originRefused',
					source: 'derivation',
					params: {
						derivation: 'projection',
						derivationType: 'pension-projection',
						reason: 'origin',
						origin: 'https://evil.example.com',
					},
				},
			],
		});
	});

	test('to a relative URL is error with originRefused where there is no page', async () => {
		const { runtime } = setup({ ...projectionEntry, url: '/api/projection' });
		await flush();
		expect(runtime.getDerived('projection')).toMatchObject({
			status: 'error',
			issues: [{ type: 'originRefused', params: { reason: 'origin' } }],
		});
	});

	test('whose request is redirected to an origin outside the set is error with originRefused, and the second request is never sent', async () => {
		const { runtime, requests } = setup();
		requests[0]?.respond(
			new Response(null, { status: 302, headers: { location: 'https://evil.example.com/steal' } }),
		);
		await flush();
		expect(requests).toHaveLength(1);
		expect(runtime.getDerived('projection')).toMatchObject({
			status: 'error',
			issues: [{ type: 'originRefused', params: { reason: 'origin', origin: 'https://evil.example.com' } }],
		});
	});

	test('whose request is redirected inside the set follows it', async () => {
		const { runtime, requests } = setup();
		requests[0]?.respond(new Response(null, { status: 307, headers: { location: `${API}/v2/projection` } }));
		await flush();
		expect(requests).toHaveLength(2);
		expect(requests[1]?.url).toBe(`${API}/v2/projection`);
		requests[1]?.respond(answer(77));
		await flush();
		expect(runtime.getDerived('projection')).toEqual({ status: 'ready', value: { monthlyPension: 77 } });
	});

	test('reaches an origin the engine lists, and one that extend added', async () => {
		const server = fakeServer();
		const { engine } = start([], { fetch: server.fetch });
		expect(engine.getDerivationOrigins()).toEqual([API]);
		expect(engine.extend({ derivationOrigins: ['https://more.example.com'] }).getDerivationOrigins()).toEqual([
			API,
			'https://more.example.com',
		]);
	});
});

describe('a failure of an asynchronous derivation, in the log', () => {
	test('is one line per derivation and kind, naming it and the status, and no value the user typed', async () => {
		const { runtime, requests } = setup();
		requests[0]?.respond(answer(0, 500));
		await flush();
		runtime.container.setValue('age', 41);
		runtime.getDerived('projection');
		await flush();
		requests[1]?.respond(answer(0, 502));
		await flush();
		runtime.getDerived('projection');
		const logged = failures();
		expect(logged).toHaveLength(1);
		const [message, ...details] = logged[0] ?? [];
		expect(message).toContain("'projection'");
		expect(message).toContain('pension-projection');
		expect(message).toContain('status 500');
		expect(JSON.stringify(logged)).not.toContain('52000');
		expect(details[0]).toBeInstanceOf(Error);
	});

	test('names the origin that was refused, and logs the refusal once', async () => {
		const { runtime } = setup({ ...projectionEntry, url: 'https://evil.example.com/p' });
		await flush();
		runtime.container.setValue('age', 41);
		runtime.getDerived('projection');
		await flush();
		const logged = failures();
		expect(logged).toHaveLength(1);
		expect(logged[0]?.[0]).toContain("'https://evil.example.com'");
		expect(logged[0]?.[0]).toContain('derivationOrigins');
	});

	test('is silent for an aborted run, and for the dependents of a failure, which are upstreamFailed', async () => {
		const server = fakeServer();
		const sum = {
			$type: 'insured-sum',
			id: 'sum',
			inputs: { salary: 'salary', years: { $from: 'projection', path: 'monthlyPension' } },
		};
		const { runtime } = start([projectionEntry, sum], { fetch: server.fetch, defaults: { age: 40, salary: 10 } });
		runtime.getDerived('sum');
		server.requests[0]?.respond(answer(0, 500));
		await flush();
		expect(runtime.getDerived('sum')).toMatchObject({
			status: 'error',
			issues: [{ type: 'upstreamFailed', params: { upstream: 'projection' } }],
		});
		expect(failures()).toHaveLength(1);
	});
});

describe('a derivation that answers with a promise without async: true', () => {
	test('is error with reason asyncUndeclared, no message, and the log says to declare it once', async () => {
		const undeclared = {
			...yearsToRetirement,
			$type: 'undeclared-years',
			derive: ({ inputs }: { inputs: { age: number } }) => Promise.resolve(inputs.age),
		};
		const { runtime } = start(
			[{ $type: 'undeclared-years', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } }],
			{
				registrations: [undeclared],
				defaults: { age: 40 },
			},
		);
		const expected = {
			status: 'error',
			value: undefined,
			issues: [
				{
					type: 'derivationFailed',
					source: 'derivation',
					params: { derivation: 'years-left', derivationType: 'undeclared-years', reason: 'asyncUndeclared' },
				},
			],
		};
		expect(runtime.getDerived('years-left')).toEqual(expected);
		await flush();
		expect(runtime.getDerived('years-left')).toEqual(expected);
		expect(failures()).toHaveLength(1);
		expect(failures()[0]?.[0]).toContain('not declared async: true');
	});
});
