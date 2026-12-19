import { safeParseStandardSchema } from '@schema-engine/registry';
import { foldFieldParticipation } from '../engine/value-validation.js';
import { isUnset } from '../engine/submission-schema.js';
import { BOUND_DEFAULT, boundDefaultOf } from '../lib/bound-default.js';
import { resolveFieldRef } from '../lib/field-ref.js';
import { walkNamedElements } from '../lib/field-scope.js';
import { logger } from '../lib/logger.js';
import { boundValueSchema, elementValueSchema } from '../lib/normalized-form-config.js';
import type { Restore } from '../state-container/ownership.js';
import { getValueAtPath } from '../lib/path-values.js';
import type { ElementRegistry } from '../registries/index.js';
import type { ContainerInternals } from '../state-container/create-form-state-container.js';
import { dirtyTree } from '../state-container/dirty.js';
import { nodeAt } from '../state-container/state-tree.js';
import { isWithin, reconcile, setIn, toInternal, type NullMap } from '../state-container/value-tree.js';
import { bindProps, destination, type BoundRender, type Destination, type PropCheck } from './bound-props.js';
import { boundIds, type BoundReaderSteps } from './bound-readers.js';
import { boundValueProps } from './bound-values.js';
import { pathText } from './evaluate.js';
import type { DerivedStoreSource } from './derived-store.js';
import { isDerivedReference, type DerivedReference, type FormDerivationInput } from './reference.js';
import { sameContent } from '../lib/same-content.js';
import type { DerivedResult } from './types.js';

type Registration = Parameters<typeof bindProps>[0];
type Read = (id: string) => DerivedResult | undefined;

/**
 * Moves a `defaultValue` that reads a derivation out of the keys of a normalized field element, into its mark.
 *
 * @remarks See `BOUND_DEFAULT`. The element is not frozen yet.
 */
export function moveBoundDefault(snapshot: object): void {
	const element = snapshot as { defaultValue?: unknown };
	const reference = element.defaultValue;
	if (!isDerivedReference(reference)) return;
	delete element.defaultValue;
	Object.defineProperty(element, BOUND_DEFAULT, { value: Object.freeze(reference) });
	Object.defineProperty(element, 'toJSON', { value: () => ({ ...element, defaultValue: reference }) });
}

/**
 * Whether a value may be the default of a field: its value declaration accepts it, or it is empty, which the start values
 * accept of every field.
 *
 * @remarks A declaration of a choice element with bound options reads the options its derivations answer now.
 */
const defaultCheck =
	(registration: Registration, element: Readonly<Record<string, unknown>>, read: Read): PropCheck =>
	(value) => {
		if (isUnset(value)) return { ok: true, value };
		try {
			const props = boundValueProps(registration, element, read);
			const schema = props ? boundValueSchema(element, props) : elementValueSchema(element);
			if (!schema) return { ok: true, value };
			const parsed = safeParseStandardSchema(schema, value);
			return parsed.success
				? { ok: true, value }
				: { ok: false, paths: parsed.error.issues.map((issue) => pathText(issue.path)) };
		} catch {
			return { ok: false, paths: [], reason: 'unchecked' };
		}
	};

/** What the field of `element` makes of the result its default is bound to. */
function defaultDestination(
	registration: Registration,
	element: Readonly<Record<string, unknown>>,
	reference: DerivedReference,
	read: Read,
): Destination {
	return destination(defaultCheck(registration, element, read), 'defaultValue', reference, read(reference.$from));
}

const rendered = new WeakMap<BoundRender, { readonly upstream: unknown; readonly render: BoundRender }>();

/**
 * The props an element renders with: its bound keys resolved, and for a field with a bound default
 * `derived.defaultValue`, the result as the field's value declaration took it.
 *
 * @remarks The same object comes back while neither the props nor a result they read has changed. The default itself is
 * no prop: the field holds it as its value.
 */
export function bindElement(
	registration: Registration,
	config: Readonly<Record<string, unknown>>,
	read: Read,
): BoundRender {
	const render = bindProps(registration, config, read);
	const reference = boundDefaultOf(config);
	if (!reference) return render;
	const upstream = read(reference.$from);
	const held = rendered.get(render);
	if (held && held.upstream === upstream) return held.render;
	const next: BoundRender = {
		...render,
		derived: {
			...render.derived,
			defaultValue: defaultDestination(registration, config, reference, read).result,
		},
	};
	rendered.set(render, { upstream, render: next });
	return next;
}

