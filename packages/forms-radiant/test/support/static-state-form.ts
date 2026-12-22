/** A form whose submit button `mode` disables (`lock`), beside a constrained field that stays shown. */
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
			],
		},
	],
};
