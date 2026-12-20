import type { FormEngineRuntime } from '../engine/form-engine.js';
import {
	DEFAULT_NOT_CHECKED,
	issuePath,
	type SubmissionSchema,
	type SubmissionSchemaConfig,
} from '../engine/submission-schema.js';
import { ELEMENT_CHILDREN_KEY, getElementChildren } from '../lib/element-children.js';
import {
	collectDefaultValues,
	createArrayRowDefault,
	flattenStepElements,
	usesScalarArrayItem,
	walkNamedElements,
	type DefaultConflict,
	type DefaultSource,
	type StrippedDefault,
} from '../lib/field-scope.js';
import { isPlainObject } from '../lib/is-plain-object.js';
import { logger } from '../lib/logger.js';
import { getElementContainerKind } from '../lib/normalized-form-config.js';
import { omitPaths } from '../lib/omit-paths.js';
import { getValueAtPath, setValueAtPath, templatePath } from '../lib/path-values.js';
import { buildSubmissionShape, type SubmissionShape } from '../lib/submission-shape.js';
import { selectFieldState } from '../state-container/selectors.js';
import type { FormStateSnapshot } from '../state-container/types.js';
import { join } from '../state-container/value-tree.js';

/** A default the form starts without, because its field refuses it or its value schema cannot check it. */
export interface DroppedDefault {
	/**
	 * The dotted path it was dropped at (`constraints.1.value`): the deepest the check knows, never above it. `(form)`
	 * when the whole object is refused, such as `defaults` that are not an object.
	 */
	readonly path: string;
	/** `defaultValues` for the application's, `config` for the config's own defaults merged under them. */
	readonly origin: 'defaultValues' | 'config';
	/** `mismatch` when the field refuses the value, `unchecked` when its value schema throws or is asynchronous. */
	readonly reason: 'mismatch' | 'unchecked';
	readonly message: string;
}

/** Two config defaults at the same level that reach one field with different values. */
export interface StartValuesConflict {
	/** The field's template path, without row indexes (`plans.plan`). */
	readonly field: string;
	/**
	 * The config key of the default used, as `validateForm` names a location (`steps.0.elements.1.defaultValue`). A
	 * default its field refuses is never kept: the next one in rank is.
	 */
	readonly kept: string;
	/** The config key of the default dropped for that field. */
	readonly dropped: string;
}

/** The values a form starts with, and what was dropped on the way there. */
export interface StartValuesCheck {
	readonly values: Record<string, unknown>;
	readonly dropped: readonly DroppedDefault[];
	readonly conflicts: readonly StartValuesConflict[];
}

/**
 * The `defaults` objects already reported for each config, `NO_DEFAULTS` standing in for none.
 *
 * @remarks
 * A renderer may compute the start values for its markup and then start its runtime from the same `defaults` (Forms
 * Radiant rendered in the browser does), and the warnings are given for the first of those computations only.
 */
const reported = new WeakMap<object, WeakSet<object>>();
const NO_DEFAULTS = {};

function firstReport(config: object, defaults: object): boolean {
	let seen = reported.get(config);
	if (!seen) {
		seen = new WeakSet();
		reported.set(config, seen);
	}
	if (seen.has(defaults)) return false;
	seen.add(defaults);
	return true;
}

/** The config path of every element in `config`, the form `validateForm` names an issue's location in. */
function configPaths(config: SubmissionSchemaConfig): Map<object, string> {
	const paths = new Map<object, string>();
	const visit = (elements: readonly unknown[], base: string) =>
		elements.forEach((element, index) => {
			if (typeof element !== 'object' || element === null || paths.has(element)) return;
			const path = `${base}.${index}`;
			paths.set(element, path);
			visit(getElementChildren(element) ?? [], `${path}.${ELEMENT_CHILDREN_KEY}`);
		});
	config.steps.forEach((step, index) => visit(step.elements ?? [], `steps.${index}.elements`));
	return paths;
}

/** Each conflict once for all the rows it reaches, with config keys for its two defaults. */
function describeConflicts(
	config: SubmissionSchemaConfig,
	conflicts: readonly DefaultConflict[],
): StartValuesConflict[] {
	if (!conflicts.length) return [];
	const paths = configPaths(config);
	const configKey = ({ element, key }: DefaultSource) => `${paths.get(element) ?? '(element)'}.${key}`;
	const described = new Map<string, StartValuesConflict>();
	for (const { name, kept, dropped } of conflicts) {
		const conflict = { field: templatePath(name), kept: configKey(kept), dropped: configKey(dropped) };
		described.set(`${conflict.field} ${conflict.kept} ${conflict.dropped}`, conflict);
	}
	return [...described.values()];
}