/** One field with a bound default: the first element of its path in document order. */
interface BoundDefaultField {
	readonly path: string;
	readonly element: Readonly<Record<string, unknown>>;
	readonly reference: DerivedReference;
}

/** The fields of the steps that bind their default, one for each path, in document order. */
function boundDefaultFields(steps: BoundReaderSteps): ReadonlyMap<string, BoundDefaultField> {
	const fields = new Map<string, BoundDefaultField>();
	for (const step of steps) {
		for (const { path, element } of walkNamedElements(step.elements)) {
			const reference = boundDefaultOf(element);
			if (reference && !fields.has(path)) {
				fields.set(path, { path, element: element as Readonly<Record<string, unknown>>, reference });
			}
		}
	}
	return fields;
}

/** What a runtime gives the bound defaults of its form besides the container. */
export interface BoundDefaultsStart {
	/** The application's `defaults`, whose value for a bound path wins until the inputs of its derivation change. */
	readonly given?: Readonly<Record<string, unknown>> | null;
	/** The values the form starts with. */
	readonly start: Readonly<Record<string, unknown>>;
	/** The values of the runtime this one replaces. */
	readonly previous?: Readonly<Record<string, unknown>>;
	/** The default of a path once its derivation has none to give: what the config alone gives it. */
	readonly fallback: (path: string) => unknown;
}

/** The default a field was given for the results of its derivation and of the options that judge it. */
interface Judged {
	readonly results: readonly (DerivedResult | undefined)[];
	readonly found: { readonly value: unknown };
}

/** What {@link createBoundDefaults} reads of the store. */
export interface BoundDefaultsSource {
	readonly steps: BoundReaderSteps;
	readonly registry: Pick<ElementRegistry, 'get'>;
	readonly entries: ReadonlyMap<string, FormDerivationInput>;
	readonly get: Read;
	/** Forgets what was held for a form that was reset since it was last read. */
	readonly sync: () => void;
	readonly read: () => DerivedStoreSource;
	/** Whether a derivation is unanswered only because nothing is mounted to ask for it. */
	readonly awaitsMount: (id: string) => boolean;
}

/** The bound defaults of one form over its container. */
export interface BoundDefaults {
	/** Moves each default, and the value of a field the user has not taken over, to what its derivation answers now. */
	readonly follow: () => void;
	/**
	 * Takes note of a write from outside the form, before it is committed, and gives the fields taken over once it is in: a
	 * field whose value it changes is the user's, unless it writes the current default.
	 */
	readonly written: (previousValues: NullMap, values: NullMap) => readonly string[] | undefined;
	/** See `holdOwnership`. */
	readonly hold: () => Restore;
	/**
	 * The derivations a check of `names` (every field when omitted) has to wait for: those that write a field it checks, and
	 * those that write a field one of them reads.
	 */
	readonly writers: (names: readonly string[] | undefined, exact: boolean) => string[];
	/** A reset to `values`: a bound path they give wins until the inputs of its derivation change. */
	readonly reset: (values: Readonly<Record<string, unknown>> | undefined) => void;
}

/**
 * Keeps the fields with a bound default at what their derivations answer.
 *
 * @remarks
 * A field is followed by the state it is in, not by the changes of a result: whatever its derivation answers is its
 * default, and its value while the user has not taken it over. A result that is `pending`, failed or waits for a mount
 * leaves the field as it is, as do options it is judged by that are still to come; a result with no answer, or one the
 * field refuses, gives it the default the config alone gives it. A hidden field is left as it is and reads no derivation.
 *
 * A field is the user's once a write from outside changes its value to one that is not its default, and until such a
 * write changes it back to its default, or the form is reset. A derivation never says whose a field is: an answer that
 * is the value the user wrote leaves it theirs, though `dirty`, which compares the value with the default, says no more.
 * The container holds whose each field is, in the `owned` of its snapshot. A runtime that replaces another, and a form
 * that starts from the snapshot of a server render, keep the fields it lists, and take those still not at their default
 * after the first answers.
 *
 * A value given for a bound path (by the application's `defaults` or by `reset(values)`) is pinned: it stays the default
 * until the values the derivation reads, through other derivations too, differ from those of the moment it was given.
 */
