import { getElementContainerKind } from './normalized-form-config.js';
import { getElementChildren } from './element-children.js';
import { clonePlainValue, getValueAtPath, mergeDefaults, setValueAtPath } from './path-values.js';
import { isReservedPathKey } from './reserved-path-keys.js';
import { isPlainObject } from './is-plain-object.js';
import { omitAt } from './omit-paths.js';

/**
 * Shared field-path semantics for React and Radiant renderers.
 *
 * Configuration describes a field. Location (`address`, `contacts.0`) is a
 * render-time scope. Containers must not clone configs to change paths.
 */

export type FieldNameStrategy = 'join' | 'replace';

export interface FieldScope {
	/** Parent object or array-item path, e.g. `address` or `contacts.0`. */
	readonly namePrefix?: string;
	/**
	 * `join` (fieldset / object array items): `${prefix}.${child.name}`.
	 * `replace` (scalar array items): the prefix is the field name.
	 */
	readonly nameStrategy?: FieldNameStrategy;
	/**
	 * Stable instance identity for this render (array item id, not index).
	 * Used for HTML ids and React keys so removal does not reuse ids.
	 */
	readonly instanceId?: string;
}

export function getElementName(element: object): string | undefined {
	if (!('name' in element) || typeof element.name !== 'string' || element.name.length === 0) {
		return undefined;
	}
	return element.name;
}

export function getElementId(element: object): string | undefined {
	if (!('id' in element) || typeof element.id !== 'string' || element.id.length === 0) {
		return undefined;
	}
	return element.id;
}

export function composeFieldName(element: object, scope?: FieldScope): string | undefined {
	const childName = getElementName(element);
	const prefix = scope?.namePrefix;
	const strategy = scope?.nameStrategy ?? 'join';

	if (strategy === 'replace') {
		return prefix;
	}

	if (!childName) {
		return undefined;
	}

	return prefix ? `${prefix}.${childName}` : childName;
}

/**
 * The path the form's participation keys a rendered element by: its rendered `name`, else its own `name`, else its
 * `id` under the enclosing path, else the enclosing path.
 *
 * @remarks
 * It follows `walkNamedElements` with `fallbackToId`, which the participation walk uses, so a static element without a
 * name still follows its constraints through its `id`. One with neither reads the state of the path around it, `''`
 * at the top, where no entry hides or disables it.
 */
export function composeParticipationPath(element: object, name: string | undefined, enclosing: string | undefined) {
	const id = getElementId(element);
	return name ?? getElementName(element) ?? (id ? (enclosing ? `${enclosing}.${id}` : id) : (enclosing ?? ''));
}

export function composeFieldId(element: object, scope?: FieldScope): string | undefined {
	const childId = getElementId(element);
	if (!childId) return undefined;
	return scope?.instanceId ? `${childId}_${scope.instanceId}` : childId;
}

function getElementType(element: object): string {
	return '$type' in element && typeof element.$type === 'string' ? element.$type : 'element';
}

/**
 * The render keys of the elements of one list, in order.
 *
 * @remarks
 * A key names the field and not its position, so a renderer that gets a new config keeps the element of each field that
 * is still in the list, wherever others were inserted, removed or moved around it. It names a field as the config change rule
 * does: by its `$type` and its `name`, or its `id` when it has no name, so a field that changed its `$type` is another
 * one. The one field of a scalar row is named by its row, as its path is. Elements the config does not tell apart, such as two fields of one name or notes with neither, are counted.
 */
export function composeElementKeys(elements: readonly object[], scope?: FieldScope): string[] {
	const seen = new Map<string, number>();
	return elements.map((element) => {
		const place = scope?.nameStrategy === 'replace' ? '' : (getElementName(element) ?? getElementId(element) ?? '');
		const identity = `${getElementType(element)}:${place}`;
		const nth = seen.get(identity) ?? 0;
		seen.set(identity, nth + 1);
		return `${scope?.instanceId ? `${scope.instanceId}:` : ''}${identity}:${nth}`;
	});
}

