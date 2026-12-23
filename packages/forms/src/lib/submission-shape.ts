import { getElementContainerKind, holdsOwnValue } from './normalized-form-config.js';
import { getElementChildren } from './element-children.js';
import { getElementName, usesScalarArrayItem } from './field-scope.js';
import { isPlainObject } from './is-plain-object.js';
import { isReservedPathKey } from './reserved-path-keys.js';
import type { ReadonlyConstraint } from '../schemas/base-field.js';

/** What the shape reads of an element: its name, its children and what decides whether its key may be absent. */
export interface ShapeElement {
	readonly name?: string;
	readonly $type?: string;
	readonly elements?: readonly ShapeElement[];
	readonly constraints?: readonly ReadonlyConstraint[];
	readonly disabled?: boolean;
	readonly readOnly?: boolean;
	readonly sensitive?: boolean;
	readonly inputType?: string;
}

/** What the shape reads of a step. */
export interface ShapeStep {
	readonly elements: readonly ShapeElement[];
	readonly constraints?: readonly ReadonlyConstraint[];
}

/** A field that holds its own value: a leaf element. */
export interface FieldShape {
	readonly kind: 'field';
	readonly element: ShapeElement;
	/** Whether the element, a container around it or its step can leave its key out: see {@link buildSubmissionShape}. */
	readonly conditional: boolean;
	readonly shadowed?: readonly SubmissionShape[];
}

/** A named container whose value is an object of its children. */
export interface ObjectShape {
	readonly kind: 'object';
	/** Absent for the form itself and for the object a dotted name makes (`address` of `address.street`). */
	readonly element?: ShapeElement;
	readonly fields: Readonly<Record<string, SubmissionShape>>;
	readonly conditional: boolean;
	readonly shadowed?: readonly SubmissionShape[];
}

/** A container of rows: a list of values when its rows are scalar, a list of objects otherwise. */
export interface ArrayShape {
	readonly kind: 'array';
	readonly element: ShapeElement;
	readonly row: SubmissionShape;
	readonly conditional: boolean;
	readonly shadowed?: readonly SubmissionShape[];
}

export type SubmissionShape = FieldShape | ObjectShape | ArrayShape;

/**
 * Whether the shapes two configs have at one path are the same field, by the config change rule.
 *
 * @remarks An object is followed by its path whatever makes it, a group or a dotted name; a field and a list must keep their `$type`.
 */
export function holdsSameField(before: SubmissionShape | undefined, next: SubmissionShape): boolean {
	if (before?.kind !== next.kind) return false;
	return next.kind === 'object' || before.element?.$type === next.element.$type;
}

/**
 * What an earlier element at the same path declared, on the node of the last one (`shadowed` of each shape kind).
 *
 * @remarks
 * The last element at a path decides the shape, so a path two steps hold, or two groups of one name, is the later one's.
 * The earlier shapes stay here for a reader that must not forget them, such as `omitSensitive`: a secret in any of them is a secret.
 */
const shadowing = (next: SubmissionShape, previous: SubmissionShape | undefined): SubmissionShape =>
	previous ? { ...next, shadowed: [...(previous.shadowed ?? []), previous] } : next;

/** Whether the element's own constraints or `disabled` may leave it out of a submission. */
const isConditional = (element: ShapeElement): boolean =>
	element.disabled === true || Boolean(element.constraints?.length);