export function createBoundDefaults(
	source: BoundDefaultsSource,
	container: ContainerInternals,
	{ given, start, previous, fallback }: BoundDefaultsStart,
): BoundDefaults | undefined {
	const fields = boundDefaultFields(source.steps);
	if (fields.size === 0) {
		if (container.state().owned) container.commit({ owned: undefined });
		return undefined;
	}
	/** Each pinned field, with the values its derivation read when it was pinned. */
	const pins = new Map<string, { readonly field: BoundDefaultField; readonly was: unknown[] }>();
	const warned = new Set<string>();
	/** What each field was last given, for the results it was judged from. */
	const judged = new Map<string, Judged>();
	let following = false;

	/** The values of the fields a derivation reads, itself or through the derivations it reads. */
	const reads = (id: string, state: DerivedStoreSource, seen = new Set<string>()): unknown[] => {
		if (seen.has(id)) return [];
		seen.add(id);
		return Object.values(source.entries.get(id)?.inputs ?? {}).flatMap((input) => {
			if (isDerivedReference(input)) return reads(input.$from, state, seen);
			const path = resolveFieldRef(input);
			const taking = foldFieldParticipation(state.participation.fields, path);
			return [taking.hidden || taking.disabled ? undefined : getValueAtPath(state.values, path)];
		});
	};

	let pinning: readonly BoundDefaultField[] | undefined = [...fields.values()].filter(({ path }) => {
		const value = getValueAtPath(given ?? {}, path);
		return (
			value !== undefined &&
			sameContent(getValueAtPath(start, path), value) &&
			(previous === undefined || sameContent(getValueAtPath(previous, path), value))
		);
	});

	const dirtyNow = (path: string): boolean => nodeAt(container.state().dirty, path) !== undefined;
	const owns = (path: string): boolean => container.state().owned?.includes(path) === true;

	/** The fields taken over once `changes` say whose some of them are: the same list while it holds the same. */
	const ownedWith = (changes: ReadonlyMap<string, boolean>): readonly string[] | undefined => {
		const current = container.state().owned;
		const next = [...fields.keys()].filter((path) => changes.get(path) ?? owns(path));
		if (next.length === 0) return undefined;
		const same = current?.length === next.length && next.every((path, index) => current[index] === path);
		return same ? current : Object.freeze(next);
	};

	/** The fields the hydration lists whose values the form holds. */
	const carried = [...fields.keys()].filter(
		(path) =>
			owns(path) &&
			(previous === undefined ||
				sameContent(getValueAtPath(previous, path), getValueAtPath(container.state().values, path))),
	);
	container.commit({
		owned: ownedWith(new Map([...fields.keys()].map((path) => [path, carried.includes(path) || dirtyNow(path)]))),
	});
	let started = false;
	let restoring = false;

	/** Pins the paths waiting to be, against the values the form holds now, and lets go of those whose inputs moved. */
	const updatePins = (state: DerivedStoreSource): void => {
		if (pinning) {
			pins.clear();
			for (const field of pinning) {
				pins.set(field.path, { field, was: reads(field.reference.$from, state) });
			}
			pinning = undefined;
		}
		for (const [path, { field, was }] of pins) {
			if (!sameContent(was, reads(field.reference.$from, state))) pins.delete(path);
		}
	};

	const registrationOf = (field: BoundDefaultField): Registration =>
		source.registry.get(String(field.element.$type)) as Registration;

	const unanswered = (id: string): boolean => {
		const status = source.get(id)?.status;
		return status === 'pending' || (status === 'idle' && source.awaitsMount(id));
	};

	/** The default the field should have now, or `undefined` to leave it as it is. */
	const target = (field: BoundDefaultField): { readonly value: unknown } | undefined => {
		const { reference, element, path } = field;
		const upstream = source.get(reference.$from);
		const options = boundIds(element, source.registry);
		if (upstream?.status === 'error' || unanswered(reference.$from) || options.some(unanswered)) return undefined;
		const results = [upstream, ...options.map(source.get)];
		const held = judged.get(path);
		if (held && held.results.every((result, index) => result === results[index])) return held.found;
		const answered = defaultDestination(registrationOf(field), element, reference, source.get);
		const issue = !answered.accepted && answered.result.status === 'error' ? answered.result.issues[0] : undefined;
		if (issue && !warned.has(path)) {
			warned.add(path);
			logger.warn(`Field '${path}' drops the default derivation '${reference.$from}' answered: ${issue.type}.`);
		}
		const found = { value: answered.accepted ? answered.prop : fallback(path) };
		judged.set(path, { results, found });
		return found;
	};

	/**
	 * Moves the defaults of `moves`, and the values of the paths the user has not taken over; `false` when nothing moved.
	 */
	const move = (moves: ReadonlyArray<readonly [string, unknown]>): boolean => {
		let moved = false;
		for (const [path, value] of moves) {
			const { defaults } = container.state();
			const before = getValueAtPath(defaults, path);
			const next = reconcile(before, toInternal(value));
			if (Object.is(before, next)) continue;
			const after = setIn(defaults, path, next);
			moved = true;
			const previousValues = owns(path) ? undefined : container.write(path, next, after);
			if (previousValues) container.moved(path, previousValues);
			else container.commit({ defaults: after });
		}
		return moved;
	};

	/**
	 * Moves every default to what its derivation answers.
	 *
	 * @remarks A derivation may read a field another one writes, so one round may give the next new answers.
	 */
	const moveAll = (): void => {
		for (let round = 0; round <= fields.size; round += 1) {
			updatePins(source.read());
			const { participation } = source.read();
			const moves = [...fields.values()].flatMap((field): Array<[string, unknown]> => {
				if (pins.has(field.path) || foldFieldParticipation(participation.fields, field.path).hidden) return [];
				const found = target(field);
				return found ? [[field.path, found.value]] : [];
			});
			if (!move(moves)) return;
		}
	};

	/**
	 * Gives a field that follows the default it has now.
	 *
	 * @remarks A value put back is of the moment it was read, and {@link follow} writes a field only as its default moves.
	 */
	const takeDefault = (path: string): void => {
		const { defaults } = container.state();
		const previousValues = container.write(path, getValueAtPath(defaults, path), defaults);
		if (previousValues) container.moved(path, previousValues);
	};

	/** Lets go of the fields the first answers show to be at their default, which were taken over only for differing. */
	const settleStart = (): void => {
		if (started) return;
		started = true;
		const released = [...fields.keys()].filter((path) => !carried.includes(path) && !dirtyNow(path));
		container.commit({ owned: ownedWith(new Map(released.map((path) => [path, false]))) });
	};

	/**
	 * Moves the fields to what their derivations answer.
	 *
	 * @remarks The guard ends before the change is announced, so a write a subscriber makes on seeing it is followed too.
	 */
	const follow = (): void => {
		if (following || restoring) return;
		source.sync();
		container.batch(() => {
			following = true;
			try {
				moveAll();
				settleStart();
			} finally {
				following = false;
			}
		});
	};

	return {
		follow,
		written(previousValues, values) {
			const { defaults, owned } = container.state();
			if (restoring) return owned;
			const changes = new Map<string, boolean>();
			for (const path of fields.keys()) {
				const value = getValueAtPath(values, path);
				if (Object.is(getValueAtPath(previousValues, path), value)) continue;
				changes.set(path, dirtyTree(value, getValueAtPath(defaults, path)) !== undefined);
			}
			return ownedWith(changes);
		},
		hold() {
			const held = container.state().owned ?? [];
			return (paths, write) =>
				container.batch(() => {
					restoring = true;
					try {
						write();
					} finally {
						restoring = false;
					}
					const restored = [...fields.keys()].filter((path) => paths.some((above) => isWithin(path, above)));
					container.commit({
						owned: ownedWith(new Map(restored.map((path) => [path, held.includes(path)]))),
					});
					follow();
					restored.filter((path) => !owns(path)).forEach(takeDefault);
				});
		},
		writers(names, exact) {
			const state = source.read();
			updatePins(state);
			const participates = (path: string): boolean => {
				const taking = foldFieldParticipation(state.participation.fields, path);
				return !taking.hidden && !taking.disabled;
			};
			const ids = new Set<string>();
			const visit = (id: string): void => {
				if (ids.has(id)) return;
				ids.add(id);
				for (const input of Object.values(source.entries.get(id)?.inputs ?? {})) {
					if (isDerivedReference(input)) {
						visit(input.$from);
						continue;
					}
					const read = resolveFieldRef(input);
					for (const field of fields.values()) {
						if (isWithin(field.path, read)) waitFor(field);
					}
				}
			};
			/** A field still to be written waits for its default and for the options that judge it. */
			const waitFor = ({ path, element, reference }: BoundDefaultField): void => {
				if (pins.has(path) || owns(path) || !participates(path)) return;
				visit(reference.$from);
				boundIds(element, source.registry).forEach(visit);
			};
			for (const field of fields.values()) {
				const { path } = field;
				const checked =
					!names ||
					names.some((name) => (exact ? name === path : isWithin(path, name) || isWithin(name, path)));
				if (checked) waitFor(field);
			}
			return [...ids];
		},
		reset(values) {
			if (values) {
				pinning = [...fields.values()].filter(({ path }) => getValueAtPath(values, path) !== undefined);
			}
		},
	};
}
