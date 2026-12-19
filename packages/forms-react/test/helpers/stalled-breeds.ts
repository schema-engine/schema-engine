import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';

/** The breeds of a cat, `lab` among them as one that cannot be chosen, and of a dog a list that never comes. */
export const stalledBreeds = defineDerivation({
	$type: 'stalled-breeds',
	metadata: { name: 'Breeds from a server' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.string(), label: z.string(), disabled: z.optional(z.boolean()) })),
	async: true,
	derive: ({ inputs }) =>
		inputs.animal === 'cat'
			? Promise.resolve([
					{ value: 'lab', label: 'Labrador', disabled: true },
					{ value: 'siamese', label: 'Siamese' },
				])
			: new Promise<never>(() => {}),
});
