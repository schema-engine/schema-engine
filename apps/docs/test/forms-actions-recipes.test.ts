import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as actionsPackage from '@schema-engine/actions';
import * as registryPackage from '@schema-engine/registry';
import * as formsPackage from '@schema-engine/forms';
import * as browserPackage from '@schema-engine/forms/browser';
import * as radiantPackage from '@schema-engine/forms-radiant';
import { ArrayElementContract, InputElementContract } from '@schema-engine/forms/default-elements';
import * as z from 'zod/mini';
import { titledRunner } from './snippet-harness';

const packages = {
	'@schema-engine/actions': actionsPackage,
	'@schema-engine/registry': registryPackage,
	'@schema-engine/forms': formsPackage,
	'@schema-engine/forms/browser': browserPackage,
	'@schema-engine/forms-radiant': radiantPackage,
	'zod/mini': z,
};

const pages = ['forms/getting-started', 'forms/actions'];

interface Sent {
	url: string;
	method: string;
	body: unknown;
	headers: Headers;
	signal: AbortSignal | undefined;
}

/**
 * A `fetch` that records each request, answers `200` and rejects with an `AbortError` when the signal of a request aborts.
 *
 * @remarks A request for which `hold` is true never answers, so it stays in flight until its signal aborts.
 */
function recordFetch(hold: (request: Sent) => boolean = () => false) {
	const sent: Sent[] = [];
	const fetchMock = vi.fn((url: string, init: RequestInit = {}) => {
		const request: Sent = {
			url: String(url),
			method: init.method ?? 'GET',
			body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
			headers: new Headers(init.headers),
			signal: init.signal ?? undefined,
		};
		sent.push(request);
		return new Promise<Response>((resolve, reject) => {
			init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
				once: true,
			});
			if (!hold(request)) resolve(new Response(null, { status: 200 }));
		});
	});
	vi.stubGlobal('fetch', fetchMock);
	return { sent, to: (url: string) => sent.filter((request) => request.url === url) };
}

const mounted: Array<() => void> = [];

/** The signup form of the page, mounted as a renderer would: the runtime, no host to draw it. */
function mountSignup() {
	const navigator = { sendBeacon: vi.fn((_url: string, _body: unknown) => true) };
	const view = { show: vi.fn<(paths: readonly string[]) => void>(), hide: vi.fn<() => void>() };
	type View = { show: (paths: readonly string[]) => void; hide: () => void };
	const runner = titledRunner(pages, packages, { navigator, Blob });
	const { createSignup } = runner.load('recipes-form.ts') as {
		createSignup: (view: View) => {
			engine: formsPackage.FormEngine;
			signup: formsPackage.NormalizedFormConfig;
		};
	};
	const { engine, signup } = createSignup(view);
	const results: Array<{ trigger: string; actionIds: string[]; reported: formsPackage.SubmissionActionResult[] }> =
		[];
	const runtime = formsPackage.createFormRuntime({
		engine,
		config: signup,
		host: { focus: () => {} },
		onActionResults: (reported, trigger) => {
			results.push({ trigger, actionIds: reported.map((result) => result.actionId), reported: [...reported] });
		},
	});
	const unmount = runtime.mount();
	mounted.push(unmount);
	const visit = (path: string, value?: unknown, source: 'user' | 'program' = 'user') => {
		runtime.container.focus(path, { source });
		if (value !== undefined) runtime.container.setValue(path, value);
		runtime.container.blur(path);
	};
	return { runtime, view, navigator, unmount, visit, results };
}

