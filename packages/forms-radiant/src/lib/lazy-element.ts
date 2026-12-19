import type { JsxRenderable } from '@ecopages/jsx';
import { isServer } from '@ecopages/radiant/is-server';
import { readControlName } from '@ecopages/radiant-ui/form';
import type { FormStateContainer, NativeValidity } from '@schema-engine/forms/state-container';
import { formHooks } from './form-hooks.js';
import { holdUnavailable, LOAD_FAILED_ATTRIBUTE, markLoadFailed } from './lazy-failure.js';
import { loggableError, logger } from './logger.js';

/** The widget of a lazy registration: the host tag it defines, and the load of the module that defines it. */
interface LazyHost {
	readonly tag: string;
	readonly load: () => Promise<void>;
}

/** The hosts of lazy registrations, by the `render` each registration holds. */
const lazyHosts = new WeakMap<object, LazyHost>();

/** The same hosts by tag, which the forms on the page look their printed hosts up by. */
const lazyHostsByTag = new Map<string, LazyHost>();

/**
 * A host held unavailable, and how to take that back: `release` is the state of a host whose widget is not defined yet,
 * and `unmarkFailed` is present once its module failed to load.
 */
interface HeldHost {
	readonly release: () => void;
	unmarkFailed?: () => void;
}

/** What is known of a form instance that holds a host unavailable: how to take each host's state back. */
interface FormHolds {
	container?: FormStateContainer;
	readonly hosts: Map<HTMLElement, HeldHost>;
	/**
	 * The paths of `container` whose native fact is a load fact of this instance, which is what a later report may
	 * withdraw: a control's report heard since takes its path out.
	 */
	reported: Set<string>;
	stop?: () => void;
}

/** The form instances that hold a host unavailable, which the page's retries and settling visit. */
const holding = new Map<Element, FormHolds>();

/** Looks for held hosts that are gone while any is held, and is the only observer of the page this module keeps. */
let sweeper: MutationObserver | undefined;

/**
 * The importers whose failure has been logged since one last succeeded, so the registrations that share an importer log
 * one failure of it, not one each.
 */
const loggedFailures = new WeakSet<() => Promise<unknown>>();

/** The loads in flight, by importer, so registrations that share an importer start it once. */
const inflight = new WeakMap<() => Promise<unknown>, Promise<unknown>>();

function start(importer: () => Promise<unknown>): Promise<unknown> {
	let attempt = inflight.get(importer);
	if (!attempt) {
		attempt = importer();
		inflight.set(importer, attempt);
		const done = (): void => {
			inflight.delete(importer);
		};
		attempt.then(done, done);
	}
	return attempt;
}

/** The tags whose definition the page is waiting for, so each is waited for once. */
const awaiting = new Set<string>();

/**
 * Releases the holds of a tag when it is defined by any import, not only by the load of its registration.
 *
 * @remarks
 * A host that upgrades in place, as a server-rendered one does, changes nothing a page observer would see, so the
 * definition itself is what is waited for.
 */
function releaseWhenDefined(tag: string): void {
	if (awaiting.has(tag)) return;
	awaiting.add(tag);
	customElements
		.whenDefined(tag)
		.then(() => {
			awaiting.delete(tag);
			settleAll();
		})
		.catch(() => awaiting.delete(tag));
}

/** The state of every form instance the page has bound, so a failure in a render the instance has not heard of yet is not lost. */
const instances = new WeakMap<Element, FormHolds>();

function holdsOf(instance: Element): FormHolds {
	let known = instances.get(instance);
	if (!known) {
		known = { hosts: new Map(), reported: new Set() };
		instances.set(instance, known);
	}
	return known;
}

/**
 * The load fact of each path a held host claims: the path the host is named for now, while it is on the page and its
 * widget is not defined.
 *
 * @remarks
 * The fact is one a platform control reports about its own value, so the field shows it as any other error, it blocks
 * submitting, and a formatter words it by its type, `loadPending` while the widget's module is on its way and
 * `loadFailed` once it did not load, with the host's tag in `params`. A claim ends the moment the tag is defined, not
 * when the hold is released, so what the widget says of itself is never answered over.
 */
function claims(known: FormHolds): Map<string, NativeValidity> {
	const claimed = new Map<string, NativeValidity>();
	for (const [host, held] of known.hosts) {
		if (!host.isConnected || customElements.get(host.localName) !== undefined) continue;
		const type = held.unmarkFailed ? 'loadFailed' : 'loadPending';
		claimed.set(readControlName(host), { type, params: { tag: host.localName } });
	}
	return claimed;
}

