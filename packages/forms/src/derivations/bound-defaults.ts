import { safeParseStandardSchema } from '@schema-engine/registry';
import { foldFieldParticipation } from '../engine/value-validation.js';
import { isUnset } from '../engine/submission-schema.js';
import { BOUND_DEFAULT, boundDefaultOf } from '../lib/bound-default.js';
import { walkNamedElements } from '../lib/field-scope.js';
import { logger } from '../lib/logger.js';
import { boundValueSchema, elementValueSchema } from '../lib/normalized-form-config.js';
import { getValueAtPath } from '../lib/path-values.js';
import type { ElementRegistry } from '../registries/index.js';
import type { ContainerInternals } from '../state-container/create-form-state-container.js';
import { nodeAt } from '../state-container/state-tree.js';
import { isWithin, reconcile, setIn, toInternal } from '../state-container/value-tree.js';
import { bindProps, destination, type BoundRender, type Destination, type PropCheck } from './bound-props.js';
import type { BoundReaderSteps } from './bound-readers.js';
import { boundValueProps } from './bound-values.js';
import { pathText } from './evaluate.js';
import type { DerivedStoreSource } from './derived-store.js';
import { isDerivedReference, type DerivedReference, type FormDerivationInput } from './reference.js';
import { sameContent } from './same-content.js';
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
	/** Moves each default, and the value of a field the user has not changed, to what its derivation answers now. */
	readonly follow: () => void;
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
 * default, and its value while it is not dirty. A result that is `pending`, failed or waits for a mount leaves the field
 * as it is; one with no answer, or one the field refuses, gives it the default the config alone gives it. A hidden field
 * is left as it is and reads no derivation.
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
	if (fields.size === 0) return undefined;
	/** The values each pinned path's derivation read when it was pinned. */
	const pins = new Map<string, unknown[]>();
	const warned = new Set<string>();
	let following = false;

	/** The values of the fields a derivation reads, itself or through the derivations it reads. */
	const reads = (id: string, state: DerivedStoreSource, seen = new Set<string>()): unknown[] => {
		if (seen.has(id)) return [];
		seen.add(id);
		return Object.values(source.entries.get(id)?.inputs ?? {}).flatMap((input) => {
			if (isDerivedReference(input)) return reads(input.$from, state, seen);
			const path = input.replace(/^\$\./, '');
			const taking = foldFieldParticipation(state.participation.fields, path);
			return [taking.hidden || taking.disabled ? undefined : getValueAtPath(state.values, path)];
		});
	};

	let pinning: Iterable<string> | undefined = [...fields.keys()].filter((path) => {
		const value = getValueAtPath(given ?? {}, path);
		return (
			value !== undefined &&
			sameContent(getValueAtPath(start, path), value) &&
			(previous === undefined || sameContent(getValueAtPath(previous, path), value))
		);
	});

	/** Pins the paths waiting to be, against the values the form holds now, and lets go of those whose inputs moved. */
	const updatePins = (state: DerivedStoreSource): void => {
		if (pinning) {
			pins.clear();
			for (const path of pinning) pins.set(path, reads(fields.get(path)!.reference.$from, state));
			pinning = undefined;
		}
		for (const [path, was] of pins) {
			if (!sameContent(was, reads(fields.get(path)!.reference.$from, state))) pins.delete(path);
		}
	};

	const hidden = (path: string): boolean => foldFieldParticipation(source.read().participation.fields, path).hidden;

	const registrationOf = (field: BoundDefaultField): Registration =>
		source.registry.get(String(field.element.$type)) as Registration;

	/** The default the field should have now, or `undefined` to leave it as it is. */
	const target = (field: BoundDefaultField): { readonly value: unknown } | undefined => {
		const { reference, element, path } = field;
		const upstream = source.get(reference.$from);
		if (upstream?.status === 'pending' || upstream?.status === 'error') return undefined;
		if (upstream?.status === 'idle' && source.awaitsMount(reference.$from)) return undefined;
		const registration = registrationOf(field);
		const options = (registration.bindable ?? []).flatMap((key) => {
			const bound = element[key];
			return isDerivedReference(bound) ? [bound.$from] : [];
		});
		if (options.some((id) => source.get(id)?.status === 'pending')) return undefined;
		const answered = defaultDestination(registration, element, reference, source.get);
		if (answered.accepted) return { value: answered.prop };
		const issue = answered.result.status === 'error' ? answered.result.issues[0] : undefined;
		if (issue && !warned.has(path)) {
			warned.add(path);
			logger.warn(`Field '${path}' drops the default derivation '${reference.$from}' answered: ${issue.type}.`);
		}
		return { value: fallback(path) };
	};

	/** Moves the defaults of `moves`, and the values of the paths the user has not changed; `false` when nothing moved. */
	const move = (moves: ReadonlyArray<readonly [string, unknown]>): boolean => {
		let moved = false;
		for (const [path, value] of moves) {
			const { defaults, dirty } = container.state();
			const before = getValueAtPath(defaults, path);
			const next = reconcile(before, toInternal(value));
			if (Object.is(before, next)) continue;
			const after = setIn(defaults, path, next);
			moved = true;
			const previousValues = nodeAt(dirty, path) === undefined ? container.write(path, next, after) : undefined;
			if (previousValues) container.moved(path, previousValues);
			else container.commit({ defaults: after });
		}
		return moved;
	};

	return {
		follow() {
			if (following) return;
			following = true;
			try {
				source.sync();
				container.batch(() => {
					// A derivation may read a field another one writes, so one round may give the next new answers.
					for (let round = 0; round <= fields.size; round += 1) {
						updatePins(source.read());
						const moves = [...fields.values()].flatMap((field): Array<[string, unknown]> => {
							if (pins.has(field.path) || hidden(field.path)) return [];
							const found = target(field);
							return found ? [[field.path, found.value]] : [];
						});
						if (!move(moves)) return;
					}
				});
			} finally {
				following = false;
			}
		},
		writers(names, exact) {
			const state = source.read();
			updatePins(state);
			const { dirty } = container.state();
			const unsettled = (path: string): boolean => !pins.has(path) && nodeAt(dirty, path) === undefined;
			const ids = new Set<string>();
			const visit = (id: string): void => {
				if (ids.has(id)) return;
				ids.add(id);
				for (const input of Object.values(source.entries.get(id)?.inputs ?? {})) {
					if (isDerivedReference(input)) {
						visit(input.$from);
						continue;
					}
					const field = fields.get(input.replace(/^\$\./, ''));
					if (field && unsettled(field.path) && !hidden(field.path)) visit(field.reference.$from);
				}
			};
			for (const { path, reference } of fields.values()) {
				const checked =
					!names ||
					names.some((name) => (exact ? name === path : isWithin(path, name) || isWithin(name, path)));
				if (!checked || !unsettled(path)) continue;
				const taking = foldFieldParticipation(state.participation.fields, path);
				if (!taking.hidden && !taking.disabled) visit(reference.$from);
			}
			return [...ids];
		},
		reset(values) {
			if (values) pinning = [...fields.keys()].filter((path) => getValueAtPath(values, path) !== undefined);
		},
	};
}
