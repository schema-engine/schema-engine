/** @jsxImportSource react */
import { defineStatic } from '@schema-engine/forms';
import { barWidth, CapitalChartSchema, FigureSchema } from './elements';

/**
 * A chart of the capital by year. `derived.data` is the result `data` is bound to, so the chart tells a visitor that
 * the answer is on its way (`aria-busy`) and says nothing wrong while it is not there.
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