/**
 * `container` as the controls of `instance` write to it: what they report about a claimed path is answered with its load
 * fact, and everything else is the container's own.
 *
 * @remarks
 * A control whose widget is not defined cannot be read, so `rui-field` reports it valid, at registration and at every
 * sync, which would withdraw the load fact. Only while the instance is bound to `container` is anything answered: what a
 * replaced one hears, such as the withdrawals of the binding it loses, passes as it is. The other members are reached
 * through the prototype.
 */
function answeringStore(instance: Element, container: FormStateContainer): FormStateContainer {
	const reportNative: FormStateContainer['reportNative'] = (facts) => {
		const known = holdsOf(instance);
		if (known.container !== container) return container.reportNative(facts);
		const claimed = claims(known);
		const answered = Object.entries(facts).map(([path, fact]) => {
			const load = claimed.get(path);
			if (load) known.reported.add(path);
			else known.reported.delete(path);
			return [path, load ?? fact] as const;
		});
		container.reportNative(Object.fromEntries(answered));
	};
	return Object.create(container, { reportNative: { value: reportNative } }) as FormStateContainer;
}

/**
 * Makes the form's facts say what the held hosts say now: the load fact of each claimed path, and none for a path that
 * still has one of this instance's which no host claims any more.
 *
 * @remarks
 * A fact that is already recorded is a no-op, so this runs whenever the form may have dropped one, as a reset does. The
 * state container's contract has a host withdraw its fact when its control goes. The paths come from the hosts as they
 * are named when this runs, not as they were when they reported, because the facts of a container follow their row and
 * a row that moved renames the control: a path a surviving host claims is written, never withdrawn, so the second of two
 * rows keeps its fact when the first is removed, and a host that goes withdraws both the path it reported and the one it
 * is named for then (`gone`), so a host that was renamed leaves nothing behind at either. A host released because its
 * widget is defined is not among `gone`: its control takes its path over with its own report. A form instance that left
 * the page, as a whole page of a single-page app does, is settled the same way, so nothing here keeps it.
 */
function report(known: FormHolds, gone: readonly string[] = []): void {
	const { container } = known;
	if (!container) return;
	const claimed = claims(known);
	const facts: Record<string, NativeValidity | null> = {};
	for (const path of [...known.reported, ...gone]) if (!claimed.has(path)) facts[path] = null;
	for (const [path, fact] of claimed) facts[path] = fact;
	known.reported = new Set(claimed.keys());
	if (Object.keys(facts).length > 0) container.reportNative(facts);
}

/** Takes back the unavailable state of the hosts that loaded since, or left the page with their form, and withdraws their facts. */
function settle(instance: Element, known: FormHolds): void {
	const gone: string[] = [];
	let released = false;
	for (const [host, held] of known.hosts) {
		if (host.isConnected && customElements.get(host.localName) === undefined) continue;
		known.hosts.delete(host);
		held.unmarkFailed?.();
		held.release();
		released = true;
		if (!host.isConnected) gone.push(readControlName(host));
	}
	if (released) report(known, gone);
	if (known.hosts.size === 0) {
		known.stop?.();
		known.stop = undefined;
		holding.delete(instance);
		if (holding.size === 0) {
			sweeper?.disconnect();
			sweeper = undefined;
		}
	}
}

const settleAll = (): void => {
	for (const [instance, known] of holding) settle(instance, known);
};

/**
 * Holds every field control of `tag` in `scope` that is still undefined unavailable, in the form instance around it,
 * and marks it failed when `failed`.
 *
 * @remarks
 * A host with no field around it, such as the submission alert, is no control a visitor fills in and reports no fact,
 * so it is left as printed and loads on the next press, focus, bind or render. A host already held keeps its state,
 * and a failure only marks it as failed, so a retry that is under way never turns a failed host back into a pending one.
 */
function hold(scope: ParentNode, tag: string, failed: boolean): void {
	if (customElements.get(tag) !== undefined) return;
	for (const host of scope.querySelectorAll<HTMLElement>(tag)) {
		const instance = host.closest('se-form-instance');
		if (!instance || !host.closest('se-field')) continue;
		const known = holdsOf(instance);
		let held = known.hosts.get(host);
		if (!held) {
			held = { release: holdUnavailable(host) };
			known.hosts.set(host, held);
		}
		if (failed) held.unmarkFailed ??= markLoadFailed(host);
		holding.set(instance, known);
		releaseWhenDefined(tag);
		sweeper ??= observeRemovals();
		const root = instance.getRootNode();
		if (root instanceof ShadowRoot) sweeper.observe(root, { childList: true, subtree: true });
		watch(known);
		report(known);
	}
}

