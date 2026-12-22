/**
 * A form whose submit button `mode` disables (`lock`), beside a constrained field that stays shown, and a list whose rows
 * hold a button with no `id` that the constraint of the list disables.
 */
export const staticStateConfig = {
	id: 'static-state',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'mode', name: 'mode', label: 'Mode' },
				{
					$type: 'input',
					id: 'code',
					name: 'code',
					label: 'Code',
					constraints: [{ field: 'mode', operator: 'equals', value: 'gone', $type: 'hide' }],
				},
				{
					$type: 'submit',
					id: 'send',
					label: 'Send',
					constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
				},
				{
					$type: 'arrayElements',
					id: 'rows',
					name: 'rows',
					defaultValue: [{ note: 'one' }],
					constraints: [{ field: 'mode', operator: 'equals', value: 'lock', $type: 'disable' }],
					elements: [
						{ $type: 'input', id: 'note', name: 'note', label: 'Note' },
						{ $type: 'submit', label: 'Send row' },
					],
				},
			],
		},
	],
};