/**
 * The render key of one element at `index` of its list.
 *
 * @deprecated Use {@link composeElementKeys}. This key holds the index, so a field remounts when another is inserted
 * or removed before it.
 */
export function composeElementKey(element: object, index: number, scope?: FieldScope): string {
	const type = getElementType(element);
	const id = getElementId(element);
	const childIdentity = id ?? `${type}_${index}`;
	if (scope?.instanceId) {
		return `${scope.instanceId}:${childIdentity}`;
	}
	return `${id ?? type}_${index}`;
}

export function arrayItemScope(
	arrayName: string,
	index: number,
	instanceId: string,
	options?: { readonly scalar?: boolean; readonly parentInstanceId?: string },
): FieldScope & { readonly namePrefix: string } {
	return {
		namePrefix: `${arrayName}.${index}`,
		nameStrategy: options?.scalar ? 'replace' : 'join',
		instanceId: options?.parentInstanceId ? `${options.parentInstanceId}:${instanceId}` : instanceId,
	};
}

export function objectFieldScope(objectName: string, parent?: Pick<FieldScope, 'instanceId'>): FieldScope {
	return {
		namePrefix: objectName,
		nameStrategy: 'join',
		instanceId: parent?.instanceId,
	};
}

export interface FieldOverlay {
	/** Render-time field path, wins over the config's own `name`. */
	readonly name?: string;
	/** Render-time HTML id, wins over the config's own `id`. */
	readonly id?: string;
	/** Stable array-item identity forwarded to nested containers. */
	readonly instanceId?: string;
}

/**
 * Apply render-time field overlays on top of a frozen normalized element.
 * The frozen config is not cloned by containers; this shallow overlay is the
 * only permitted name/id/instanceId override, applied at render time.
 */
export function applyFieldOverlay<T extends object>(config: T, overlay?: FieldOverlay): T {
	if (!overlay) return config;
	return {
		...config,
		...(overlay.name !== undefined ? { name: overlay.name } : {}),
		...(overlay.id !== undefined ? { id: overlay.id } : {}),
		...(overlay.instanceId !== undefined ? { instanceId: overlay.instanceId } : {}),
	} as T;
}

/**
 * Whether the rows of an array element are scalars (`tags.0`) rather than objects (`users.0.name`).
 *
 * @remarks
 * The config alone decides, so validation, dependencies, the submission shape and the form's values type agree. An
 * array with one child has scalar rows (the row is the child's value, and rows that are arrays of their own are the
 * same boundary) unless something in the config says its rows are records: an `initialValues` record on the element,
 * a record default on the child, or a child that is a container of its own (a group), whose children make the row.
 * Values never decide: `defaultValues` with object rows for a one-child array that declares none of those do not
 * match the form, and the runtime drops them when it is created.
 */
export function usesScalarArrayItem(element: object, children: readonly object[]): boolean {
	if (children.length !== 1) return false;
	const child = children[0];
	if (!child) return false;
	if (getElementChildren(child)?.length && getElementContainerKind(child) !== 'array') return false;
	return (
		!isRecord('initialValues' in element ? element.initialValues : undefined) && !isRecord(getDefaultValue(child))
	);
}

export interface NamedElementNode<T extends object = object> {
	readonly path: string;
	readonly element: T;
	readonly hasChildren: boolean;
	/** Number of unnamed array item boundaries between this node and its path. */
	readonly arrayItemDepth?: number;
}

/**
 * Walk named elements depth-first, composing dotted paths the same way
 * fieldsets do at render time (`address.street`). Array indices are not
 * expanded here — consumers expand templates against live values.
 * @param fallbackToId Use authored ids for unnamed constrained elements.
 */
export function walkNamedElements<T extends object>(
	elements: readonly T[],
	basePath = '',
	fallbackToId = false,
): NamedElementNode<T>[] {
	return walkScopedElements(elements, basePath, false, 0, fallbackToId);
}

