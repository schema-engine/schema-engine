/**
 * An array that `mode` disables (`lock`) and requires (`need`), whose rows hold an array of their own and a field that a
 * constraint of its own disables unless the row's `kind` is `open`.
 */
export const disabledArrayConfig = {
	id: 'disabled-array',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'mode', name: 'mode', label: 'Mode' },
				{
					$type: 'arrayElements',
					id: 'people',
					name: 'people',
					label: 'People',
					initialValues: { kind: 'open' },
					constraints: [
						{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' },
						{ field: 'mode', operator: 'equals', value: 'need', $type: 'require' },
					],
					elements: [
						{ $type: 'input', id: 'kind', name: 'kind', label: 'Kind' },
						{
							$type: 'input',
							id: 'code',
							name: 'code',
							label: 'Code',
							constraints: [{ field: 'kind', operator: 'not_equals', value: 'open', $type: 'disable' }],
						},
						{
							$type: 'arrayElements',
							id: 'tags',
							name: 'tags',
							label: 'Tags',
							elements: [{ $type: 'input', id: 'tag', name: 'tag', label: 'Tag' }],
						},
					],
				},
			],
		},
	],
};

export const disabledArrayDefaults = { mode: 'lock', people: [{ kind: 'open', tags: ['a'] }] };
