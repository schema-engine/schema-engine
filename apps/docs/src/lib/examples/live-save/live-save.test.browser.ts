import { createRoot, type JsxRoot } from '@ecopages/jsx/client';
import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createLog, type Log, type LogEntry } from './log';
import { createMockServer, type MockRequest, type MockStore } from './mock-server.helper';
import { DraftForm, ProfileForm, SignupForm, showLog, type LiveSaveProps } from './live-save.radiant';

const roots: JsxRoot[] = [];

afterEach(() => {
	for (const root of roots.splice(0)) root.unmount();
	document.body.replaceChildren();
});

/** A store of its own, so no test finds the documents of another. */
function memoryStore(): MockStore {
	const items = new Map<string, string>();
	return {
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => void items.set(key, value),
		removeItem: (key) => void items.delete(key),
	};
}

interface Mounted {
	host: HTMLElement;
	list: HTMLElement;
	log: Log;
	/** The options of every request that reached the server, in the order they arrived. */
	inits: RequestInit[];
	unmount: () => void;
}

/** Renders one form of the example against a mock server, with a log of its own and the list that shows it. */
async function mount(
	form: (props: LiveSaveProps) => ReturnType<typeof DraftForm>,
	options: { delay?: (request: MockRequest) => number; store?: MockStore; ready: string },
): Promise<Mounted> {
	const server = createMockServer({ store: options.store ?? memoryStore(), delay: options.delay ?? (() => 100) });
	const inits: RequestInit[] = [];
	const fetch: LiveSaveProps['fetch'] = (input, init) => {
		inits.push(init ?? {});
		return server.fetch(input, init);
	};
	const host = document.createElement('div');
	const list = document.createElement('ol');
	document.body.append(host, list);
	const log = createLog();
	showLog(list, log);
	const root = createRoot(host);
	roots.push(root);
	root.render(form({ fetch, log }));
	await expect.poll(() => host.querySelector(options.ready)).toBeTruthy();
	return { host, list, log, inits, unmount: () => root.unmount() };
}

const lines = (log: Log, kind?: LogEntry['kind']) => log.entries.filter((entry) => !kind || entry.kind === kind);
const requests = (log: Log, text: string) => lines(log, 'request').filter((entry) => entry.text.startsWith(text));
const indexOf = (log: Log, text: string) => log.entries.findIndex((entry) => entry.text.startsWith(text));
const field = (host: HTMLElement, name: string) => host.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
const button = (host: HTMLElement, label: string) =>
	[...host.querySelectorAll('button')].find((candidate) => candidate.textContent?.includes(label))!;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const stored = (store: MockStore) => store.getItem('live-save:draft:autosave_draft');

