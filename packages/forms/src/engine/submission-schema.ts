import type { StandardSchemaV1 } from '@standard-schema/spec';
import { choiceListCeiling } from '../lib/choice-list-ceiling.js';
import { frozenCopy } from '../lib/frozen-copy.js';
import { isPlainObject } from '../lib/is-plain-object.js';
import {
	buildSubmissionShape,
	type ObjectShape,
	type ShapeElement,
	type ShapeStep,
	type SubmissionShape,
} from '../lib/submission-shape.js';
import type { ListBounds } from '../lib/field-scope.js';
import { countsFalseAsUnanswered } from '../lib/normalized-form-config.js';
import { valueSchemaOf } from '../lib/value-shape.js';
import type { ValidationRegistry } from '../schemas/validation/validation-registry.js';
import { getValidationRulesForElement, isFieldRequired } from '../schemas/validation/utils.js';
import type { BaseValidationRule } from '../schemas/validation/types.js';
import type { ElementRegistry } from '../registries/index.js';

/**
 * The submitted values of a form, as a Standard Schema.
 *
 * @remarks
 * `~standard.validate` checks a submission: the values the container submits, whose keys are the fields' names
 * (dotted names nested), and returns them without any key a field does not declare. A mismatch is a broken
 * element contract, not a user error. `partial` is the same schema with every key optional at every depth and
 * every leaf allowed to be empty, for the defaults of a form not yet filled: its `defaultValues`, and the values it starts with. A value schema that cannot
 * check a default (it throws, or is asynchronous) is reported there as an issue at its field, so one default that cannot
 * be checked never stops the others from being.
 *
 * @remarks
 * An issue of `partial` is at the deepest path the parse knows, never above it, so a default is dropped there and
 * nowhere else: a leaf is the smallest unit (the path inside its own value schema is left out, so a union reporting at
 * itself changes nothing), in a row too (`tags.0.name`, or `tags.1` for a list of values), and an issue the parse raises
 * itself stays where it is raised (`Expected a list` at the list, `Expected an object` at a group or a row).
 * `createFormRuntime` drops the default at each path `partial` reports.
 *
 * @remarks
 * It has no `~standard.jsonSchema`, so an app that only validates ships none of the converter that writes one:
 * `withJsonSchema` of `@schema-engine/forms/json-schema` returns the same schema with it.
 */
export interface SubmissionSchema<TValues = Readonly<Record<string, unknown>>> extends StandardSchemaV1<
	unknown,
	TValues
> {
	readonly partial: {
		readonly '~standard': Omit<StandardSchemaV1.Props<unknown, unknown>, 'validate'> & {
			readonly validate: (value: unknown) => StandardSchemaV1.Result<unknown>;
		};
	};
}

/** What the composer needs of an engine: the element registrations and the validation rules. */
export interface SubmissionSchemaSource {
	readonly elements: ElementRegistry;
	readonly validations: ValidationRegistry;
}

/** What it reads of the form config: its steps and its payload. */
export interface SubmissionSchemaConfig {
	readonly steps: readonly ShapeStep[];
	readonly payload?: Readonly<Record<string, unknown>>;
}

/** The empty values of an optional leaf field, which a submission keeps so a PATCH can tell cleared from untouched. */
export const EMPTY = ['', null] as const;

type Issues = StandardSchemaV1.Issue[];
type Key = PropertyKey;

/** A node of the schema: what the shape's field, object or array checks, with the value schema of each leaf resolved. */
type Node =
	| {
			readonly kind: 'leaf';
			readonly name: string;
			readonly schema: StandardSchemaV1;
			readonly required: boolean;
			/** Required, and its element counts `false` as no answer ({@link countsFalseAsUnanswered}), as `required` does. */
			readonly refusesFalse: boolean;
			readonly description?: string;
			readonly readOnly?: true;
	  }
	| {
			readonly kind: 'object';
			readonly fields: ReadonlyArray<readonly [string, Node]>;
			readonly required: boolean;
			readonly description?: string;
	  }
	| {
			readonly kind: 'array';
			readonly row: Node;
			readonly required: boolean;
			readonly bounds: ListBounds;
			readonly description?: string;
			readonly readOnly?: true;
	  }
	| { readonly kind: 'any' };

export type { Node as SubmissionNode };

