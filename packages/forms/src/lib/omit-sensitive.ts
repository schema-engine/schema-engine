import { isPlainObject } from './is-plain-object.js';
import type { ShapeElement, SubmissionShape } from './submission-shape.js';

/** Whether the config marks the element as a secret: `sensitive: true`, or an `input` of `inputType: 'password'`. */
export const isSensitiveElement = (element: ShapeElement | undefined): boolean =>
	element?.sensitive === true || (element?.$type === 'input' && element.inputType === 'password');

/** Whether the node and everything below it is a secret: a marked element, or a list whose scalar rows are secrets. */
function isSecretNode(shape: SubmissionShape): boolean {
	if (isSensitiveElement(shape.element)) return true;
	return shape.kind === 'array' && shape.row.kind === 'field' && isSecretNode(shape.row);
}

/**
 * `value` without the values the config marks as secret, at any depth: see {@link isSensitiveElement}.
 *
 * @remarks
 * It walks the submission shape, so a secret is found by what the element is and never by its name: a dotted name, a
 * group and every row of a list are covered, and a key no field declares is kept. A marked group or list is dropped
 * whole. A value that is not the shape's kind is returned as it is.
 */
export function omitSensitive(shape: SubmissionShape, value: unknown): unknown {
	if (shape.kind === 'field') return value;
	if (shape.kind === 'array') return Array.isArray(value) ? value.map((row) => omitSensitive(shape.row, row)) : value;
	if (!isPlainObject(value)) return value;
	return Object.fromEntries(
		Object.entries(value).flatMap(([key, entry]) => {
			const child = Object.hasOwn(shape.fields, key) ? shape.fields[key] : undefined;
			if (!child) return [[key, entry]];
			return isSecretNode(child) ? [] : [[key, omitSensitive(child, entry)]];
		}),
	);
}