function walkScopedElements<T extends object>(
	elements: readonly T[],
	basePath: string,
	replace = false,
	arrayItemDepth = 0,
	fallbackToId = false,
): NamedElementNode<T>[] {
	const nodes: NamedElementNode<T>[] = [];
	for (const element of elements) {
		const name = getElementName(element) ?? (fallbackToId ? getElementId(element) : undefined);
		if (!name && !replace) continue;
		const path = replace ? basePath : basePath ? `${basePath}.${name}` : name!;
		const children = getElementChildren(element) as T[] | undefined;
		const hasChildren = Boolean(children?.length);
		nodes.push({ path, element, hasChildren, ...(arrayItemDepth > 0 ? { arrayItemDepth } : {}) });
		if (children?.length) {
			const scalarArrayItems =
				getElementContainerKind(element) === 'array' && usesScalarArrayItem(element, children);
			nodes.push(
				...walkScopedElements(
					children,
					path,
					scalarArrayItems,
					scalarArrayItems ? arrayItemDepth + 1 : 0,
					fallbackToId,
				),
			);
		}
	}
	return nodes;
}

/** The template paths of the list containers among `nodes`, which path expansion reads to give a list without rows no row paths. */
export function listTemplatePaths(nodes: readonly NamedElementNode[]): ReadonlySet<string> {
	return new Set(
		nodes.flatMap(({ path, element, hasChildren }) =>
			hasChildren && getElementContainerKind(element) === 'array' ? [path] : [],
		),
	);
}

export function walkLeafFields<T extends object>(elements: readonly T[], basePath = ''): NamedElementNode<T>[] {
	return walkNamedElements(elements, basePath).filter((node) => !node.hasChildren);
}

function getDefaultValue(element: object): unknown {
	if (!('defaultValue' in element)) return undefined;
	return (element as { defaultValue?: unknown }).defaultValue;
}