/**
 * Whether a leaf's value is absent or one of its {@link EMPTY} values, which skip its value schema unless it is required.
 *
 * @remarks
 * An optional field left empty holds `''` (a cleared text control) or `null`, whatever its value schema says, so the
 * schema runs on a value that is set, as the JSON Schema's `anyOf` with `EMPTY` describes. This is not the `required`
 * rule's emptiness (`isEmpty` of the validation rules): an empty list or object is a value of its own type, which the
 * value schema decides, so a string field never accepts `{}` here.
 */
export const isUnset = (value: unknown): boolean => value === undefined || EMPTY.some((empty) => empty === value);

export const isRequired = (node: Node): boolean => node.kind !== 'any' && node.required;

/**
 * Whether a key is required: its field has a blocking `required` rule ({@link isFieldRequired}) and nothing can leave it out, or something inside it is required.
 */
function requiredOf(shape: SubmissionShape, source: SubmissionSchemaSource, inside = false): boolean {
	const { element } = shape;
	const ruled =
		element !== undefined &&
		!shape.conditional &&
		isFieldRequired(
			getValidationRulesForElement(
				element as { $type?: string; rules?: readonly BaseValidationRule[] },
				source.validations,
			),
		);
	return ruled || inside;
}

/**
 * The most rows one list reports issues for, however long the list is or however many of its rows fail.
 *
 * @remarks
 * A submission is untrusted input: a list of a million rows that all fail would otherwise answer with a million issues,
 * held in memory and sent back to the client (Ajv's `allErrors` guidance is the same). A list past its bound reports
 * that bound alone and reads no row. A list within it reports the issues of its first {@link MAX_LIST_ISSUES} rows that
 * have one, then one more at the list that says how many rows were left out, and reads no further. A list of choices
 * does the same with the issues of its items. A realistic form never reaches it, and it is no option: the answer to the
 * limit is the same for every form. `partial` is not limited, since it checks the defaults of the form's own config
 * and the values it saved, and dropping a default is decided by every issue at its path.
 */
export const MAX_LIST_ISSUES = 50;

/**
 * The bounds of a list as validation holds it to them: the strictest of its blocking `minItems` and `maxItems` rules,
 * which always include its attributes' bound unless a rule at least as strict stands in for it.
 *
 * @remarks Read from the same rules validation runs, so a list that passes validation passes here. A `warning` rule
 * blocks nothing and bounds nothing.
 */
export function boundsOf(element: object, validations: ValidationRegistry): ListBounds {
	const blocking = (
		getValidationRulesForElement(
			element as { $type?: string; rules?: readonly BaseValidationRule[] },
			validations,
		) ?? []
	).filter((rule) => rule.severity !== 'warning');
	const min = blocking.flatMap((rule) =>
		rule.$type === 'minItems' && typeof rule.value === 'number' ? [rule.value] : [],
	);
	const max = blocking.flatMap((rule) =>
		rule.$type === 'maxItems' && typeof rule.value === 'number' ? [rule.value] : [],
	);
	return {
		...(min.length ? { minItems: Math.max(...min) } : {}),
		...(max.length ? { maxItems: Math.min(...max) } : {}),
	};
}

/** What the JSON Schema says about a field: its label, then its help text. */
function describeElement(element: ShapeElement | undefined): { description?: string } {
	const { label, description } = (element ?? {}) as { label?: unknown; description?: unknown };
	const parts = [label, description].filter((part): part is string => typeof part === 'string' && part !== '');
	return parts.length > 0 ? { description: parts.join(': ') } : {};
}

/** What the JSON Schema says about an element that holds a value: {@link describeElement}, and whether the user cannot change it. */
function annotateElement(element: ShapeElement): { description?: string; readOnly?: true } {
	return { ...describeElement(element), ...(element.readOnly === true && { readOnly: true }) };
}

/**
 * The node of a leaf, or `undefined` when its registration declares no value schema.
 *
 * @remarks The shape already left out every element that declares no `value`; this only drops a leaf of a config no engine normalized, which carries no such mark, such as a static element of a raw config.
 */
