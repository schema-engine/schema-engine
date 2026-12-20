import { isPlainObject } from './is-plain-object.js';
import type { ShapeElement, SubmissionShape } from './submission-shape.js';

/**
 * Whether the config marks the element as a secret: `sensitive: true`, or `inputType: 'password'`.
 *
 * @remarks `inputType` is read from any element that declares it, so an `input` extended under a new `$type` keeps it.
 */
export const isSensitiveElement = (element: ShapeElement | undefined): boolean =>
	element?.sensitive === true || element?.inputType === 'password';

/** Whether the node, or an element that held its path earlier, is a secret: a marked element, or a list of secret scalar rows. */
function isSecretNode(shape: SubmissionShape): boolean {
	if (isSensitiveElement(shape.element)) return true;
	if (shape.kind === 'array' && shape.row.kind === 'field' && isSecretNode(shape.row)) return true;
	return shape.shadowed?.some(isSecretNode) ?? false;
}

/**
 * `value` without the values the config marks as secret, at any depth: see {@link isSensitiveElement}.
 *
 * @remarks
 * It walks the submission shape, so a secret is found by what the element is and never by its name: a dotted name, a
 * group and every row of a list are covered, and a key no field declares is kept. A marked group or list is dropped
 * whole. A path that two elements hold (two steps, two groups of one name) is a secret when any of them is, and a
 * secret inside any of them is dropped. A value that is not the shape's kind is returned as it is.
 */
export function omitSensitive(shape: SubmissionShape, value: unknown): unknown {
	if (shape.kind === 'field') return value;
	if (shape.kind === 'array') return Array.isArray(value) ? value.map((row) => omitSensitive(shape.row, row)) : value;
	if (!isPlainObject(value)) return value;
	return Object.fromEntries(
		Object.entries(value).flatMap(([key, entry]) => {
			const child = Object.hasOwn(shape.fields, key) ? shape.fields[key] : undefined;
			if (!child) return [[key, entry]];
			if (isSecretNode(child)) return [];
			return [[key, [child, ...(child.shadowed ?? [])].reduce((kept, one) => omitSensitive(one, kept), entry)]];
		}),
	);
}
