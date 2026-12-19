import type { StandardJSONSchemaV1, StandardSchemaV1 } from '@standard-schema/spec';
import type { JSONSchemaTarget } from '@schema-engine/registry';
import { createJSONSchemaEmbedder, type JSONSchemaEmbedder } from '@schema-engine/registry/json-schema';
import {
	EMPTY,
	isRequired,
	submissionTreeOf,
	type SubmissionNode as Node,
	type SubmissionSchema,
} from '../engine/submission-schema.js';
import type { JSONSchemaObject } from '../lib/standard-json-schema.js';
import { valueJsonSchema } from '../lib/value-json-schema.js';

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

/** A {@link SubmissionSchema} that also says its JSON Schema, which `withJsonSchema` adds. */
export interface SubmissionSchemaWithJsonSchema<TValues = Readonly<Record<string, unknown>>>
	extends SubmissionSchema<TValues>, StandardJSONSchemaV1<unknown, TValues> {
	readonly '~standard': StandardSchemaV1.Props<unknown, TValues> & StandardJSONSchemaV1.Props<unknown, TValues>;
}

const withJson = new WeakMap<object, SubmissionSchemaWithJsonSchema>();

/**
 * The submission schema of a form with its `~standard.jsonSchema`, which writes the JSON Schema of the values a form
 * submits.
 *
 * @param schema - A schema made by `engine.submissionSchema(config)` or taken from a runtime's `submissionSchema`.
 * @throws {Error} When `schema` was not made by an engine.
 *
 * @remarks
 * `input()` and `output()` throw for a value schema that has no JSON Schema, and for a target other than
 * `'draft-2020-12'`, `'draft-07'` and `'openapi-3.0'`. The result checks exactly as `schema` does and has the same
 * `partial`; asking again for the same schema, or for its result, returns the same object. A schema that is only validated never loads the converter
 * that writes this, which is why it is not a member of the engine's own.
 */
export function withJsonSchema<TValues>(schema: SubmissionSchema<TValues>): SubmissionSchemaWithJsonSchema<TValues> {
	const known = withJson.get(schema);
	if (known) return known as SubmissionSchemaWithJsonSchema<TValues>;
	const tree = submissionTreeOf(schema);
	if (tree === undefined) throw new Error('withJsonSchema reads a schema made by engine.submissionSchema(config).');
	const jsonSchema: StandardJSONSchemaV1.Converter = {
		input: (options) => treeJsonSchema(tree, 'input', options),
		output: (options) => treeJsonSchema(tree, 'output', options),
	};
	const created: SubmissionSchemaWithJsonSchema<TValues> = {
		'~standard': { ...schema['~standard'], jsonSchema },
		partial: schema.partial,
	};
	withJson.set(schema, created as SubmissionSchemaWithJsonSchema);
	withJson.set(created, created as SubmissionSchemaWithJsonSchema);
	return created;
}