function leafOf(shape: Extract<SubmissionShape, { kind: 'field' }>, source: SubmissionSchemaSource): Node | undefined {
	const { element } = shape;
	const schema = valueSchemaOf(element, source.elements);
	if (schema === undefined) return undefined;
	const required = requiredOf(shape, source);
	return {
		kind: 'leaf',
		name: element.name ?? '',
		schema,
		required,
		refusesFalse: required && falseIsUnansweredOf(element, source.elements),
		...annotateElement(element),
	};
}

/**
 * Whether an element counts `false` as no answer: the mark normalization records, else its registration's `falseIsUnanswered`.
 *
 * @remarks The registration is read too so a raw config refuses `false` where its normalized form does.
 */
function falseIsUnansweredOf(element: ShapeElement, registry: ElementRegistry): boolean {
	if (countsFalseAsUnanswered(element)) return true;
	const registration = typeof element.$type === 'string' ? registry.get(element.$type) : undefined;
	return registration !== undefined && 'falseIsUnanswered' in registration && registration.falseIsUnanswered === true;
}

/** The node of a shape, or `undefined` for a leaf {@link leafOf} drops, and for an object or an array left with nothing to hold. */
function nodeOf(shape: SubmissionShape, source: SubmissionSchemaSource): Node | undefined {
	if (shape.kind === 'field') return leafOf(shape, source);
	if (shape.kind === 'array') {
		const row = nodeOf(shape.row, source);
		if (row === undefined) return undefined;
		return {
			kind: 'array',
			row,
			required: requiredOf(shape, source),
			bounds: boundsOf(shape.element, source.validations),
			...annotateElement(shape.element),
		};
	}
	const node = objectOf(shape, source);
	return node.fields.length > 0 ? node : undefined;
}

function objectOf(shape: ObjectShape, source: SubmissionSchemaSource): Extract<Node, { kind: 'object' }> {
	const fields = Object.entries(shape.fields).flatMap(([key, child]) => {
		const node = nodeOf(child, source);
		return node === undefined ? [] : [[key, node] as const];
	});
	const inside = fields.some(([, child]) => isRequired(child));
	return { kind: 'object', fields, required: requiredOf(shape, source, inside), ...describeElement(shape.element) };
}

function validateLeaf(schema: StandardSchemaV1, value: unknown): StandardSchemaV1.Result<unknown> {
	const result = schema['~standard'].validate(value);
	if (result instanceof Promise) throw new Error('A value schema must validate synchronously.');
	return result;
}

const joined = (path: readonly Key[], key: Key): readonly Key[] => [...path, key];

/** What an issue of a partial parse says when a default could not be checked at all, which the runtime reads to tell it from a mismatch. */
export const DEFAULT_NOT_CHECKED = 'The default could not be checked: ';

/** What parsing a node found: the value it keeps (`undefined` leaves the key out) and every issue, under `path`. */
function parse(node: Node, value: unknown, path: readonly Key[], partial: boolean, issues: Issues): unknown {
	switch (node.kind) {
		case 'any':
			return value;
		case 'leaf': {
			if ((partial || !node.required) && isUnset(value)) return value;
			if (!partial && node.refusesFalse && value === false) {
				issues.push({ message: 'Expected an answer other than false', path });
				return value;
			}
			const ceiling = choiceListCeiling(node.schema);
			if (!partial && ceiling !== undefined && Array.isArray(value) && value.length > ceiling) {
				issues.push({ message: `Expected at most ${ceiling} choices`, path });
				return value;
			}
			let result: StandardSchemaV1.Result<unknown>;
			try {
				result = validateLeaf(node.schema, value);
			} catch (error) {
				if (!partial) throw error;
				const cause = error instanceof Error ? error.message : String(error);
				issues.push({ message: `${DEFAULT_NOT_CHECKED}${cause}`, path });
				return value;
			}
			if (result.issues === undefined) return result.value;
			const listed = partial ? result.issues : result.issues.slice(0, MAX_LIST_ISSUES);
			for (const issue of listed) {
				const inside = partial
					? []
					: (issue.path ?? []).map((segment) => (typeof segment === 'object' ? segment.key : segment));
				issues.push({ ...issue, path: [...path, ...inside] });
			}
			if (listed.length < result.issues.length) {
				issues.push({ message: `${result.issues.length - listed.length} more issues are not listed`, path });
			}
			return value;
		}
		case 'array': {
			if (value === undefined) return undefined;
			if (!Array.isArray(value)) {
				issues.push({ message: 'Expected a list', path });
				return value;
			}
			if (!partial) {
				const { minItems = 0, maxItems = Infinity } = node.bounds;
				if (value.length > maxItems) {
					issues.push({ message: `Expected at most ${maxItems} items`, path });
					return value;
				}
				if (value.length < minItems) issues.push({ message: `Expected at least ${minItems} items`, path });
			}
			let reported = 0;
			const rows: unknown[] = [];
			for (const [index, row] of value.entries()) {
				if (!partial && reported >= MAX_LIST_ISSUES) {
					issues.push({ message: `${value.length - index} more items are not checked`, path });
					return value;
				}
				const before = issues.length;
				rows.push(parse(node.row, row, joined(path, index), partial, issues));
				if (issues.length > before) reported += 1;
			}
			return rows;
		}
		case 'object': {
			if (value === undefined) return undefined;
			if (!isPlainObject(value)) {
				issues.push({ message: 'Expected an object', path });
				return value;
			}
			const kept: Record<string, unknown> = {};
			for (const [key, child] of node.fields) {
				const present = Object.hasOwn(value, key) && value[key] !== undefined;
				if (!present) {
					if (isRequired(child) && !partial) {
						issues.push({ message: 'Required', path: joined(path, key) });
					}
					continue;
				}
				kept[key] = parse(child, value[key], joined(path, key), partial, issues);
			}
			return kept;
		}
	}
}

