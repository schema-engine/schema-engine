import type { FormConfig } from '@schema-engine/forms';

/**
 * A pension quote. The form asks for an age and a salary, and two derivations work out what the visitor would be
 * insured for.
 *
 * @remarks
 * Each `derivations` entry names a registered derivation by `$type` and gives it an `id`. Its `inputs` map each input
 * name the derivation declares to a field (`'age'`) or to the result of another derivation (`{ $from: 'years-left' }`),
 * so `insured-sum` reads the result of `years-left`. The `report_quote` action reads the result with
 * `context.form.getDerived`. Nothing runs until a result is read, and a result is empty until its inputs are filled in.
 * `projection` asks a server, so it waits 300 ms for the visitor to stop typing before it sends a request.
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
			],
		},
	],
	derivations: [
		{ $type: 'years-left', id: 'years-left', retirementAge: 65, inputs: { age: 'age' } },
		{
			$type: 'insured-sum',
			id: 'insured-sum',
			share: 0.5,
			inputs: { salary: 'salary', years: { $from: 'years-left' } },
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
