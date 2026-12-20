import * as z from 'zod/mini';
import { BaseStaticSchema } from '@schema-engine/forms';

/** One point of the projection: the capital expected in a year. */
export const PointSchema = z.strictObject({ year: z.number(), capital: z.number() });

/**
 * A chart of the capital by year. `data` is what the projection answers, and `emptyText` is shown until it does.
 *
 * @remarks A key a document may bind is optional: until the derivation has an answer it is absent.
 */
export const CapitalChartSchema = z.extend(BaseStaticSchema, {
	$type: z.literal('capital-chart'),
	data: z.optional(z.array(PointSchema)),
	emptyText: z.optional(z.string()),
});

/** One number with a label. `value` is absent until the derivation it is bound to has an answer. */
export const FigureSchema = z.extend(BaseStaticSchema, {
	$type: z.literal('figure'),
	label: z.string(),
	value: z.optional(z.number()),
});

/** The width of a bar, as a percentage of the largest capital of the series. */
export const barWidth = (capital: number, series: readonly { capital: number }[]): number =>
	Math.round((capital / Math.max(1, ...series.map((point) => point.capital))) * 100);