describe('forms/actions recipes', () => {
	beforeEach(() => {
		vi.useRealTimers();
	});

	afterEach(() => {
		for (const unmount of mounted.splice(0)) unmount();
		vi.unstubAllGlobals();
	});

	describe('track-field.ts', () => {
		test('reports the field a user entered and the field a user committed, and never the value', async () => {
			const { to } = recordFetch();
			const { visit } = mountSignup();

			visit('email', 'ada@example.com');

			await vi.waitFor(() => expect(to('/api/analytics')).toHaveLength(2));
			expect(to('/api/analytics').map((request) => request.body)).toEqual([
				{ formId: 'signup', event: 'field_focus', field: 'email' },
				{ formId: 'signup', event: 'field_commit', field: 'email', valid: true },
			]);
			expect(JSON.stringify(to('/api/analytics'))).not.toContain('ada@example.com');
		});

		test('says the committed value did not pass the rules of the field', async () => {
			const { to } = recordFetch();
			const { visit } = mountSignup();

			visit('email', 'x');
			await vi.waitFor(() => expect(to('/api/analytics')).toHaveLength(2));
			visit('email', '');

			await vi.waitFor(() => expect(to('/api/analytics')).toHaveLength(4));
			expect(to('/api/analytics').at(-1)?.body).toEqual({
				formId: 'signup',
				event: 'field_commit',
				field: 'email',
				valid: false,
			});
		});

		test('ignores focus the form moved itself, which is no signal about the user', async () => {
			const { to } = recordFetch();
			const { visit, results } = mountSignup();

			visit('email', 'ada@example.com', 'program');

			await vi.waitFor(() => expect(results.map((entry) => entry.trigger)).toContain('field_commit'));
			expect(to('/api/analytics')).toEqual([]);
		});
	});

	describe('save-field.ts', () => {
		test('saves the value once, after the user left the field and it passed its rules', async () => {
			const { to } = recordFetch();
			const { visit } = mountSignup();

			visit('email', 'a@example.com');
			visit('email', 'ada@example.com');

			await vi.waitFor(() => expect(to('/api/profile')).toHaveLength(1), { timeout: 2000 });
			expect(to('/api/profile')[0]).toMatchObject({ method: 'PATCH', body: { email: 'ada@example.com' } });
		});

		test('saves nothing when the newest commit does not pass, and the earlier value is not saved either', async () => {
			const { to } = recordFetch();
			const { visit } = mountSignup();

			visit('email', 'ada@example.com');
			await vi.waitFor(() => expect(to('/api/analytics')).toHaveLength(2));
			visit('email', '');
			await vi.waitFor(() => expect(to('/api/analytics')).toHaveLength(4));
			await new Promise((resolve) => setTimeout(resolve, 600));

			expect(to('/api/profile')).toEqual([]);
		});
	});

	describe('save-changes.ts', () => {
		test('replaces what the server holds with the dirty fields: a field put back to its default and a reset arrive as an empty set', async () => {
			const { to } = recordFetch();
			const { runtime } = mountSignup();
			const bodies = () => to('/api/profile/changes').map((request) => request.body);

			runtime.container.setValue('email', 'ada@example.com');
			await vi.waitFor(() => expect(to('/api/profile/changes')).toHaveLength(1), { timeout: 2000 });
			expect(to('/api/profile/changes')[0]).toMatchObject({ method: 'PUT', body: { email: 'ada@example.com' } });

			runtime.container.setValue('email', undefined);
			await vi.waitFor(() => expect(to('/api/profile/changes')).toHaveLength(2), { timeout: 2000 });
			expect(bodies()[1]).toEqual({});

			runtime.container.setValue('name', 'Ada');
			await vi.waitFor(() => expect(to('/api/profile/changes')).toHaveLength(3), { timeout: 2000 });
			expect(bodies()[2]).toEqual({ name: 'Ada' });

			runtime.container.reset();
			await vi.waitFor(() => expect(to('/api/profile/changes')).toHaveLength(4), { timeout: 2000 });
			expect(bodies()[3]).toEqual({});
		});

		test('sends the values of its dispatch, so a save that waited behind another does not send what the user did meanwhile', async () => {
			const sent: unknown[] = [];
			let release: (() => void) | undefined;
			vi.stubGlobal(
				'fetch',
				vi.fn((_url: string, init: RequestInit = {}) => {
					sent.push(JSON.parse(typeof init.body === 'string' ? init.body : '{}'));
					if (sent.length > 1) return Promise.resolve(new Response(null, { status: 200 }));
					return new Promise<Response>((resolve) => {
						release = () => resolve(new Response(null, { status: 200 }));
					});
				}),
			);
			const { runtime } = mountSignup();

			runtime.container.setValue('email', 'first');
			await vi.waitFor(() => expect(sent).toHaveLength(1), { timeout: 2000 });
			runtime.container.setValue('email', 'second');
			await new Promise((resolve) => setTimeout(resolve, 500));
			runtime.container.setValue('email', undefined);
			await new Promise((resolve) => setTimeout(resolve, 100));
			release?.();
			await vi.waitFor(() => expect(sent).toHaveLength(3), { timeout: 2000 });

			expect(sent).toEqual([{ email: 'first' }, { email: 'second' }, {}]);
		});

		test('sends a revision that only grows, so the endpoint can tell a request from an older one', async () => {
			const { to } = recordFetch();
			const { runtime } = mountSignup();
			const revisions = () =>
				to('/api/profile/changes').map((request) => Number(request.headers.get('x-draft-revision')));

			runtime.container.setValue('email', 'ada@example.com');
			await vi.waitFor(() => expect(to('/api/profile/changes')).toHaveLength(1), { timeout: 2000 });
			runtime.container.reset();
			await vi.waitFor(() => expect(to('/api/profile/changes')).toHaveLength(2), { timeout: 2000 });

			const [first, second] = revisions();
			expect(first).toBeGreaterThan(0);
			expect(second).toBeGreaterThan(first!);
		});

		test('an endpoint that compares the revision keeps the newer write when an older one that was aborted arrives late', async () => {
			const runner = titledRunner(pages, packages, { Request, Response });
			const { createDraftEndpoint } = runner.load('save-changes-endpoint.ts') as {
				createDraftEndpoint: () => {
					read: () => { revision: number; changes: Record<string, unknown> };
					handle: (request: Request) => Promise<Response>;
				};
			};
			const endpoint = createDraftEndpoint();
			const delayed: Request[] = [];
			vi.stubGlobal(
				'fetch',
				vi.fn((url: string, init: RequestInit = {}) => {
					const request = new Request(`http://localhost${url}`, init);
					if (delayed.length > 0 || !(typeof init.body === 'string' && init.body.includes('first')))
						return endpoint.handle(request);
					delayed.push(request);
					return new Promise<Response>((_resolve, reject) => {
						init.signal?.addEventListener(
							'abort',
							() => reject(new DOMException('Aborted', 'AbortError')),
							{ once: true },
						);
					});
				}),
			);
			const { runtime } = mountSignup();

			runtime.container.setValue('email', 'first');
			await vi.waitFor(() => expect(delayed).toHaveLength(1), { timeout: 2000 });
			runtime.container.reset();
			await vi.waitFor(() => expect(endpoint.read().revision).toBeGreaterThan(0), { timeout: 2000 });
			const held = endpoint.read();
			expect(held.changes).toEqual({});

			expect(await endpoint.handle(delayed[0]!)).toMatchObject({ status: 409 });
			expect(endpoint.read()).toBe(held);
		});

		test('two writers share the endpoint: the one whose request arrives late is answered 409, and its save counts as superseded, not as failed', async () => {
			const runner = titledRunner(pages, packages, { Request, Response });
			const { createDraftEndpoint } = runner.load('save-changes-endpoint.ts') as {
				createDraftEndpoint: () => {
					read: () => { revision: number; changes: Record<string, unknown> };
					handle: (request: Request) => Promise<Response>;
				};
			};
			const endpoint = createDraftEndpoint();
			const late: Array<() => Promise<Response>> = [];
			let calls = 0;
			vi.stubGlobal(
				'fetch',
				vi.fn((url: string, init: RequestInit = {}) => {
					calls += 1;
					const deliver = () => endpoint.handle(new Request(`http://localhost${url}`, init));
					if (calls > 1) return deliver();
					return new Promise<Response>((resolve) => {
						late.push(() => deliver().then((response) => (resolve(response), response)));
					});
				}),
			);
			const older = mountSignup();
			const newer = mountSignup();

			older.runtime.container.setValue('email', 'older@example.com');
			await vi.waitFor(() => expect(late).toHaveLength(1), { timeout: 2000 });
			newer.runtime.container.setValue('email', 'newer@example.com');
			await vi.waitFor(() => expect(endpoint.read().changes).toEqual({ email: 'newer@example.com' }), {
				timeout: 2000,
			});
			const held = endpoint.read();

			expect((await late[0]!()).status).toBe(409);
			await vi.waitFor(() =>
				expect(older.results.some((entry) => entry.actionIds.includes('save-changes'))).toBe(true),
			);

			expect(endpoint.read()).toBe(held);
			const reported = older.results
				.flatMap((entry) => entry.reported)
				.filter(({ actionId }) => actionId === 'save-changes');
			expect(reported.map(({ success }) => success)).toEqual([true]);
			expect(JSON.stringify(reported)).not.toContain('409');
		});

		test('the revision follows the clock, so a tab that loaded earlier still wins with a later edit, and a clock that steps back does not lower it', async () => {
			const runner = titledRunner(pages, packages, { Request, Response });
			const { createDraftEndpoint } = runner.load('save-changes-endpoint.ts') as {
				createDraftEndpoint: () => {
					read: () => { revision: number; changes: Record<string, unknown> };
					handle: (request: Request) => Promise<Response>;
				};
			};
			const endpoint = createDraftEndpoint();
			vi.stubGlobal(
				'fetch',
				vi.fn((url: string, init: RequestInit = {}) =>
					endpoint.handle(new Request(`http://localhost${url}`, init)),
				),
			);
			const earlier = mountSignup();
			await new Promise((resolve) => setTimeout(resolve, 50));
			const later = mountSignup();

			later.runtime.container.setValue('email', 'later@example.com');
			await vi.waitFor(() => expect(endpoint.read().changes).toEqual({ email: 'later@example.com' }), {
				timeout: 2000,
			});
			earlier.runtime.container.setValue('email', 'earlier@example.com');
			await vi.waitFor(() => expect(endpoint.read().changes).toEqual({ email: 'earlier@example.com' }), {
				timeout: 2000,
			});

			const revision = endpoint.read().revision;
			const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
			try {
				earlier.runtime.container.setValue('email', 'stepped-back@example.com');
				await vi.waitFor(() => expect(endpoint.read().changes).toEqual({ email: 'stepped-back@example.com' }), {
					timeout: 2000,
				});
				expect(endpoint.read().revision).toBeGreaterThan(revision);
			} finally {
				clock.mockRestore();
			}
		});

		test('sends a cleared value as null and the whole list of an array whose rows changed, so no key overlaps another', async () => {
			const { to } = recordFetch();
			const runner = titledRunner(pages, packages, { navigator: {}, Blob });
			const { saveChangesAction, saveChanges } = runner.load('save-changes.ts') as {
				saveChangesAction: formsPackage.BuilderActionRegistration;
				saveChanges: Record<string, unknown>;
			};
			const engine = formsPackage
				.createFormEngine({
					elements: [InputElementContract, ArrayElementContract].map((contract) => ({
						...contract,
						render: () => null,
					})),
				})
				.extend({ actions: [saveChangesAction] });
			const config = engine.validateForm({
				id: 'contacts-form',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{ $type: 'input', id: 'city', name: 'city' },
							{
								$type: 'arrayElements',
								id: 'contacts',
								name: 'contacts',
								elements: [
									{ $type: 'input', id: 'email', name: 'email' },
									{ $type: 'input', id: 'note', name: 'note' },
								],
							},
						],
					},
				],
				actions: [saveChanges],
			});
			const runtime = formsPackage.createFormRuntime({
				engine,
				config,
				defaults: {
					city: 'Turin',
					contacts: [
						{ email: 'a', note: 'x' },
						{ email: 'b', note: 'y' },
					],
				},
				host: { focus: () => {} },
			});
			mounted.push(runtime.mount());
			const marked = () => Object.keys(runtime.container.getSnapshot().dirty).toSorted();
			const sent = async (count: number) => {
				await vi.waitFor(() => expect(to('/api/profile/changes')).toHaveLength(count), { timeout: 2000 });
				return to('/api/profile/changes')[count - 1]?.body;
			};

			runtime.container.setValue('city', undefined);
			expect(marked()).toEqual(['city']);
			expect(await sent(1)).toEqual({ city: null });

			runtime.container.reset();
			expect(await sent(2)).toEqual({});

			runtime.container.fieldArray('contacts').append({ email: 'c', note: 'z' });
			expect(marked()).toEqual(['contacts', 'contacts.2.email', 'contacts.2.note']);
			expect(await sent(3)).toEqual({
				contacts: [
					{ email: 'a', note: 'x' },
					{ email: 'b', note: 'y' },
					{ email: 'c', note: 'z' },
				],
			});

			runtime.container.reset();
			expect(await sent(4)).toEqual({});

			runtime.container.fieldArray('contacts').remove(0);
			expect(marked()).toEqual(['contacts', 'contacts.0.email', 'contacts.0.note']);
			expect(await sent(5)).toEqual({ contacts: [{ email: 'b', note: 'y' }] });

			runtime.container.reset();
			runtime.container.setValue('contacts.1.note', 'z');
			expect(marked()).toEqual(['contacts.1.note']);
			expect(await sent(7)).toEqual({ 'contacts.1.note': 'z' });
		});
	});

	describe('error-summary.ts', () => {
		test('shows the failing paths when Next is refused, and hides the summary when the step changes', async () => {
			recordFetch();
			const { runtime, view } = mountSignup();

			expect(await runtime.next()).toBe('invalid');
			await vi.waitFor(() => expect(view.show).toHaveBeenCalledWith(['email']));
			expect(view.hide).not.toHaveBeenCalled();

			runtime.container.setValue('email', 'ada@example.com');
			expect(await runtime.next()).toBe('moved');
			await vi.waitFor(() => expect(view.hide).toHaveBeenCalledTimes(1));
		});

		test('shows the failing paths when a submit is refused, and hides the summary when one starts', async () => {
			recordFetch();
			const { runtime, view } = mountSignup();
			runtime.container.setValue('email', 'ada@example.com');
			expect(await runtime.next()).toBe('moved');
			view.hide.mockClear();

			expect(await runtime.submit()).toBe('invalid');
			await vi.waitFor(() => expect(view.show).toHaveBeenCalledWith(['name']));
			expect(view.hide).not.toHaveBeenCalled();

			runtime.container.setValue('name', 'Ada');
			expect(await runtime.submit()).toBe('submitted');
			await vi.waitFor(() => expect(view.hide).toHaveBeenCalledTimes(1));
		});
	});

	describe('clear-draft.ts', () => {
		test('deletes the draft once when the form is reset', async () => {
			const { to } = recordFetch();
			const { runtime } = mountSignup();

			runtime.container.reset();

			await vi.waitFor(() => expect(to('/api/profile')).toHaveLength(1));
			expect(to('/api/profile')[0]?.method).toBe('DELETE');
			await new Promise((resolve) => setTimeout(resolve, 50));
			expect(to('/api/profile')).toHaveLength(1);
		});

		test('drops the save that still waits for its debounce, so the draft is not written back', async () => {
			const { to } = recordFetch();
			const { runtime, visit } = mountSignup();

			visit('email', 'ada@example.com');
			runtime.container.reset();
			await new Promise((resolve) => setTimeout(resolve, 600));

			expect(to('/api/profile').map((request) => request.method)).toEqual(['DELETE']);
		});

		test('aborts the save in flight, which passes its signal to fetch, before the delete is sent', async () => {
			const { to } = recordFetch((request) => request.method === 'PATCH');
			const { runtime, visit } = mountSignup();

			visit('email', 'ada@example.com');
			await vi.waitFor(() => expect(to('/api/profile')).toHaveLength(1), { timeout: 2000 });
			const patch = to('/api/profile')[0]!;
			expect(patch.method).toBe('PATCH');
			expect(patch.signal?.aborted).toBe(false);

			runtime.container.reset();

			expect(patch.signal?.aborted).toBe(true);
			await vi.waitFor(() =>
				expect(to('/api/profile').map((request) => request.method)).toEqual(['PATCH', 'DELETE']),
			);
		});
	});

	describe('report-abandoned.ts', () => {
		test('sends a beacon when a form the user touched unmounts', async () => {
			recordFetch();
			const { navigator, unmount, visit } = mountSignup();
			visit('email', 'ada@example.com');

			unmount();

			await vi.waitFor(() => expect(navigator.sendBeacon).toHaveBeenCalledTimes(1));
			const [url, body] = navigator.sendBeacon.mock.calls[0]!;
			expect(url).toBe('/api/abandoned');
			expect(JSON.parse(await (body as Blob).text())).toEqual({
				formId: 'signup',
				stepId: 'account',
				interactions: 1,
			});
		});

		test('sends nothing for a form nobody used', async () => {
			recordFetch();
			const { navigator, unmount, results } = mountSignup();

			unmount();
			await new Promise((resolve) => setTimeout(resolve, 50));

			expect(navigator.sendBeacon).not.toHaveBeenCalled();
			expect(results.map((entry) => entry.trigger)).not.toContain('form_unmount');
		});
	});
});
