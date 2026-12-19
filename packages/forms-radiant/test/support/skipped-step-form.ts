/** A second step that `mode` skips unless it is `open`, holding an array and a field that it disables when it is `lock`. */
export const skippedStepConfig = {
	id: 'skipped-step',
	steps: [
		{ id: 'first', title: 'First', elements: [{ $type: 'input', id: 'mode', name: 'mode', label: 'Mode' }] },
		{
			id: 'second',
			title: 'Second',
			constraints: [{ field: 'mode', operator: 'equals', value: 'open', $type: 'show' }],
			elements: [
				{
					$type: 'arrayElements',
					id: 'people',
					name: 'people',
					label: 'People',
					constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
					elements: [{ $type: 'input', id: 'kind', name: 'kind', label: 'Kind' }],
				},
				{
					$type: 'input',
					id: 'code',
					name: 'code',
					label: 'Code',
					constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
				},
			],
		},
	],
};

export const skippedStepDefaults = { mode: 'lock', people: [{ kind: 'a' }], code: '' };
