import type * as z from 'zod/mini';
import { isZodType } from './is-zod-type.js';

/**
 * The schema of the object a Zod schema is, looking through a pipe to its input: what an element's authored keys are
 * declared by, whatever its output is piped into.
 *
 * @returns The object schema, or `undefined` for any other schema, Zod or not
 */
export function zodObjectOf(schema: unknown): z.ZodMiniObject | undefined {
	let current: unknown = schema;
	while (isZodType(current) && current._zod.def.type === 'pipe') {
		current = (current._zod.def as unknown as { in: unknown }).in;
	}
	return isZodType(current) && current._zod.def.type === 'object' ? (current as z.ZodMiniObject) : undefined;
}
