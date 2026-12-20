import * as z from 'zod/mini';

/**
 * Child-element contract for container schemas.
 *
 * The parent schema only requires `$type` on each child. A container also declares
 * `childPaths: [{ keys: ['elements'], list: true }]`, and the engine validates each child against its
 * registrations through that path, as the author wrote it, after the parent schema succeeds.
 */
export const elementChildrenSchema = z.array(z.looseObject({ $type: z.string() }));

export type ElementChildrenInput = z.input<typeof elementChildrenSchema>;
export type ElementChildrenOutput = z.output<typeof elementChildrenSchema>;
