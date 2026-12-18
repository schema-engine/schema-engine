import * as z from 'zod/mini';
import { BaseStaticSchema } from '@/schemas/base-field';
import { defineStatic } from '@/types';

const PointSchema = z.strictObject({ year: z.number(), capital: z.number() });

/** A display element whose `data` and `emptyText` a document may bind or write. */
export const chart = defineStatic({
	$type: 'chart',
	metadata: { name: 'Chart', description: 'A chart of capital by year', category: 'content' },
	schema: z.extend(BaseStaticSchema, {
		$type: z.literal('chart'),
		emptyText: z.optional(z.string()),
		data: z.optional(z.array(PointSchema)),
	}),
	bindable: ['data'],
	render: ({ data, derived }) => ({ data, derived }),
});

/** A display element with a defaulted bindable key and a required key that is not bindable. */
export const figure = defineStatic({
	$type: 'figure',
	metadata: { name: 'Figure', description: 'One number with a label', category: 'content' },
	schema: z.extend(BaseStaticSchema, {
		$type: z.literal('figure'),
		label: z.string(),
		value: z._default(z.number(), 0),
	}),
	bindable: ['value'],
	render: ({ label, value, derived }) => ({ label, value, derived }),
});

let sequence = 0;

/** An id of its own for each element a test binds, since a bound element needs a name or an id. */
export const uid = (): string => `bound-${(sequence += 1)}`;