describe('the draft form', () => {
	const draft = '/api/drafts/autosave_draft';
	test('saves one draft about 800 ms after the last key, and not one for each key', async () => {
		const { host, log } = await mount(DraftForm, { ready: 'textarea' });

		await userEvent.type(field(host, 'message'), 'hello');
		await expect.poll(() => requests(log, `PUT ${draft}`).length).toBe(1);

		const changes = lines(log, 'event').filter((entry) => entry.text.startsWith('form_change'));
		expect(changes).toHaveLength(5);
		const waited = requests(log, `PUT ${draft}`)[0]!.at - changes.at(-1)!.at;
		expect(waited).toBeGreaterThanOrEqual(780);
		expect(waited).toBeLessThan(1300);
		expect(requests(log, `PUT ${draft}`)[0]!.text).toContain('"message":"hello"');
		await pause(500);
		expect(requests(log, `PUT ${draft}`)).toHaveLength(1);
	});

	test('brings the saved draft back when the form is mounted again', async () => {
		const store = memoryStore();
		const first = await mount(DraftForm, { store, ready: 'textarea' });
		await userEvent.type(field(first.host, 'message'), 'hello');
		await expect.poll(() => stored(store)).toBe('{"message":"hello"}');
		first.unmount();

		const second = await mount(DraftForm, { store, ready: 'textarea' });
		await expect.poll(() => field(second.host, 'message').value).toBe('hello');
		expect(requests(second.log, `GET ${draft}`)).toHaveLength(1);
	});

	test('keeps what the visitor typed while the draft was on its way', async () => {
		const store = memoryStore();
		store.setItem('live-save:draft:autosave_draft', JSON.stringify({ name: 'Ada', message: 'old' }));
		const { host, log } = await mount(DraftForm, {
			store,
			ready: 'textarea',
			delay: ({ method }) => (method === 'GET' ? 400 : 100),
		});

		await userEvent.type(field(host, 'message'), 'new');
		await expect.poll(() => field(host, 'name').value).toBe('Ada');
		expect(field(host, 'message').value).toBe('new');
		expect(requests(log, `GET ${draft}`)).toHaveLength(1);
	});

	test('removes the draft once the note is sent, and does not write the empty form back', async () => {
		const store = memoryStore();
		const { host, log } = await mount(DraftForm, { store, ready: 'textarea' });
		await userEvent.type(field(host, 'name'), 'Ada');
		await userEvent.type(field(host, 'message'), 'hi');
		await expect.poll(() => stored(store)).toBe('{"name":"Ada","message":"hi"}');

		await userEvent.click(host.querySelector('button[type="submit"]')!);
		await expect.poll(() => stored(store)).toBeNull();
		await expect.poll(() => field(host, 'message').value).toBe('');
		expect(field(host, 'name').value).toBe('');
		await pause(1000);
		expect(stored(store)).toBeNull();
		expect(lines(log, 'request').map((entry) => entry.text.split(' {')[0])).toEqual([
			`GET ${draft}`,
			`PUT ${draft}`,
			'POST /api/messages',
			`DELETE ${draft}`,
		]);
	});

	test('aborts a slow save that a newer one replaces, and sends the newer one after it', async () => {
		const store = memoryStore();
		const { host, log } = await mount(DraftForm, {
			store,
			ready: 'textarea',
			delay: ({ method, count }) => (method === 'PUT' && count === 1 ? 1500 : 100),
		});

		await userEvent.type(field(host, 'message'), 'a');
		await expect.poll(() => requests(log, `PUT ${draft}`).length).toBe(1);
		await userEvent.type(field(host, 'message'), 'b');
		await expect.poll(() => requests(log, `PUT ${draft}`).length).toBe(2);

		const aborted = indexOf(log, `PUT ${draft} was aborted`);
		expect(aborted).toBeGreaterThan(-1);
		expect(aborted).toBeLessThan(log.entries.indexOf(requests(log, `PUT ${draft}`)[1]!));
		await expect.poll(() => stored(store)).toBe('{"message":"ab"}');
		expect(indexOf(log, `PUT ${draft} answered 200`)).toBeGreaterThan(aborted);
	});
});

/** Leaves the email field, by moving into the name. */
const leave = (host: HTMLElement) => userEvent.click(field(host, 'name'));

describe('the profile form', () => {
	test('sends no save for an email that is not valid', async () => {
		const store = memoryStore();
		const { host, log } = await mount(ProfileForm, { store, ready: 'input[name="email"]' });

		await userEvent.type(field(host, 'email'), 'not-an-email');
		await leave(host);
		await expect.poll(() => indexOf(log, 'field_commit email (not valid)')).toBeGreaterThan(-1);
		await pause(400);

		expect(requests(log, 'PATCH')).toEqual([]);
		expect(store.getItem('live-save:/api/profile')).toBeNull();
	});

	test('waits for the check of the address, then sends the valid email', async () => {
		const store = memoryStore();
		const { host, log } = await mount(ProfileForm, { store, ready: 'input[name="email"]' });

		await userEvent.type(field(host, 'email'), 'ada@example.com');
		await leave(host);
		await expect.poll(() => store.getItem('live-save:/api/profile')).toBe('{"email":"ada@example.com"}');

		const order = ['POST /api/check-email', 'field_commit email (valid)', 'PATCH /api/profile'].map((text) =>
			indexOf(log, text),
		);
		expect(order.every((position) => position > -1)).toBe(true);
		expect(order).toEqual(order.toSorted((a, b) => a - b));
		expect(indexOf(log, 'POST /api/check-email answered')).toBeLessThan(indexOf(log, 'field_commit email (valid)'));
	});

	test('an address the server says is taken is not valid, so it is not sent', async () => {
		const { host, log } = await mount(ProfileForm, { ready: 'input[name="email"]' });

		await userEvent.type(field(host, 'email'), 'taken@example.com');
		await leave(host);
		await expect.poll(() => indexOf(log, 'field_commit email (not valid)')).toBeGreaterThan(-1);
		await pause(400);
		expect(requests(log, 'PATCH')).toEqual([]);
	});

	test('commits the name and never saves it, as fields names only the email', async () => {
		const { host, log } = await mount(ProfileForm, { ready: 'input[name="email"]' });

		await userEvent.type(field(host, 'name'), 'Ada');
		await userEvent.click(field(host, 'email'));
		await expect.poll(() => indexOf(log, 'field_commit name (valid)')).toBeGreaterThan(-1);
		await pause(400);
		expect(requests(log, 'PATCH')).toEqual([]);
	});

	test('keeps two commits of the email in order: the second is sent after the first was answered', async () => {
		const store = memoryStore();
		const { host, log } = await mount(ProfileForm, {
			store,
			ready: 'input[name="email"]',
			delay: ({ method, count }) => (method === 'PATCH' && count === 1 ? 900 : 100),
		});

		await userEvent.type(field(host, 'email'), 'a@example.com');
		await leave(host);
		await expect.poll(() => requests(log, 'PATCH').length).toBe(1);
		await userEvent.clear(field(host, 'email'));
		await userEvent.type(field(host, 'email'), 'b@example.com');
		await leave(host);
		await expect.poll(() => requests(log, 'PATCH').length).toBe(2);

		expect(requests(log, 'PATCH')[0]!.text).toContain('a@example.com');
		expect(requests(log, 'PATCH')[1]!.text).toContain('b@example.com');
		expect(indexOf(log, 'PATCH /api/profile answered')).toBeLessThan(
			log.entries.indexOf(requests(log, 'PATCH')[1]!),
		);
		await expect.poll(() => store.getItem('live-save:/api/profile')).toBe('{"email":"b@example.com"}');
	});
});