/**
 * Watches the page for a held host, or the form around it, being removed, which no event of the form announces.
 *
 * @remarks
 * One observer, held only while a host is: a form instance that leaves with its held host fires nothing on itself, and
 * the observer is what lets the page release it. It watches the document, and the shadow root of each held host's form
 * that has one, because a mutation inside a shadow root is not seen from the document.
 */
function observeRemovals(): MutationObserver {
	const observer = new MutationObserver(settleAll);
	observer.observe(document.documentElement, { childList: true, subtree: true });
	return observer;
}

/** Follows the state of a form with a held host, which a reset and a new value clear the facts of. */
function watch(known: FormHolds): void {
	if (known.stop) return;
	known.stop = known.container?.subscribe(() => report(known));
}

/**
 * The hosts a form instance holds that are not defined yet, loaded and held unavailable until they are: what a form a
 * server rendered needs to become live, and what keeps a field from taking input or submitting before its widget can
 * read it.
 */
function loadAndHold(instance: Element): void {
	for (const host of lazyHostsByTag.values()) {
		if (customElements.get(host.tag) === undefined && instance.querySelector(host.tag)) {
			hold(instance, host.tag, false);
			host.load().catch(() => undefined);
		}
	}
}

/** The form instances that have a container and are on the page, which a render of the client holds its fields in. */
const bound = new Set<Element>();

/**
 * A form instance has a container: holds the fields of its hosts that are not defined yet, in this container, and
 * loads their widgets.
 *
 * @remarks
 * A container that replaces the instance's earlier one is told to withdraw everything this instance reported to the
 * earlier one first, as a caller may still hold it.
 */
function onBound(instance: Element, container: FormStateContainer): void {
	const known = holdsOf(instance);
	known.stop?.();
	known.stop = undefined;
	if (known.container && known.container !== container) {
		const withdrawn: Record<string, null> = {};
		for (const path of known.reported) withdrawn[path] = null;
		if (known.reported.size > 0) known.container.reportNative(withdrawn);
		known.reported = new Set();
	}
	known.container = container;
	bound.add(instance);
	settle(instance, known);
	if (known.hosts.size > 0) watch(known);
	report(known);
	loadAndHold(instance);
}

/**
 * How many form instances the lazy entry holds on to as bound.
 *
 * @remarks Exists for the test that holds a form that left the page to being let go of.
 */
export function boundInstanceCount(): number {
	return bound.size;
}

/** The instances of the page that have a container, those that left the page dropped. */
function boundInstances(): Element[] {
	for (const instance of bound) if (!instance.isConnected) bound.delete(instance);
	return [...bound];
}

/**
 * A press, a focus, a click or a submit in a form tries again the load of every widget the form printed that is still
 * not defined, and holds the fields among them unavailable.
 *
 * @remarks
 * That is the failed fields, which also settle, the fields a render added since the form bound, which this reaches
 * before the visitor can edit or submit them, and the widgets that are no field, such as the submission alert, which no
 * state holds but which the form needs by the time it reports a submission.
 *
 * The click is what activates a submit button from the keyboard or with `click()`: Radiant UI turns it into the
 * submission itself and cancels the native `submit` event, so it is the last event the form hears before it
 * validates. All four run in the capture phase, before the form's own handlers, so the holds are reported before the
 * form syncs its controls and checks them. A sync that no event of the page precedes, such as a submit or a Next made
 * in code, is reached by the instance's own sync hook. The events are read through `composedPath`, so a form inside an open
 * shadow root is found as a light DOM one is.
 */
function retry(event: Event): void {
	const target = event.composedPath()[0];
	if (!(target instanceof Element)) return;
	const instance = target.closest('se-form-instance');
	if (instance) discover(instance);
}

/** Tries the load of the widgets of `instance` again, settles the hosts that loaded and holds the ones that have not. */
function discover(instance: Element): void {
	const known = holding.get(instance);
	if (known) settle(instance, known);
	loadAndHold(instance);
}

/**
 * Follows the forms of the page, once a lazy registration has been imported: the hosts a server printed are loaded
 * when their form binds, a field whose widget is not defined yet is held unavailable until it is, and one whose module
 * fails to load is marked failed.
 *
 * @remarks
 * This lives here and not in the form instance, so an app that registers no lazy widget carries none of it.
 */