/**
 * What a partial parse of `values` refuses: each path once, and the keys `omitPaths` drops it by.
 *
 * @remarks
 * A default is a start the application or the config gave, not a submission: a mismatch is theirs, and a form that
 * cannot render until it is fixed would take the user's form down with it. A default is dropped at the deepest path the
 * check knows and nowhere above it: a leaf in a group or a row goes alone, and a row of a list of values keeps its place
 * with `''`. A default a value schema cannot check (it throws, or is asynchronous) goes too, because a default never
 * keeps the form from rendering. The field's own rules (a required one, say) then ask the user for the value.
 */
function refusals(
	schema: SubmissionSchema,
	values: Readonly<Record<string, unknown>>,
	origin: DroppedDefault['origin'],
): { dropped: DroppedDefault[]; keys: PropertyKey[][] } {
	const { issues } = schema.partial['~standard'].validate(values);
	if (!issues) return { dropped: [], keys: [] };
	const dropped = new Map<string, DroppedDefault>();
	for (const issue of issues) {
		const path = issuePath(issue) || '(form)';
		const reason = issue.message.startsWith(DEFAULT_NOT_CHECKED) ? 'unchecked' : 'mismatch';
		if (!dropped.has(path)) dropped.set(path, { path, origin, reason, message: issue.message });
	}
	const keys = issues.map((issue) =>
		(issue.path ?? []).map((segment) => (typeof segment === 'object' ? segment.key : segment)),
	);
	return { dropped: [...dropped.values()], keys };
}

/** What a new row of `list` holds with no default: `''` in a list of values (`[]` when its rows are lists), else `{}`. */
function emptyRow(list: object): unknown {
	const children = (getElementChildren(list) ?? []) as object[];
	if (!usesScalarArrayItem(list, children)) return {};
	return children[0] && getElementContainerKind(children[0]) === 'array' ? [] : '';
}

/**
 * Puts {@link emptyRow} in each row of `values` a default was dropped from and nothing fell back to.
 *
 * @remarks
 * The row keeps its place, so the other rows keep their indexes and row ids, and holds a value a form can serialize: a
 * hole would reach a server-rendered form's browser as `null` (the JSON of a hole), and a form rendered only in the
 * browser as `undefined`. A list of lists of values shares its template path with the list in its rows, so a list is
 * looked up by that path and the count of row indexes at its end (`matrix.0` is the inner list of `matrix`).
 */
function holdRowPlaces(config: SubmissionSchemaConfig, values: Record<string, unknown>, keys: PropertyKey[][]): void {
	let lists: Map<string, object> | undefined;
	for (const path of keys) {
		if (typeof path.at(-1) !== 'number') continue;
		const listPath = path.slice(0, -1).join('.');
		const rowPath = path.join('.');
		if (getValueAtPath(values, rowPath) !== undefined || !Array.isArray(getValueAtPath(values, listPath))) continue;
		lists ??= new Map(
			walkNamedElements(flattenStepElements(config.steps)).flatMap(
				({ path: name, element, arrayItemDepth = 0 }) =>
					getElementContainerKind(element) === 'array'
						? [[`${name} ${arrayItemDepth}`, element] as const]
						: [],
			),
		);
		const segments = listPath.split('.');
		const unnamedRows = segments.length - 1 - segments.findLastIndex((segment) => !/^\d+$/.test(segment));
		const list = lists.get(`${templatePath(listPath)} ${unnamedRows}`);
		setValueAtPath(values, rowPath, list ? emptyRow(list) : '');
	}
}

/**
 * The values a form starts with, and every default dropped on the way: `defaults` checked against a partial of
 * `engine.submissionSchema(config)`, merged over the config's own defaults (each field's `defaultValue`, its
 * containers' defaults and the rows a list starts with), and the merge checked again. It logs nothing, so an authoring
 * tool can show the result; `collectStartValues` is its `values`, with the warnings written from it.
 *
 * @remarks
 * Among config defaults the outer one wins: a group's record `defaultValue`, a list's own rows and a list's
 * `initialValues` (for a new row) beat a field's own `defaultValue` for what they give, and a field's own fills the
 * rest. That is not a conflict. Two defaults at the same level (one name in two steps) are: the first in document order
 * is used, key by key, and each is listed in `conflicts`. A conflict a `defaults` entry decides (it gives the field a
 * value, or its rows end before a row a list's own `defaultValue` gives) is not listed, since the dropped default
 * would never be used.
 *
 * A refused default is not a value: the ranking above is among the defaults the fields accept. A dropped `defaults`
 * entry falls back to the config's default. A dropped config default is left out of that default alone, and the merge
 * runs again, so the next default in rank gives the path its value: a field's own `defaultValue` under a group's that
 * its field refuses, the second of two at one level, or the `defaults` entry (`defaults` were checked before the
 * merge, so a path the merge breaks was broken by the config). A path is dropped as deep as the check knows: a cell of
 * a row goes alone, and a row of a list of values with nothing else to start from keeps its place with `''`, the value
 * a new row holds with no default, so the rows keep their indexes. A list whose value is refused, with nothing to fall
 * back to, starts with no rows, not `minItems` of them. `defaults` of `null` is no defaults, as `undefined` is: an
 * element property that was never set holds `null`.
 */