/** The path of an issue as the dotted string a field is known by (`contacts.0.email`). */
export function issuePath(issue: StandardSchemaV1.Issue): string {
	return (issue.path ?? []).map((segment) => String(typeof segment === 'object' ? segment.key : segment)).join('.');
}

/** The tree each submission schema checks by, which `withJsonSchema` writes the JSON Schema of. */
const trees = new WeakMap<SubmissionSchema, Node>();

/**
 * Composes the submission schema of a form from its elements' value declarations.
 *
 * @remarks
 * The rules are the container's, read from one {@link buildSubmissionShape}: dotted names nest, named containers
 * become objects, `containerKind: 'array'` becomes an array of as many rows as validation allows it ({@link boundsOf}; `partial` leaves the count alone), a one-child row is a list of values (unless its child is a container of its own, which makes the rows objects) and the `payload`
 * keys are added as they are. What holds no value (a static element, a container with no children, an object or an
 * array of only such elements) has no key in the shape, as `ValuesOf` leaves it out: the schema drops what a submission
 * puts at that name, as the container's `submit()` does, and the JSON Schema has no property for it. An optional
 * leaf field accepts its empty value (`''` or `null`) as well as its declared one, because a submission keeps what the
 * user cleared; a required field is held to its declaration. Its JSON Schema describes each field by its label, then its help text. A value schema is read once, when this is called.
 */
export function createSubmissionSchema(
	config: SubmissionSchemaConfig,
	source: SubmissionSchemaSource,
): SubmissionSchema {
	const shape = buildSubmissionShape(config.steps);
	const root = objectOf(shape, source);
	const payload = Object.entries(config.payload ?? {}).map(([key]) => [key, { kind: 'any' } as Node] as const);
	const tree: Node = { ...root, fields: [...root.fields, ...payload] };

	const validator =
		(partial: boolean) =>
		(value: unknown): StandardSchemaV1.Result<Readonly<Record<string, unknown>>> => {
			const issues: Issues = [];
			const parsed = parse(tree, value, [], partial, issues);
			if (issues.length) return { issues };
			return isPlainObject(parsed)
				? { value: frozenCopy(parsed) }
				: { issues: [{ message: 'Expected an object' }] };
		};
	const props = (partial: boolean) => ({
		version: 1 as const,
		vendor: 'schema-engine',
		validate: validator(partial),
	});
	const schema: SubmissionSchema = {
		'~standard': props(false),
		partial: { '~standard': props(true) },
	};
	trees.set(schema, tree);
	return schema;
}

/**
 * The tree a schema made by {@link createSubmissionSchema} checks by, or `undefined` for any other object.
 *
 * @remarks Only the `@schema-engine/forms/json-schema` entry reads it, so a submission schema is a plain validator until that entry is imported.
 */
export function submissionTreeOf(schema: object): Node | undefined {
	return trees.get(schema as SubmissionSchema);
}
