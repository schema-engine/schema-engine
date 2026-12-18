import type { StandardSchemaV1 } from '@standard-schema/spec';
import { containerKindOf } from '../container-kind-of.js';
import { valueJsonSchema, valueSchemaOf } from '../value-json-schema.js';
import { getElementChildren, withElementChildren } from '../element-children.js';
import { listTemplatePaths, usesScalarArrayItem, walkNamedElements } from '../field-scope.js';
import { markNormalizedElementConfig } from '../normalized-form-config.js';
import type { ElementConfig } from '../../schemas/field-config.js';
import { isRowIndexSegment } from '../reserved-path-keys.js';
import type { ConstraintSourceKind, Path } from './issues.js';
import type { ValidateFormOptions } from './options.js';
import type { RetainedElement, RetainedStep } from './parse-elements.js';

/**
 * What a field's value is, as far as its registration says: a list of values, a list of records (`rows`), text, a
 * boolean, a number or boolean (`scalar`), or one value of those (`one`).
 */
export type ValueKind = ConstraintSourceKind;

export const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

const SCALAR_TYPES = new Set(['string', 'number', 'integer', 'boolean']);

/** The JSON Schema of a schema for the data it takes (`input`) or gives (`output`), or `undefined` when it has none or cannot be written as one. */
export function jsonSchemaOf(
	schema: StandardSchemaV1 | undefined,
	io: 'input' | 'output',
): Record<string, unknown> | undefined {
	try {
		return schema && valueJsonSchema(schema, io, { target: 'draft-2020-12' });
	} catch {
		return undefined;
	}
}

/**
 * The JSON Schema `type`s a value schema allows (an `enum` by the types of its items), or `undefined` when it does not
 * say, as `z.unknown()` and a union with no common type do not: the value may be of any kind, so a check defers to run time.
 */
function jsonTypesOf(
	schema: StandardSchemaV1 | undefined,
): { types: unknown[]; json: Record<string, unknown> } | undefined {
	const json = jsonSchemaOf(schema, 'input');
	if (!json) return undefined;
	const types = Array.isArray(json.enum) ? json.enum.map((item) => typeof item) : [json.type].flat();
	return types.length === 0 || types.some((type) => typeof type !== 'string') ? undefined : { types, json };
}

/**
 * The kind of value an element holds: for a container of rows a list, or `rows` when its rows are records
 * ({@link usesScalarArrayItem}), else what its value schema's JSON Schema says.
 *
 * @remarks
 * `undefined` when the registration does not say: no value schema, one with no JSON Schema or one that cannot be
 * written as one (its converter throws), or a JSON Schema that is none of the three, such as a union with `null`.
 */
export function valueKindOf(
	element: object,
	registry: ValidateFormOptions['elements'],
	schema: StandardSchemaV1 | undefined,
): ValueKind | undefined {
	const registration =
		'$type' in element && typeof element.$type === 'string' ? registry.get(element.$type) : undefined;
	if (containerKindOf(registration) === 'array') {
		return usesScalarArrayItem(element, getElementChildren(element)?.filter(isObject) ?? []) ? 'list' : 'rows';
	}
	const read = jsonTypesOf(schema);
	if (!read) return undefined;
	const { types, json } = read;
	if (types.every((type) => type === 'array')) {
		const items = json.items;
		return isObject(items) && 'type' in items && items.type === 'object' ? 'rows' : 'list';
	}
	if (types.every((type) => type === 'string')) return 'text';
	if (types.every((type) => type === 'boolean')) return 'boolean';
	if (types.every((type) => type !== 'string' && SCALAR_TYPES.has(String(type)))) return 'scalar';
	if (types.every((type) => SCALAR_TYPES.has(String(type)))) return 'one';
	return undefined;
}

/** A value path without its row indexes (`contacts.0.email` is `contacts.email`), as the field walk keys fields. */
export const withoutRowIndexes = (path: string) =>
	path
		.split('.')
		.filter((segment) => !isRowIndexSegment(segment))
		.join('.');

/** A source field as the checks read it: the kind of value it holds and its value schema. */
export interface SourceField {
	readonly kind: ValueKind | undefined;
	readonly schema: StandardSchemaV1 | undefined;
}

/** The fields of a form as the checks that read a source by its path see them. */
export interface SourceFields {
	/** The steps, each with its elements marked as the normalized form marks them. */
	readonly steps: ReadonlyArray<RetainedStep & { readonly configs: readonly object[] }>;
	/** The first element of each field path, without row indexes. */
	readonly fields: ReadonlyMap<string, object>;
	/** Where each marked element sits in the document. */
	readonly documentPaths: ReadonlyMap<object, Path>;
	/** The paths of the containers whose children are rows, so a path below one is inside a row. */
	readonly rowContainers: ReadonlySet<string>;
	/** What an element's registration says of the value it holds. */
	readonly sourceOf: (element: object) => SourceField;
}

/**
 * Indexes the fields of the retained steps by path, as the normalized form would carry them.
 *
 * @remarks
 * Elements are read with the container kind their registration gives them, so a list of values is one field whose item
 * is no source of its own. Kinds and value schemas are read only for the fields a check asks for.
 */
export function indexSourceFields(
	retained: readonly RetainedStep[],
	registry: ValidateFormOptions['elements'],
): SourceFields {
	const documentPaths = new Map<object, Path>();
	const marked = ({ config, path, children }: RetainedElement): object => {
		const copy = markNormalizedElementConfig(
			(children.length > 0 ? withElementChildren(config, children.map(marked)) : config) as ElementConfig,
			containerKindOf(registry.get(config.$type)),
		);
		documentPaths.set(copy, path);
		return copy;
	};
	const steps = retained.map((step) => ({ ...step, configs: step.elements.map(marked) }));

	const nodes = walkNamedElements(steps.flatMap(({ configs }) => configs));
	const fields = new Map<string, object>();
	for (const { path, element } of nodes) if (!fields.has(path)) fields.set(path, element);
	const sources = new Map<object, SourceField>();
	return {
		steps,
		fields,
		documentPaths,
		rowContainers: listTemplatePaths(nodes),
		sourceOf: (element) => {
			let source = sources.get(element);
			if (!source) {
				const schema = valueSchemaOf(element, registry);
				source = { schema, kind: valueKindOf(element, registry, schema) };
				sources.set(element, source);
			}
			return source;
		},
	};
}

/** The JSON Schema `type`s of a field's value, with `integer` read as `number`, or `undefined` when its registration does not say. */
export function valueTypesOf(
	element: object,
	registry: ValidateFormOptions['elements'],
	schema: StandardSchemaV1 | undefined,
): string[] | undefined {
	const registration =
		'$type' in element && typeof element.$type === 'string' ? registry.get(element.$type) : undefined;
	if (containerKindOf(registration) === 'array') return ['array'];
	const read = jsonTypesOf(schema);
	return read?.types.map((type) => (type === 'integer' ? 'number' : String(type)));
}