export function checkStartValues(
	engine: Pick<FormEngineRuntime, 'submissionSchema'>,
	config: SubmissionSchemaConfig,
	defaults?: Readonly<Record<string, unknown>> | null,
): StartValuesCheck {
	const schema = engine.submissionSchema(config);
	const source = defaults ?? {};
	const application = refusals(schema, source, 'defaultValues');
	const given = omitPaths(source, application.keys);
	const elements = flattenStepElements(config.steps);
	const stripped: StrippedDefault[] = [];
	const dropped = new Map<string, DroppedDefault>();
	const keys: PropertyKey[][] = [];
	for (;;) {
		const merged = collectDefaultValues(elements, given, stripped);
		const own = refusals(schema, merged.values, 'config');
		for (const entry of own.dropped) if (!dropped.has(entry.path)) dropped.set(entry.path, entry);
		keys.push(...own.keys);
		const parts = own.keys.flatMap((path) => merged.providerOf(path.join('.')) ?? []);
		if (!parts.length) {
			const values = own.keys.length ? omitPaths(merged.values, own.keys) : merged.values;
			holdRowPlaces(config, values, [...application.keys, ...keys]);
			return {
				values,
				dropped: [...application.dropped, ...dropped.values()],
				conflicts: describeConflicts(config, merged.conflicts),
			};
		}
		stripped.push(...parts);
	}
}

/**
 * Each dropped default as `'path': message`.
 *
 * @remarks
 * A config default is named once at its template path (`items.a`), since one child `defaultValue` refused in every
 * seeded row is one mistake in the config, not one per row.
 */
function listed(found: readonly DroppedDefault[]): string[] {
	const named = new Map<string, string>();
	for (const { path, origin, message } of found) {
		const at = origin === 'config' ? templatePath(path) : path;
		if (!named.has(at)) named.set(at, `'${at}': ${message}`);
	}
	return [...named.values()];
}

/** Writes the warnings and errors of `check` to the console. */
function report({ dropped, conflicts }: StartValuesCheck): void {
	const of = (origin: DroppedDefault['origin'], reason: DroppedDefault['reason']) =>
		dropped.filter((entry) => entry.origin === origin && entry.reason === reason);
	const log = (origin: DroppedDefault['origin']) => {
		const label = origin === 'defaultValues' ? 'defaultValues' : 'defaultValue or initialValues';
		const unchecked = of(origin, 'unchecked');
		const mismatched = of(origin, 'mismatch');
		if (unchecked.length) {
			logger.error(
				`The ${label} of these fields could not be checked and are dropped: ${listed(unchecked).join(', ')}.`,
			);
		}
		if (mismatched.length) {
			logger.warn(
				`The ${label} of these fields do not match what the form declares and are dropped: ${listed(mismatched).join(', ')}.`,
			);
		}
	};
	log('defaultValues');
	if (conflicts.length) {
		const pairs = conflicts.map(({ field, kept, dropped: lost }) => `'${field}': ${kept} over ${lost}`);
		logger.warn(
			`These fields have two config defaults at the same level, and the first in document order is used: ${pairs.join(', ')}.`,
		);
	}
	log('config');
}

/**
 * The values a form starts with: the `values` of {@link checkStartValues}, whose drops and conflicts are written to the
 * console as warnings (an error for a default that cannot be checked).
 *
 * @remarks
 * `createFormRuntime` starts its container from these values, and a renderer that renders a form before or without a
 * runtime (a server render) starts from them too, so its markup holds what the runtime will. `collectInitialValues` is
 * the same merge without the checks and the warnings. The same `defaults` object (or none) computed again for the same
 * config is not reported again.
 */
