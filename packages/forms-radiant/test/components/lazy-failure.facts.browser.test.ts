import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { holdUnavailable, waitersForUpgrade } from '@/lib/lazy-failure';
import { formHooks } from '@/lib/form-hooks';
import type { FormStateContainer } from '@schema-engine/forms/state-container';
import { lazyRender, loadLazyElements } from '@/lib/lazy-element';

/**
 * The facts the lazy registrations report to a form, held to what is reported and when: the form here is a stand-in
 * that records `reportNative` and `subscribe`, and the widget is a probe, so nothing else in the page can report or
 * withdraw a fact in its place.
 */
const TAG = 'x-lazy-probe';

const logged = () => vi.mocked(console.error).mock.calls.length;

const network = { online: false };
const probe = {
	render: lazyRender(
		TAG,
		() => {
			if (!network.online) return Promise.reject(new Error('offline'));
			customElements.define(TAG, class extends HTMLElement {});
			return Promise.resolve();
		},
		() => null,
	),
};

/**
 * The observers of the whole page that exist while a test runs, which is the one the lazy registrations keep while a
 * failure is held. Every other observer is left alone.
 */
function watchPageObservers(): Set<MutationObserver> {
	const live = new Set<MutationObserver>();
	const Original = MutationObserver;
	vi.stubGlobal(
		'MutationObserver',
		class extends Original {
			observe(target: Node, options?: MutationObserverInit): void {
				if (target === document.documentElement) live.add(this);
				super.observe(target, options);
			}
			disconnect(): void {
				live.delete(this);
				super.disconnect();
			}
		},
	);
	return live;
}

/** The facts of the last report a container heard, from its stand-in's recorded calls. */
const lastFacts = (container: { reportNative: ReturnType<typeof vi.fn> }): unknown =>
	container.reportNative.mock.calls.at(-1)?.[0];

function createContainer() {
	const listeners = new Set<() => void>();
	return {
		reportNative: vi.fn(),
		subscribe: vi.fn((listener: () => void) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		}),
		notify: () => listeners.forEach((listener) => listener()),
		listeners,
	};
}

let instance: HTMLElement;
let host: HTMLElement;

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
	instance = document.createElement('se-form-instance');
	host = document.createElement(TAG);
	host.setAttribute('name', 'probe');
	host.setAttribute('tabindex', '-1');
	const field = document.createElement('se-field');
	field.append(host);
	instance.append(field);
	document.body.append(instance);
});

afterEach(() => {
	instance.remove();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

function bind(container: ReturnType<typeof createContainer>): void {
	formHooks.bind?.(instance, container as unknown as FormStateContainer);
}

async function failToLoad(container: ReturnType<typeof createContainer>): Promise<void> {
	bind(container);
	await expect.poll(() => host.hasAttribute('data-load-failed')).toBe(true);
}

test('a widget that is not defined when the form binds is reported as loadPending, and a failure replaces the fact with loadFailed', async () => {
	const container = createContainer();

	await failToLoad(container);

	expect(container.reportNative).toHaveBeenNthCalledWith(1, { probe: { type: 'loadPending', params: { tag: TAG } } });
	expect(container.reportNative).toHaveBeenLastCalledWith({ probe: { type: 'loadFailed', params: { tag: TAG } } });
});

test.each(['pointerdown', 'focusin', 'click', 'submit'])(
	'a field a render adds after the form bound is held pending at the first %s in the form',
	(type) => {
		const container = createContainer();
		bind(container);
		const late = document.createElement(TAG);
		late.setAttribute('name', 'late');
		const field = document.createElement('se-field');
		field.append(late);
		instance.append(field);
		expect(container.reportNative).not.toHaveBeenCalledWith(
			expect.objectContaining({ late: expect.anything() }),
			expect.anything(),
		);

		late.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));

		expect(container.reportNative).toHaveBeenLastCalledWith({
			probe: { type: 'loadPending', params: { tag: TAG } },
			late: { type: 'loadPending', params: { tag: TAG } },
		});
	},
);

