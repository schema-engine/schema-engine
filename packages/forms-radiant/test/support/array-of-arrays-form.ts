/** An array whose only child is an array: its rows are that array's value, not records. */
export const arrayOfArraysConfig = {
	id: 'array-of-arrays',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'arrayElements',
					id: 'matrix',
					name: 'matrix',
					label: 'Matrix',
					addButtonText: 'Add row',
					elements: [
						{
							$type: 'arrayElements',
							id: 'cells',
							name: 'cells',
							label: 'Cells',
							addButtonText: 'Add cell',
							elements: [{ $type: 'input', id: 'cell', name: 'cell', label: 'Cell' }],
						},
					],
				},
			],
		},
	],
};

export const arrayOfArraysDefaults = { matrix: [['a']] };