export function collectStartValues(
	engine: Pick<FormEngineRuntime, 'submissionSchema'>,
	config: SubmissionSchemaConfig,
	defaults?: Readonly<Record<string, unknown>> | null,
): Record<string, unknown> {
	const check = checkStartValues(engine, config, defaults);
	if (firstReport(config, defaults ?? NO_DEFAULTS)) report(check);
	return check.values;
}

/** The value `next` holds where `before` held `value`: see {@link carryValues}. */
function carryNode(
	before: SubmissionShape | undefined,
	next: SubmissionShape,
	value: unknown,
	start: unknown,
	path: string,
	keep: (path: string, value: unknown) => boolean,
): unknown {
	if (before?.kind !== next.kind) return start;
	if (next.kind !== 'object' && before.element?.$type !== next.element?.$type) return start;
	if (next.kind === 'field') return keep(path, value) ? value : start;
	if (next.kind === 'array' && before.kind === 'array') {
		if (!Array.isArray(value) || !keep(path, value)) return start;
		const rows: readonly unknown[] = Array.isArray(start) ? start : [];
		const scalar = usesScalarArrayItem(next.element, (getElementChildren(next.element) ?? []) as object[]);
		return value.map((row: unknown, index) =>
			carryNode(
				before.row,
				next.row,
				row,
				index < rows.length ? rows[index] : createArrayRowDefault(next.element, scalar),
				join(path, String(index)),
				keep,
			),
		);
	}
	if (next.kind !== 'object' || before.kind !== 'object' || !isPlainObject(value ?? start)) return start;
	const carried: Record<string, unknown> = isPlainObject(start) ? { ...start } : {};
	for (const [key, shape] of Object.entries(next.fields)) {
		const held = (value as Record<string, unknown> | null | undefined)?.[key];
		const kept = carryNode(before.fields[key], shape, held, carried[key], join(path, key), keep);
		if (kept === undefined) delete carried[key];
		else carried[key] = kept;
	}
	return carried;
}

/**
 * The values a form starts with when its config changes while it is in use: `start`, the values the new config starts
 * with, holding what the user changed under the previous config wherever the new config still has that field.
 *
 * @remarks
 * A value is carried when the user changed it (its path is dirty in `previous.snapshot`, or listed in its `owned`, where
 * a field the user emptied stays empty) and the new config has a field at the same path with the same `$type`. A named group or a dotted name is followed into, so a field keeps its value
 * by its path, whatever moved around it. A list whose path and `$type` survive keeps its rows, and inside each row a
 * child keeps its value by the same rule: a child added to the rows starts each kept row from its default, and a
 * removed one is dropped. Everything else starts as on a first mount: a removed field is dropped with its value, a field
 * whose `$type` changed and a new field start from their defaults, and so does a field the user never changed, so an
 * edited `defaultValue` shows.
 *
 * A carried value the new field's value schema refuses (a select option that is gone, a rating above a lowered `max`)
 * starts from its default too: the control could not show it, and a submission holding it would fail as
 * `valueMismatch`, a broken element contract the user cannot fix. A default the field refuses as well (a row added past
 * the rows the new config starts with takes an unchecked row default) is dropped as `checkStartValues` drops one: a cell
 * goes alone and a row of a list of values keeps its place. A value only the new rules refuse is kept, and validation
 * reports it.
 */
export function carryValues(
	engine: Pick<FormEngineRuntime, 'submissionSchema'>,
	config: SubmissionSchemaConfig,
	start: Readonly<Record<string, unknown>>,
	previous: { readonly config: SubmissionSchemaConfig; readonly snapshot: FormStateSnapshot },
): Record<string, unknown> {
	const before = buildSubmissionShape(previous.config.steps);
	const next = buildSubmissionShape(config.steps);
	const carry = (refused: ReadonlySet<string>) =>
		carryNode(
			before,
			next,
			previous.snapshot.values,
			start,
			'',
			(path, value) =>
				!refused.has(path) &&
				(previous.snapshot.owned?.includes(path) === true ||
					(value !== undefined && selectFieldState(previous.snapshot, path).isDirty)),
		) as Record<string, unknown>;
	const schema = engine.submissionSchema(config);
	const carried = carry(new Set());
	const first = refusals(schema, carried, 'config').keys;
	if (!first.length) return carried;
	const fallen = carry(new Set(first.map((path) => path.join('.'))));
	const { keys } = refusals(schema, fallen, 'config');
	if (!keys.length) return fallen;
	const values = omitPaths(fallen, keys);
	holdRowPlaces(config, values, keys);
	return values;
}