test('a widget defined by some other import releases its hold, with no load of ours and no change to the page', async () => {
	const tag = 'x-lazy-elsewhere';
	const elsewhere = {
		render: lazyRender(
			tag,
			() => new Promise<void>(() => undefined),
			() => null,
		),
	};
	expect(elsewhere.render).toBeTypeOf('function');
	const container = createContainer();
	const other = document.createElement(tag);
	other.setAttribute('name', 'elsewhere');
	const field = document.createElement('se-field');
	field.append(other);
	instance.append(field);
	bind(container);
	await expect
		.poll(() => container.reportNative)
		.toHaveBeenCalledWith(expect.objectContaining({ elsewhere: expect.objectContaining({ type: 'loadPending' }) }));

	customElements.define(tag, class extends HTMLElement {});

	await expect.poll(() => lastFacts(container)).toMatchObject({ elsewhere: null });
});

test('a widget that sets its own role, tabindex and aria-disabled when it is defined keeps them when the hold is released', async () => {
	const tag = 'x-lazy-owner';
	expect(
		lazyRender(
			tag,
			() => new Promise<void>(() => undefined),
			() => null,
		),
	).toBeTypeOf('function');
	const container = createContainer();
	const owner = document.createElement(tag);
	owner.setAttribute('name', 'owner');
	const field = document.createElement('se-field');
	field.append(owner);
	instance.append(field);
	bind(container);
	await expect.poll(() => owner.getAttribute('role')).toBe('group');

	customElements.define(
		tag,
		class extends HTMLElement {
			connectedCallback(): void {
				this.setAttribute('role', 'spinbutton');
				this.setAttribute('tabindex', '5');
				this.setAttribute('aria-disabled', 'false');
			}
		},
	);

	await expect.poll(() => lastFacts(container)).toMatchObject({ owner: null });
	expect(owner.getAttribute('role')).toBe('spinbutton');
	expect(owner.getAttribute('tabindex')).toBe('5');
	expect(owner.getAttribute('aria-disabled')).toBe('false');
});

test('a widget that fails to load is reported to the form as a loadFailed fact for its field', async () => {
	const container = createContainer();

	await failToLoad(container);

	expect(container.reportNative).toHaveBeenCalledWith({ probe: { type: 'loadFailed', params: { tag: TAG } } });
	expect(host.getAttribute('aria-disabled')).toBe('true');
});

test('a form that clears its facts is told again, and a form bound anew is told too', async () => {
	const first = createContainer();
	await failToLoad(first);
	first.reportNative.mockClear();

	first.notify();

	expect(first.reportNative).toHaveBeenCalledWith({ probe: { type: 'loadFailed', params: { tag: TAG } } });

	const second = createContainer();
	bind(second);

	expect(second.reportNative).toHaveBeenCalledWith({ probe: { type: 'loadFailed', params: { tag: TAG } } });
	expect(first.listeners.size).toBe(0);
	expect(second.listeners.size).toBe(1);
});

test('a host renamed before the form binds anew leaves nothing at its old path in the container it replaces', async () => {
	const first = createContainer();
	await failToLoad(first);

	host.setAttribute('name', 'renamed');
	bind(createContainer());

	expect(first.reportNative).toHaveBeenLastCalledWith({ probe: null });
});

test('two hosts that claim one path keep its fact until the last of them goes', async () => {
	const container = createContainer();
	const twin = document.createElement(TAG);
	twin.setAttribute('name', 'probe');
	const field = document.createElement('se-field');
	field.append(twin);
	instance.append(field);
	await failToLoad(container);

	host.closest('se-field')!.remove();
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(container.reportNative).not.toHaveBeenLastCalledWith({ probe: null });

	twin.closest('se-field')!.remove();

	await expect.poll(() => container.reportNative).toHaveBeenLastCalledWith({ probe: null });
});

test('a hold released while a Radiant UI element inside it never defines leaves no callback waiting for it', () => {
	const inner = 'x-never-defined';
	const outer = document.createElement('div');
	outer.append(document.createElement(inner));
	const release = holdUnavailable(outer);
	expect(waitersForUpgrade(inner)).toBe(1);

	release();

	expect(waitersForUpgrade(inner)).toBe(0);
});