/**
 * The shape of the values a submission holds, from the form's steps: what the container submits and what the engine's submission schema describes.
 *
 * @remarks
 * One walk answers both, so they cannot disagree. A dotted name nests (`address.street` is `address` and then `street`),
 * a named container is an object of its children, a container of kind `array` is a list of rows, and an element with
 * no name has no value. Neither has an element whose registration declares no `value` ({@link holdsOwnValue}: a static
 * element, or a container with no children), nor an object none of whose fields holds one (the `meta` of a static named
 * `meta.send`, a named group of only static elements), nor an array whose rows hold none: the shape has no key for them,
 * so what a submission puts there is dropped like any key no field declares. An array with one child has scalar rows (the row is the child's value, so `tags.0`) unless
 * `initialValues` or the child's default is a record, which makes its rows objects (`contacts.0.name`); that is the
 * rule of {@link usesScalarArrayItem}.
 *
 * It states facts and no verdict: each node says whether its key can be left out (`conditional`: its own or an
 * ancestor's or its step's `constraints` or `disabled`), and the submission schema decides which keys are required
 * from that and the rules. Paths are not expanded; a row of an array stands for every row.
 */
export function buildSubmissionShape(steps: readonly ShapeStep[]): ObjectShape {
	const root = newObject(undefined, false);
	for (const step of steps) {
		const conditional = Boolean(step.constraints?.length);
		for (const element of step.elements) place(root, element, conditional);
	}
	return root;
}

interface MutableObject {
	kind: 'object';
	element?: ShapeElement;
	fields: Record<string, SubmissionShape>;
	conditional: boolean;
}

function newObject(element: ShapeElement | undefined, conditional: boolean): MutableObject {
	return {
		kind: 'object',
		...(element ? { element } : {}),
		fields: Object.create(null) as Record<string, SubmissionShape>,
		conditional,
	};
}

function place(parent: MutableObject, element: ShapeElement, ancestorsConditional: boolean): void {
	const name = getElementName(element);
	if (!name) return;
	const segments = name.split('.');
	if (segments.some(isReservedPathKey)) return;
	const shape = shapeOf(element, ancestorsConditional || isConditional(element));
	if (!shape) return;
	let target = parent;
	for (const segment of segments.slice(0, -1)) {
		const existing = target.fields[segment];
		if (existing?.kind === 'object') {
			target = existing as MutableObject;
			continue;
		}
		const created = newObject(undefined, ancestorsConditional);
		target.fields[segment] = shadowing(created, existing);
		target = created;
	}
	const last = segments[segments.length - 1] ?? name;
	target.fields[last] = shadowing(shape, target.fields[last]);
}

/** The shape of an element, or `undefined` when it holds no value: see {@link buildSubmissionShape}. */
function shapeOf(element: ShapeElement, conditional: boolean): SubmissionShape | undefined {
	const children = (getElementChildren(element) ?? []) as ShapeElement[];
	if (getElementContainerKind(element) === 'array') {
		const only = children[0];
		const row =
			children.length === 0
				? undefined
				: only && usesScalarArrayItem(element, children)
					? shapeOf(only, conditional)
					: childrenShape(undefined, children, conditional);
		return row && { kind: 'array', element, row, conditional };
	}
	if (children.length === 0) return holdsOwnValue(element) ? { kind: 'field', element, conditional } : undefined;
	return childrenShape(element, children, conditional);
}

function childrenShape(
	element: ShapeElement | undefined,
	children: readonly ShapeElement[],
	conditional: boolean,
): MutableObject | undefined {
	const object = newObject(element, conditional);
	for (const child of children) place(object, child, conditional);
	return Object.keys(object.fields).length > 0 ? object : undefined;
}

/**
 * `value` without what the shape does not declare: a key no field of the form names, at any depth.
 *
 * @remarks
 * A value a field holds is kept whole, whatever it contains. A value that is not the shape's kind (a record where
 * a row should be) is returned as it is, for the schema to reject.
 */
export function pickDeclared(shape: SubmissionShape, value: unknown): unknown {
	if (shape.kind === 'field') return value;
	if (shape.kind === 'array') return Array.isArray(value) ? value.map((row) => pickDeclared(shape.row, row)) : value;
	if (!isPlainObject(value)) return value;
	return Object.fromEntries(
		Object.entries(shape.fields).flatMap(([key, child]) =>
			Object.hasOwn(value, key) ? [[key, pickDeclared(child, value[key])]] : [],
		),
	);
}