function followForms(): void {
	if (isServer || typeof document === 'undefined') return;
	formHooks.bind = onBound;
	formHooks.sync = discover;
	formHooks.store = answeringStore;
	formHooks.release = (instance) => {
		bound.delete(instance);
	};
	document.addEventListener('pointerdown', retry, true);
	document.addEventListener('focusin', retry, true);
	document.addEventListener('click', retry, true);
	document.addEventListener('submit', retry, true);
}

followForms();

/**
 * The `render` of a lazy registration: the field markup of `view`, which prints the widget's host by its tag, and
 * the load of the module that defines the host.
 *
 * @remarks
 * The host upgrades in place when the module arrives, because `view` prints it by tag and the browser upgrades
 * every host of that tag it holds, so the widget a server rendered is upgraded the same way as one the client
 * rendered. A render on a server loads nothing: the markup a server prints must not depend on whether an earlier
 * request happened to start the load, so a server that wants the widget's markup awaits `loadLazyElements` first,
 * and a render that finds the widget not loaded warns once that it should.
 *
 * The client's render holds its host in a microtask, once per tag, because the host is not on the page while `render`
 * runs: the rows a form renders from default values come after the form bound, and no event of the page precedes them.
 *
 * A load that fails is forgotten, so the next render, the next bind of a form and a press, focus or submit inside the
 * form try again, and the first failure of an episode is logged once for the importer, not at each retry or for each
 * registration that shares it. Until the widget is defined the form holds the host unavailable, from the moment it
 * binds, or the client renders the field, or the visitor first presses, focuses or submits in it: see {@link holdUnavailable}, and marked failed once
 * the load has failed: see {@link markLoadFailed}.
 */
export function lazyRender<TConfig>(
	tag: string,
	importer: () => Promise<unknown>,
	view: (config: TConfig) => JsxRenderable,
): (config: TConfig) => JsxRenderable {
	let pending: Promise<void> | undefined;
	let warned = false;
	const load = (): Promise<void> => {
		pending ??= start(importer).then(
			() => {
				loggedFailures.delete(importer);
				if (!isServer) settleAll();
			},
			(error: unknown) => {
				pending = undefined;
				if (!loggedFailures.has(importer)) {
					loggedFailures.add(importer);
					logger.error(
						`The ${tag} widget did not load, so it is unavailable until it does`,
						loggableError(error),
					);
				}
				if (!isServer) for (const instance of boundInstances()) hold(instance, tag, true);
				throw error;
			},
		);
		return pending;
	};
	let scheduled = false;
	const holdRendered = (): void => {
		if (scheduled) return;
		scheduled = true;
		queueMicrotask(() => {
			scheduled = false;
			for (const instance of boundInstances()) hold(instance, tag, false);
		});
	};
	const render = (config: TConfig): JsxRenderable => {
		if (!isServer) {
			load().catch(() => undefined);
			holdRendered();
		} else if (!warned && customElements.get(tag) === undefined) {
			warned = true;
			logger.warn(
				`A server render found the ${tag} widget not loaded, so it prints the host without its control: await loadLazyElements(registrations) once before the first render`,
			);
		}
		return view(config);
	};
	const host = { tag, load };
	lazyHosts.set(render, host);
	lazyHostsByTag.set(tag, host);
	return render;
}

/** What a registration has of an element: the `render` that tells a lazy one. */
interface RegisteredElement {
	readonly render: unknown;
}

/**
 * The tag of the host a lazy registration's widget defines, or `undefined` for a registration that is not lazy.
 *
 * @remarks Exists for the test that holds each registration to the tag its view prints and its module defines.
 */
export function lazyHostTag(registration: RegisteredElement): string | undefined {
	const { render } = registration;
	return typeof render === 'function' ? lazyHosts.get(render)?.tag : undefined;
}

/**
 * Loads the widgets of the lazy registrations in `registrations`, which are the ones whose `render` came from
 * {@link lazyRender}, and resolves once their modules have defined their hosts.
 *
 * @remarks
 * A registration that is not lazy is skipped. Rejects when a module fails to load.
 */
export async function loadLazyElements(registrations: readonly RegisteredElement[]): Promise<void> {
	const hosts = registrations.flatMap(({ render }) => {
		const host = typeof render === 'function' ? lazyHosts.get(render) : undefined;
		return host ? [host] : [];
	});
	await Promise.all(hosts.map(({ load }) => load()));
}

export { LOAD_FAILED_ATTRIBUTE };