test('a form bound anew is no longer held by the container it replaces, whose facts are withdrawn', async () => {
	const first = createContainer();
	await failToLoad(first);

	bind(createContainer());

	expect(first.reportNative).toHaveBeenLastCalledWith({ probe: null });
});

/** What `container` hears when the controls of the instance report `facts` to the store the form is connected to. */
function heard(container: ReturnType<typeof createContainer>, facts: Record<string, unknown>): unknown {
	const store = formHooks.store?.(instance, container as unknown as FormStateContainer);
	store?.reportNative(facts as never);
	return lastFacts(container);
}

const pending = (tag: string) => ({ type: 'loadPending', params: { tag } });

test('what the controls report for the path of a held host is answered with its load fact, and other paths pass', () => {
	const container = createContainer();
	bind(container);
	const late = document.createElement(TAG);
	late.setAttribute('name', 'late');
	const field = document.createElement('se-field');
	field.append(late);
	instance.append(field);
	late.dispatchEvent(new Event('pointerdown', { bubbles: true }));

	const facts = { probe: null, late: { type: 'valueMissing' }, other: null };

	expect(heard(container, facts)).toEqual({ probe: pending(TAG), late: pending(TAG), other: null });
	expect(heard(createContainer(), facts)).toEqual(facts);
});

/** A host of a tag of its own, held in the instance, whose module never arrives by the registration's load. */
function holdElsewhere(tag: string, name: string): HTMLElement {
	lazyRender(
		tag,
		() => new Promise<void>(() => undefined),
		() => null,
	);
	const other = document.createElement(tag);
	other.setAttribute('name', name);
	const field = document.createElement('se-field');
	field.append(other);
	instance.append(field);
	return other;
}

test('a control that reports once its widget is defined is heard as it is, and the release does not withdraw it', async () => {
	const tag = 'x-lazy-takeover';
	const other = holdElsewhere(tag, 'taken');
	const container = createContainer();
	bind(container);
	await expect.poll(() => other.getAttribute('role')).toBe('group');
	const verdict = { taken: { type: 'badInput' } };
	expect(heard(container, verdict)).toEqual({ taken: pending(tag) });
	container.reportNative.mockClear();

	customElements.define(tag, class extends HTMLElement {});
	expect(heard(container, verdict)).toEqual(verdict);

	await expect.poll(() => other.hasAttribute('role')).toBe(false);
	for (const [facts] of container.reportNative.mock.calls.slice(1)) expect(facts).not.toHaveProperty('taken');
});

/**
 * A container that keeps the facts by path and renames them with the rows, as the state container does, and
 * records what it held after each report.
 */
function createRowContainer() {
	const held = new Map<string, unknown>();
	const listeners = new Set<() => void>();
	const history: string[][] = [];
	const record = () => history.push([...held.keys()].toSorted());
	return {
		held,
		history,
		listeners,
		reportNative: vi.fn((facts: Record<string, unknown>) => {
			const before = JSON.stringify([...held]);
			for (const [path, fact] of Object.entries(facts)) {
				if (fact === null) held.delete(path);
				else held.set(path, fact);
			}
			if (JSON.stringify([...held]) === before) return;
			record();
			listeners.forEach((listener) => listener());
		}),
		subscribe: (listener: () => void) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		removeRow0: () => {
			const survivor = held.get('rows.1');
			held.clear();
			if (survivor) held.set('rows.0', survivor);
			record();
		},
	};
}

test('removing the first row of two held fields leaves the second row held, with its fact never withdrawn', async () => {
	const container = createRowContainer();
	const rows = ['rows.0', 'rows.1'].map((name) => {
		const row = document.createElement(TAG);
		row.setAttribute('name', name);
		const field = document.createElement('se-field');
		field.append(row);
		instance.append(field);
		return row;
	});
	host.closest('se-field')!.remove();
	bind(container as unknown as ReturnType<typeof createContainer>);
	await expect.poll(() => [...container.held.keys()].toSorted()).toEqual(['rows.0', 'rows.1']);

	container.removeRow0();
	const marker = container.history.length;
	rows[1]!.setAttribute('name', 'rows.0');
	rows[0]!.closest('se-field')!.remove();

	await expect.poll(() => rows.map((row) => row.isConnected)).toEqual([false, true]);
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect([...container.held.keys()]).toEqual(['rows.0']);
	expect(container.history.slice(marker).every((keys) => keys.includes('rows.0'))).toBe(true);
});

