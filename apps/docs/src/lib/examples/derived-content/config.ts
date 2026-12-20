import type { FormConfig } from '@schema-engine/forms';

/**
 * A pension quote. The form asks for an age and a salary, and two derivations work out what the visitor would be
 * insured for. The years to work and the insured sum are fields that start from those results, and two elements below
 * the fields show what a server projects.
 *
 * @remarks
 * Each `derivations` entry names a registered derivation by `$type` and gives it an `id`. Its `inputs` map each input
 * name the derivation declares to a field (`'age'`) or to the result of another derivation (`{ $from: 'id' }`). The
 * `report_quote` action reads a result with `context.form.getDerived`. Nothing runs until a result is read, and a
 * result is empty until its inputs are filled in.
 * `projection` asks a server, so it waits 300 ms for the visitor to stop typing before it sends a request.
 *
 * A field's `defaultValue` takes `{ $from }` too: `years` holds the years left until the visitor edits it, and
 * `insured` is `readOnly`, so it always holds what `insured-sum` works out from the salary and the `years` field. Both
 * are submitted with the form.
 *
 * A bindable key of an element takes `{ $from, path? }` where it takes a literal: `capital-chart` and `figure` show the
 * `series` and the `monthlyPension` of the projection, whose answer is an object, by `path`. A bound element renders
 * again each time its result changes, and what it shows is not submitted.
 */
export const quote: FormConfig = {
	id: 'pension-quote',
	title: 'Pension quote',
	steps: [
		{
			id: 'you',
			title: 'About you',
			elements: [
				{ $type: 'input', id: 'age', name: 'age', label: 'Your age', inputMode: 'numeric' },
				{ $type: 'input', id: 'salary', name: 'salary', label: 'Yearly salary', inputMode: 'numeric' },
				{
					$type: 'number',
					id: 'years',
					name: 'years',
					label: 'Years to work',
					defaultValue: { $from: 'years-left' },
				},
				{
					$type: 'number',
					id: 'insured',
					name: 'insured',
					label: 'Insured sum',
					readOnly: true,
					defaultValue: { $from: 'insured-sum' },
				},
				{
					$type: 'figure',
					id: 'monthly',
					label: 'Monthly pension',
					value: { $from: 'projection', path: 'monthlyPension' },
				},
				{
					$type: 'capital-chart',
					id: 'capital',
					data: { $from: 'projection', path: 'series' },
					emptyText: 'The projection appears once you have filled in your age and salary.',
				},
			],
		},
	],
	derivations: [
		{ $type: 'years-left', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } },
		{
			$type: 'insured-sum',
			id: 'insured-sum',
			share: 0.5,
			inputs: { salary: 'salary', years: 'years' },
		},
		{
			$type: 'pension-projection',
			id: 'projection',
			url: 'https://api.example.com/pension/projection',
			inputs: { age: 'age', salary: 'salary' },
			debounce: 300,
		},
	],
	actions: [{ $type: 'report_quote', id: 'report-quote', triggers: ['form_change'] }],
};
