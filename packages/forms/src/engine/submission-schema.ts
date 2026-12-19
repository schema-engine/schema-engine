import type { StandardJSONSchemaV1, StandardSchemaV1 } from '@standard-schema/spec';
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
import type { JSONSchemaTarget } from '@schema-engine/registry';
import { createJSONSchemaEmbedder, type JSONSchemaEmbedder } from '@schema-engine/registry/json-schema';
import type { JSONSchemaObject } from '../lib/standard-json-schema.js';
import { valueJsonSchema, valueSchemaOf } from '../lib/value-json-schema.js';
import type { ValidationRegistry } from '../schemas/validation/validation-registry.js';
import { getValidationRulesForElement, isFieldRequired } from '../schemas/validation/utils.js';
import type { BaseValidationRule } from '../schemas/validation/types.js';
import type { ElementRegistry } from '../registries/index.js';

/**
 * The submitted values of a form, as a Standard Schema, and as a Standard JSON Schema where its value schemas can say so.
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
 */
export interface SubmissionSchema<TValues = Readonly<Record<string, unknown>>>
	extends StandardSchemaV1<unknown, TValues>, StandardJSONSchemaV1<unknown, TValues> {
	readonly '~standard': StandardSchemaV1.Props<unknown, TValues> & StandardJSONSchemaV1.Props<unknown, TValues>;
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
const EMPTY = ['', null] as const;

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

const isRequired = (node: Node): boolean => node.kind !== 'any' && node.required;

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
 * The bounds of a list as validation holds it to them: the strictest of its blocking `minItems` and `maxItems` rules,
 * which always include its attributes' bound unless a rule at least as strict stands in for it.
 *
 * @remarks Read from the same rules validation runs, so a list that passes validation passes here. A `warning` rule
 * blocks nothing and bounds nothing.
 */
function boundsOf(element: ShapeElement, source: SubmissionSchemaSource): ListBounds {
	const blocking = (
		getValidationRulesForElement(
			element as { $type?: string; rules?: readonly BaseValidationRule[] },
			source.validations,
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
			bounds: boundsOf(shape.element, source),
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
			for (const issue of result.issues) {
				const inside = partial
					? []
					: (issue.path ?? []).map((segment) => (typeof segment === 'object' ? segment.key : segment));
				issues.push({ ...issue, path: [...path, ...inside] });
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
				if (value.length < minItems) issues.push({ message: `Expected at least ${minItems} items`, path });
				if (value.length > maxItems) issues.push({ message: `Expected at most ${maxItems} items`, path });
			}
			return value.map((row, index) => parse(node.row, row, joined(path, index), partial, issues));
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

const SUBMISSION_TARGETS = ['draft-2020-12', 'draft-07', 'openapi-3.0'] as const satisfies readonly JSONSchemaTarget[];

type SubmissionTarget = (typeof SUBMISSION_TARGETS)[number];

/**
 * The target a submission's JSON Schema is written for.
 *
 * @remarks
 * A submission supports `'draft-2020-12'`, `'draft-07'` and `'openapi-3.0'`, and refuses any other target before a
 * schema is converted.
 */
function submissionTarget(options: StandardJSONSchemaV1.Options): SubmissionTarget {
	const supported = SUBMISSION_TARGETS.find((name) => name === options.target);
	if (supported === undefined) {
		throw new Error(`The JSON Schema target '${options.target}' is not supported for a submission.`);
	}
	return supported;
}

/** What writing the JSON Schema of a submission reads at every node. */
interface JsonContext {
	readonly io: 'input' | 'output';
	readonly target: SubmissionTarget;
	readonly options: StandardJSONSchemaV1.Options;
	readonly embedder: JSONSchemaEmbedder;
}

/**
 * The JSON Schema of one value: `{ const }`, or for OpenAPI 3.0, which has no `const` and no `null` type, an `enum` of
 * its type (a nullable string for `null`), as Zod writes a literal there.
 */
function constJsonSchema(value: string | boolean | null, target: SubmissionTarget): JSONSchemaObject {
	if (target !== 'openapi-3.0') return { const: value };
	return value === null ? { type: 'string', nullable: true, enum: [null] } : { type: typeof value, enum: [value] };
}

/** The JSON Schema of a leaf's value schema ({@link valueJsonSchema}), embedded by the export's {@link JSONSchemaEmbedder}. */
function leafJsonSchema(name: string, schema: StandardSchemaV1, context: JsonContext): JSONSchemaObject {
	const { io, target, options, embedder } = context;
	const json = valueJsonSchema(schema, io, { ...options, target });
	if (json) return embedder.embed(json);
	throw new Error(`The value schema of '${name}' has no JSON Schema.`);
}

function toJsonSchema(node: Node, context: JsonContext): JSONSchemaObject {
	const schema = nodeJsonSchema(node, context);
	if (node.kind === 'any') return schema;
	return {
		...schema,
		...(node.description && { description: node.description }),
		...(node.kind !== 'object' && node.readOnly && { readOnly: true }),
	};
}

function nodeJsonSchema(node: Node, context: JsonContext): JSONSchemaObject {
	switch (node.kind) {
		case 'any':
			return {};
		case 'leaf': {
			const schema = leafJsonSchema(node.name, node.schema, context);
			const { target } = context;
			if (node.refusesFalse) return { allOf: [schema, { not: constJsonSchema(false, target) }] };
			return node.required
				? schema
				: { anyOf: [schema, ...EMPTY.map((empty) => constJsonSchema(empty, target))] };
		}
		case 'array':
			return { type: 'array', items: toJsonSchema(node.row, context), ...node.bounds };
		case 'object': {
			const required = node.fields.flatMap(([key, child]) => (isRequired(child) ? [key] : []));
			return {
				type: 'object',
				properties: Object.fromEntries(node.fields.map(([key, child]) => [key, toJsonSchema(child, context)])),
				...(required.length ? { required } : {}),
				additionalProperties: false,
			};
		}
	}
}

/** The JSON Schema of a submission tree, with the definitions its leaves hoisted at its root. */
function treeJsonSchema(tree: Node, io: 'input' | 'output', options: StandardJSONSchemaV1.Options): JSONSchemaObject {
	const target = submissionTarget(options);
	const embedder = createJSONSchemaEmbedder(target, { kind: 'document' });
	return embedder.finish({ ...toJsonSchema(tree, { io, target, options, embedder }) });
}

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
	const jsonSchema: StandardJSONSchemaV1.Converter = {
		input: (options) => treeJsonSchema(tree, 'input', options),
		output: (options) => treeJsonSchema(tree, 'output', options),
	};
	return {
		'~standard': { ...props(false), jsonSchema },
		partial: { '~standard': props(true) },
	};
}