test('a failed host that leaves the page withdraws its fact, and the form is no longer followed', async () => {
	const container = createContainer();
	await failToLoad(container);

	host.remove();

	await expect.poll(() => container.reportNative).toHaveBeenLastCalledWith({ probe: null });
	expect(container.listeners.size).toBe(0);
});

test('a whole form instance that leaves the page with its failed host is released, and its fact withdrawn', async () => {
	const pageObservers = watchPageObservers();
	const container = createContainer();
	await failToLoad(container);
	expect(pageObservers.size).toBe(1);

	instance.remove();

	await expect.poll(() => container.listeners.size).toBe(0);
	expect(container.reportNative).toHaveBeenLastCalledWith({ probe: null });
	expect(pageObservers.size).toBe(0);
});

test('the fact is withdrawn at the path the control has then, as the facts of a form follow their row', async () => {
	const container = createContainer();
	await failToLoad(container);

	host.setAttribute('name', 'rows.0.probe');
	host.remove();

	await expect.poll(() => lastFacts(container)).toMatchObject({ probe: null, 'rows.0.probe': null });
});

test('a failed load is logged once, however many times it is tried again', async () => {
	const container = createContainer();
	await failToLoad(container);
	const attempts = vi.mocked(console.error).mock.calls.length;

	for (let tries = 0; tries < 3; tries += 1) {
		await loadLazyElements([probe]).catch(() => undefined);
	}

	expect(vi.mocked(console.error).mock.calls.length).toBe(attempts);
});

test('a failed host with no field around it is left as printed, with no fact', async () => {
	const container = createContainer();
	const bare = document.createElement(TAG);
	instance.append(bare);
	await failToLoad(container);

	for (const name of ['data-load-failed', 'data-rui-control', 'aria-disabled', 'tabindex', 'role']) {
		expect(bare.hasAttribute(name), name).toBe(false);
	}
	for (const [facts, ...rest] of container.reportNative.mock.calls) {
		expect(Object.keys(facts)).toEqual(['probe']);
		expect(rest).toEqual([]);
	}
});

test('registrations that share an importer start it once and log its failure once, and again when a later failure follows a success', async () => {
	const load = { online: false };
	const starts = vi.fn();
	const shared = () => {
		starts();
		return load.online ? Promise.resolve() : Promise.reject(new Error('offline'));
	};
	const lazy = (tag: string) => ({ render: lazyRender(tag, shared, () => null) });
	const [first, second, third] = ['x-lazy-one', 'x-lazy-two', 'x-lazy-three'].map(lazy);

	await loadLazyElements([first!, second!]).catch(() => undefined);
	expect(logged()).toBe(1);
	expect(starts).toHaveBeenCalledTimes(1);

	load.online = true;
	await loadLazyElements([second!]);
	load.online = false;
	await loadLazyElements([third!]).catch(() => undefined);

	expect(logged()).toBe(2);
});

test('a load that succeeds, whoever started it, withdraws the fact and gives the host back as it was', async () => {
	const pageObservers = watchPageObservers();
	const container = createContainer();
	await failToLoad(container);
	expect(pageObservers.size).toBe(1);
	network.online = true;

	await loadLazyElements([probe]);
	expect(pageObservers.size).toBe(0);

	expect(container.reportNative).toHaveBeenLastCalledWith({ probe: null });
	expect(host.hasAttribute('data-load-failed')).toBe(false);
	expect(host.hasAttribute('aria-disabled')).toBe(false);
	expect(host.getAttribute('tabindex')).toBe('-1');
	expect(container.listeners.size).toBe(0);
});