function treeHasDefaultValue(element: object): boolean {
	if (getDefaultValue(element) !== undefined) return true;
	const children = getElementChildren(element);
	return (
		children?.some((child) => typeof child === 'object' && child !== null && treeHasDefaultValue(child)) ?? false
	);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Where the config holds a default: an element's own `defaultValue`, or the `initialValues` of a list for its rows. */
export interface DefaultSource {
	readonly element: object;
	readonly key: 'defaultValue' | 'initialValues';
}

/** A default the config places at a field path. */
interface FieldDefault {
	readonly name: string;
	readonly defaultValue: unknown;
	readonly source: DefaultSource;
}

/** The config defaults of a form, in document order. */
interface ConfigDefaults {
	readonly defaults: FieldDefault[];
	/**
	 * `''` for a leaf, or `[]` for a list, standing in for a field of a seeded row that has no default: it fills only a
	 * path no default reaches.
	 */
	readonly placeholders: { readonly name: string; readonly value: '' | readonly [] }[];
}

/**
 * A part of one config default to leave out, because its field refused it: `path`, relative to the default (`''` for
 * all of it), of the default at `index` in the document-order list of a form's defaults.
 */
export interface StrippedDefault {
	readonly index: number;
	readonly path: string;
}

/** Two config defaults that reach the field at `name` with different values: `kept` is used there, `dropped` is not. */
export interface DefaultConflict {
	readonly name: string;
	readonly kept: DefaultSource;
	readonly dropped: DefaultSource;
	/** The path `dropped` is placed at. */
	readonly droppedAt: string;
}

/**
 * @remarks
 * Defaults are plain config data, so their JSON tells them apart; two records that differ only in key order count as
 * different, which costs a warning, never a value.
 */
function sameValue(a: unknown, b: unknown): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * `top` over `base`, record by record and row by row: a key or a row of `top` replaces the same one of `base`, and the
 * others of `base` stay. `overridden` holds the path, relative to both, of every different value of `base` that `top`
 * replaced (`''` for the whole value).
 */
function layer(base: unknown, top: unknown): { value: unknown; overridden: string[] } {
	if (top === undefined) return { value: base, overridden: [] };
	if (Array.isArray(base) && Array.isArray(top)) {
		const overridden: string[] = [];
		const value = Array.from({ length: Math.max(base.length, top.length) }, (_, index) => {
			const merged = layer(base[index], top[index]);
			overridden.push(...merged.overridden.map((path) => joinPath(String(index), path)));
			return merged.value;
		});
		return { value, overridden };
	}
	if (!isPlainObject(base) || !isPlainObject(top)) {
		return { value: top, overridden: base !== undefined && !sameValue(base, top) ? [''] : [] };
	}
	const value: Record<string, unknown> = Object.create(null);
	const overridden: string[] = [];
	for (const [key, entry] of Object.entries(base)) {
		if (!isReservedPathKey(key)) value[key] = entry;
	}
	for (const [key, entry] of Object.entries(top)) {
		if (isReservedPathKey(key)) continue;
		const merged = layer(value[key], entry);
		value[key] = merged.value;
		overridden.push(...merged.overridden.map((path) => joinPath(key, path)));
	}
	return { value, overridden };
}

const joinPath = (base: string, path: string) => (path ? `${base}.${path}` : base);

const pathDepth = (name: string) => name.split('.').length;

/** The path a row is built at by {@link createArrayRowDefault}, outside any form. */
const ROW = 'row';

function seededRowCount(element: object, rows: readonly unknown[] | undefined): number {
	const { minItems = 0 } = getListBounds(element);
	const children = (getElementChildren(element) ?? []) as object[];
	return Math.max(rows?.length ?? 0, minItems, !rows && children.some(treeHasDefaultValue) ? 1 : 0);
}

/**
 * Value of one new row of an array container.
 *
 * @remarks
 * The row follows the priority of {@link resolveFieldDefaults}: the container's record `initialValues` beats a named
 * child's own `defaultValue` for the keys it gives, and inside a group child the group's `defaultValue` beats a field's
 * own. A child's `defaultValue` fills the rest, a leaf no default reaches is `''`, and an array child starts with the
 * rows a default around it gives it, or else its {@link seedArrayRows}. A scalar row ({@link usesScalarArrayItem}) is
 * the single child's default, without `initialValues`.
 */
export function createArrayRowDefault(element: object, scalar: boolean): unknown {
	const found: ConfigDefaults = { defaults: [], placeholders: [] };
	const rowPath = `${ROW}.0`;
	collectRowDefaults(element, {}, found, arrayItemScope(ROW, 0, ROW, { scalar }), true, undefined);
	return getValueAtPath(resolveFieldDefaults(found).values, rowPath) ?? (scalar ? '' : {});
}

/** How many rows a list may hold. */
export interface ListBounds {
	readonly minItems?: number;
	readonly maxItems?: number;
}

/** The row bounds an element declares: its `minItems` and `maxItems` attributes, where they are numbers. */
export function getListBounds(element: object): ListBounds {
	const { minItems, maxItems } = element as { minItems?: unknown; maxItems?: unknown };
	return {
		...(typeof minItems === 'number' ? { minItems } : {}),
		...(typeof maxItems === 'number' ? { maxItems } : {}),
	};
}

/**
 * Rows of an array container: `rows` padded with {@link createArrayRowDefault}
 * up to `minItems`.
 *
 * @remarks
 * Without `rows`, an array seeds `minItems` rows, and at least one when any
 * descendant declares a `defaultValue`. Supplied rows are returned as given, not merged
 * with child defaults.
 */
export function seedArrayRows(element: object, rows: readonly unknown[] | undefined, scalar: boolean): unknown[] {
	return Array.from({ length: seededRowCount(element, rows) }, (_, index) =>
		rows && index < rows.length ? rows[index] : createArrayRowDefault(element, scalar),
	);
}

/**
 * @remarks
 * `reaching` is the value the defaults around the row give it (the row of a list's own `defaultValue`, say), read for
 * the rows of a list inside it. A seeded row of a list of records starts from the list's `initialValues`.
 */
function collectRowDefaults(
	element: object,
	userDefaults: Record<string, unknown>,
	found: ConfigDefaults,
	itemScope: ReturnType<typeof arrayItemScope>,
	seeded: boolean,
	reaching: unknown,
): void {
	const children = (getElementChildren(element) ?? []) as object[];
	const initialValues = 'initialValues' in element ? element.initialValues : undefined;
	const fromInitialValues = seeded && itemScope.nameStrategy !== 'replace' && isPlainObject(initialValues);
	if (fromInitialValues) {
		found.defaults.push({
			name: itemScope.namePrefix,
			defaultValue: initialValues,
			source: { element, key: 'initialValues' },
		});
	}
	collectScopedDefaults(
		children,
		userDefaults,
		found,
		itemScope,
		seeded,
		fromInitialValues ? initialValues : reaching,
	);
}

/**
 * `own` without the rows past the end of each list `outer` gives at the same place, since the outer default sets the
 * row count.
 */
function cutRows(own: unknown, outer: unknown): unknown {
	if (Array.isArray(own) && Array.isArray(outer)) {
		return own.slice(0, outer.length).map((row, index) => cutRows(row, outer[index]));
	}
	if (!isPlainObject(own) || !isPlainObject(outer)) return own;
	return Object.fromEntries(Object.entries(own).map(([key, entry]) => [key, cutRows(entry, outer[key])]));
}

/**
 * Field defaults using the same path composition as renderers: fieldsets join (`address.street`), and arrays seed
 * item indices and follow the renderer scalar-item strategy (`tags.0` vs `contacts.0.name`).
 *
 * @remarks
 * Child defaults fill every row a list is given: by provider `defaultValues`, by a default that reaches it from a
 * container around it, or by its own `defaultValue`, in that order. A row seeded by {@link seedArrayRows} also gets
 * the container's `initialValues` and a placeholder for each field without a default. A container's own default loses
 * the rows past the lists the defaults around it and the provider give ({@link cutRows}), so a row the provider's list
 * leaves to `minItems` is seeded like a new row. `seeded` is true inside a row the config seeds
 * rather than one a list is given: such a row also gets placeholders, and an array in it seeds its own rows.
 * `reaching` is the value the defaults of the containers around `elements` give them, relative to `scope`; it decides
 * only which rows a list is given, since those defaults are placed themselves. A container's `defaultValue` of `null`
 * is none, as an element property that was never set holds `null`.
 */
function collectScopedDefaults(
	elements: readonly object[],
	userDefaults: Record<string, unknown>,
	found: ConfigDefaults,
	scope: FieldScope | undefined,
	seeded: boolean,
	reaching: unknown,
): void {
	for (const element of elements) {
		const children = getElementChildren(element) as object[] | undefined;
		const path = composeFieldName(element, scope);
		if (!path) continue;
		const name = scope?.nameStrategy === 'replace' ? undefined : getElementName(element);
		const around = name === undefined ? reaching : getValueAtPath(reaching, name);
		const declared = getDefaultValue(element);
		const own =
			children?.length && declared === null
				? undefined
				: cutRows(cutRows(declared, around), getValueAtPath(userDefaults, path));
		const source: DefaultSource = { element, key: 'defaultValue' };

		if (getElementContainerKind(element) === 'array' && children?.length) {
			const given = getValueAtPath(userDefaults, path);
			const rows = [given, around, own].find(Array.isArray);
			if (own !== undefined) found.defaults.push({ name: path, defaultValue: own, source });
			if (seeded) found.placeholders.push({ name: path, value: [] });
			const scalar = usesScalarArrayItem(element, children);
			const reached = layer(own, around).value;
			for (let index = 0; index < seededRowCount(element, rows); index += 1) {
				const itemScope = arrayItemScope(path, index, `seed-${index}`, {
					scalar,
					parentInstanceId: scope?.instanceId,
				});
				const rowSeeded = !rows || index >= rows.length;
				const row = rowSeeded || !Array.isArray(reached) ? undefined : reached[index];
				collectRowDefaults(element, userDefaults, found, itemScope, rowSeeded, row);
			}
			continue;
		}

		if (own !== undefined) found.defaults.push({ name: path, defaultValue: own, source });
		if (children?.length) {
			const inside = layer(own, around).value;
			collectScopedDefaults(children, userDefaults, found, objectFieldScope(path, scope), seeded, inside);
		} else if (seeded) {
			found.placeholders.push({ name: path, value: '' });
		}
	}
}

/**
 * The value tree of `found`, with every pair of defaults at the same level that compete for one field.
 *
 * @remarks
 * The outer default wins, and a field's own `defaultValue` fills only what its containers do not say: a default set at
 * a shorter path (a group's record `defaultValue`, a list's own rows, a list's `initialValues` for a new row) beats the
 * keys and rows it gives over one set at a longer path, whose other keys and rows still apply. That is ordinary
 * authoring, so it is not a conflict. Of two at the same path (one name in two steps), the first in document order wins,
 * key by key and row by row, and each value it replaces is a conflict. Two that agree do not compete. Placeholders then
 * fill the paths no default reached. A config may come from a server the application does not control, so a conflict
 * never refuses it: each one is returned for a warning.
 */
function resolveFieldDefaults(found: ConfigDefaults): {
	values: Record<string, unknown>;
	conflicts: DefaultConflict[];
} {
	const values: Record<string, unknown> = {};
	const conflicts: DefaultConflict[] = [];
	const placed = new Map<string, { value: unknown; source: DefaultSource }>();
	for (const { name, defaultValue, source } of found.defaults) {
		const first = placed.get(name);
		if (!first) {
			placed.set(name, { value: clonePlainValue(defaultValue), source });
			continue;
		}
		const merged = layer(clonePlainValue(defaultValue), first.value);
		first.value = merged.value;
		for (const path of merged.overridden) {
			conflicts.push({ name: joinPath(name, path), kept: first.source, dropped: source, droppedAt: name });
		}
	}
	for (const [name, { value }] of [...placed].toSorted(([a], [b]) => pathDepth(b) - pathDepth(a))) {
		setValueAtPath(values, name, clonePlainValue(layer(getValueAtPath(values, name), value).value));
	}
	for (const { name, value } of found.placeholders) {
		if (getValueAtPath(values, name) === undefined && underContainers(values, name)) {
			setValueAtPath(values, name, clonePlainValue(value));
		}
	}
	return { values, conflicts };
}

/**
 * Whether every value on the way to `name` is a plain record, an array or nothing yet.
 *
 * @remarks
 * A default of the wrong shape on the way (a string where a group goes) stays, so the check refuses it with a warning,
 * rather than a placeholder writing over it, or into a value that is not plain config data.
 */
function underContainers(values: Record<string, unknown>, name: string): boolean {
	const segments = name.split('.');
	return segments.slice(1).every((_, index) => {
		const value = getValueAtPath(values, segments.slice(0, index + 1).join('.'));
		return value === undefined || isPlainObject(value) || Array.isArray(value);
	});
}

/**
 * The config's defaults ({@link resolveFieldDefaults}) without the `stripped` parts, with provider `defaultValues`
 * merged over them, every array container padded to `minItems` by {@link seedArrayRows}, and the conflicts between
 * config defaults that the provider does not cover. `providerOf` names the default whose value a path holds.
 *
 * @remarks
 * The padding runs after the merge because a provider array sets the row count, dropping seeded rows past its length.
 * A provider covers a conflict when its value decides the field: see {@link coveredBy}. A stripped part is not a value
 * at all, so the next default in rank (a field's own under a refused group's, the second of two at one level) gives
 * that path its value.
 */
export function collectDefaultValues(
	elements: readonly object[],
	userDefaults: Record<string, unknown> = {},
	stripped: readonly StrippedDefault[] = [],
): {
	values: Record<string, unknown>;
	conflicts: DefaultConflict[];
	providerOf: (path: string) => StrippedDefault | undefined;
} {
	const found: ConfigDefaults = { defaults: [], placeholders: [] };
	collectScopedDefaults(elements, userDefaults, found, undefined, false, undefined);
	const defaults = found.defaults.flatMap((entry, index) => {
		const parts = stripped.filter((part) => part.index === index).map(({ path }) => path);
		if (parts.includes('')) return [];
		const defaultValue = parts.length
			? omitAt(
					entry.defaultValue,
					parts.map((path) => path.split('.')),
				)
			: entry.defaultValue;
		return [{ ...entry, defaultValue, index }];
	});
	const { values: configValues, conflicts } = resolveFieldDefaults({ ...found, defaults });
	const values = mergeDefaults(configValues, userDefaults);
	padArrayRows(elements, values, configValues);
	const ranked = defaults.toSorted((a, b) => pathDepth(a.name) - pathDepth(b.name));
	const providerOf = (path: string) => {
		for (const { name, defaultValue, index } of ranked) {
			if (name !== path && !path.startsWith(`${name}.`)) continue;
			const relative = name === path ? '' : path.slice(name.length + 1);
			if (getValueAtPath(defaultValue, relative) !== undefined) return { index, path: relative };
		}
		return undefined;
	};
	return { values, conflicts: conflicts.filter((conflict) => !coveredBy(userDefaults, conflict)), providerOf };
}

/**
 * Whether the provider's `userDefaults` decide the field of `conflict`, so the default it drops would never be used.
 *
 * @remarks
 * A leaf on the way replaces what is under it. A record or an array on the way is merged into, and leaves the config
 * defaults under it in place. A provider array sets the row count, and a row past its length is rebuilt from the row
 * defaults ({@link createArrayRowDefault}), so a dropped default placed above that row is never used there.
 */
function coveredBy(userDefaults: Record<string, unknown>, { name, droppedAt }: DefaultConflict): boolean {
	const segments = name.split('.');
	let current: unknown = userDefaults;
	for (const [index, segment] of segments.entries()) {
		if (Array.isArray(current)) {
			if (Number(segment) >= current.length) return pathDepth(droppedAt) <= index;
		} else if (!isPlainObject(current)) {
			return current !== undefined;
		}
		current = getValueAtPath(current, segment);
	}
	return current !== undefined && !isPlainObject(current) && !Array.isArray(current);
}

/** Initial form values: {@link collectDefaultValues} without its conflicts. */
export function collectInitialValues(
	elements: readonly object[],
	userDefaults: Record<string, unknown> = {},
): Record<string, unknown> {
	return collectDefaultValues(elements, userDefaults).values;
}

/**
 * Pads every list of `values` to `minItems`.
 *
 * @remarks A padded row is the row `configValues` seeded at that index, so a default the check stripped stays out of it and the next default in rank fills its place; a row the config has none for is a new row default.
 */
function padArrayRows(
	elements: readonly object[],
	values: Record<string, unknown>,
	configValues: Record<string, unknown>,
	scope?: FieldScope,
): void {
	for (const element of elements) {
		const path = composeFieldName(element, scope);
		const children = getElementChildren(element) as object[] | undefined;
		if (!path || !children?.length) continue;

		if (getElementContainerKind(element) !== 'array') {
			padArrayRows(children, values, configValues, objectFieldScope(path, scope));
			continue;
		}

		const rows = getValueAtPath(values, path);
		if (!Array.isArray(rows)) continue;
		const scalar = usesScalarArrayItem(element, children);
		const configRows = getValueAtPath(configValues, path);
		const seeded = seedArrayRows(element, rows, scalar).map((row, index) =>
			index >= rows.length && Array.isArray(configRows) && configRows[index] !== undefined
				? clonePlainValue(configRows[index])
				: row,
		);
		if (seeded.length > rows.length) setValueAtPath(values, path, seeded);
		for (let index = 0; index < seeded.length; index += 1) {
			padArrayRows(
				children,
				values,
				configValues,
				arrayItemScope(path, index, `seed-${index}`, { scalar, parentInstanceId: scope?.instanceId }),
			);
		}
	}
}

export function flattenStepElements(steps: readonly { readonly elements?: readonly object[] }[]): object[] {
	return steps.flatMap((step) => [...(step.elements ?? [])]);
}
