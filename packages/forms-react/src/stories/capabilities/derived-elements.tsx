import { defineStatic } from '@schema-engine/forms';
import { barWidth, CapitalChartSchema, FigureSchema } from '../../../../../test-utils/pension-quote.js';

/**
 * A chart of the capital by year, as plain markup: no chart library, so the story shows what a bound element receives.
 *
 * @remarks `derived.data` is the result `data` is bound to; the element is busy while it is `pending`.
 */
export const capitalChart = defineStatic({
	$type: 'capital-chart',
	metadata: { name: 'Capital chart', category: 'content' },
	schema: CapitalChartSchema,
	bindable: ['data'],
	render: ({ data, emptyText, derived }) => (
		<figure
			aria-label="Capital by year"
			aria-busy={derived.data?.status === 'pending' || undefined}
			data-status={derived.data?.status ?? 'literal'}
		>
			{data?.length ? (
				<ul>
					{data.map((point) => (
						<li key={point.year}>
							{point.year}:{' '}
							<meter min={0} max={100} value={barWidth(point.capital, data)}>
								{point.capital}
							</meter>
						</li>
					))}
				</ul>
			) : (
				<p>{emptyText}</p>
			)}
		</figure>
	),
});

/** One number with a label, in a polite live region so a screen reader hears it change. */
export const figure = defineStatic({
	$type: 'figure',
	metadata: { name: 'Figure', category: 'content' },
	schema: FigureSchema,
	bindable: ['value'],
	render: ({ label, value, derived }) => (
		<p data-status={derived.value?.status ?? 'literal'}>
			{label}:{' '}
			<output aria-live="polite" aria-busy={derived.value?.status === 'pending' || undefined}>
				{value ?? '-'}
			</output>
		</p>
	),
});