const progress = 'PUT /api/progress';
const slowFirstSave = ({ method, count }: MockRequest) => (method === 'PUT' && count === 1 ? 1000 : 100);

async function fillAccount(host: HTMLElement) {
	await userEvent.type(field(host, 'name'), 'Ada');
	await userEvent.type(field(host, 'email'), 'ada@example.com');
}

describe('the signup form', () => {
	test('saves before the step changes when Next is pressed straight after typing', async () => {
		const { host, log, inits } = await mount(SignupForm, {
			ready: 'input[name="email"]',
			delay: slowFirstSave,
		});
		await fillAccount(host);

		await userEvent.click(button(host, 'Next'));
		await expect.poll(() => field(host, 'bio').checkVisibility()).toBe(true);

		const sent = indexOf(log, progress);
		expect(sent).toBeGreaterThan(-1);
		expect(sent).toBeLessThan(indexOf(log, 'step_leave account'));
		expect(indexOf(log, 'step_leave account')).toBeLessThan(indexOf(log, 'step_change profile'));
		expect(requests(log, progress)[0]!.text).toContain('"step":"account"');
		expect(requests(log, progress)[0]!.text).toContain('"email":"ada@example.com"');
		expect(lines(log, 'response').filter((entry) => entry.text.startsWith(progress))).toEqual([]);
		expect(inits[0]!.keepalive).toBe(false);
	});

	test('saves before the form is submitted when Join is pressed straight after typing', async () => {
		const { host, log } = await mount(SignupForm, { ready: 'input[name="email"]', delay: () => 100 });
		await fillAccount(host);
		await userEvent.click(button(host, 'Next'));
		await expect.poll(() => field(host, 'bio').checkVisibility()).toBe(true);
		await expect.poll(() => lines(log, 'response').length).toBe(1);

		await userEvent.type(field(host, 'bio'), 'Hello');
		await userEvent.click(host.querySelector('button[type="submit"]')!);
		await expect.poll(() => requests(log, 'POST /api/signups').length).toBe(1);

		const saves = requests(log, progress);
		expect(saves).toHaveLength(2);
		expect(saves[1]!.text).toContain('"bio":"Hello"');
		expect(log.entries.indexOf(saves[1]!)).toBeLessThan(indexOf(log, 'form_submit_start profile'));
	});

	test('starts the pending save when the form is removed, then runs form_unmount, which keeps its request alive', async () => {
		const { host, log, inits, unmount } = await mount(SignupForm, { ready: 'input[name="email"]' });
		await fillAccount(host);
		expect(requests(log, progress)).toEqual([]);

		unmount();
		await expect.poll(() => requests(log, progress).length).toBe(2);

		const [flushed, left] = requests(log, progress);
		expect(log.entries.indexOf(flushed!)).toBeLessThan(indexOf(log, 'form_unmount account'));
		expect(indexOf(log, 'form_unmount account')).toBeLessThan(log.entries.indexOf(left!));
		expect(left!.text).toBe(flushed!.text);
		expect(left!.text).toContain('"name":"Ada"');
		expect(inits.map((init) => init.keepalive)).toEqual([false, true]);
	});

	test('sends nothing when a form nobody touched is removed', async () => {
		const { log, unmount } = await mount(SignupForm, { ready: 'input[name="email"]' });
		unmount();
		await expect.poll(() => indexOf(log, 'form_unmount account')).toBeGreaterThan(-1);
		await pause(300);
		expect(requests(log, progress)).toEqual([]);
	});
});
