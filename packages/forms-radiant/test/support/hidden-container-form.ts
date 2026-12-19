/**
 * Containers that are hidden at first render: a fieldset with a constrained child, a nested fieldset and an array of its
 * own, an array whose rows hold a hidden fieldset, and a hidden array. `mode` and each row's `kind` show them.
 */
export const hiddenContainerConfig = {
	id: 'hidden-containers',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'mode', name: 'mode', label: 'Mode' },
				{
					$type: 'fieldSet',
					id: 'address',
					name: 'address',
					legend: 'Address',
					constraints: [{ field: 'mode', operator: 'equals', value: 'yes', $type: 'show' }],
					elements: [
						{
							$type: 'input',
							id: 'street',
							name: 'street',
							label: 'Street',
							rules: [{ $type: 'required', message: 'Street is required' }],
						},
						{
							$type: 'input',
							id: 'note',
							name: 'note',
							label: 'Note',
							constraints: [{ field: 'street', operator: 'equals', value: 'none', $type: 'hide' }],
						},
						{
							$type: 'fieldSet',
							id: 'geo',
							name: 'geo',
							legend: 'Position',
							elements: [{ $type: 'input', id: 'lat', name: 'lat', label: 'Latitude' }],
						},
						{
							$type: 'arrayElements',
							id: 'phones',
							name: 'phones',
							label: 'Phones',
							elements: [{ $type: 'input', id: 'number', name: 'number', label: 'Number' }],
						},
					],
				},
				{
					$type: 'arrayElements',
					id: 'people',
					name: 'people',
					label: 'People',
					elements: [
						{ $type: 'input', id: 'kind', name: 'kind', label: 'Kind' },
						{
							$type: 'fieldSet',
							id: 'company',
							name: 'company',
							legend: 'Company',
							constraints: [{ field: 'kind', operator: 'equals', value: 'org', $type: 'show' }],
							elements: [{ $type: 'input', id: 'vat', name: 'vat', label: 'VAT' }],
						},
						{
							$type: 'input',
							id: 'code',
							name: 'code',
							label: 'Code',
							constraints: [{ field: 'kind', operator: 'equals', value: 'lock', $type: 'disable' }],
						},
					],
				},
				{
					$type: 'arrayElements',
					id: 'extras',
					name: 'extras',
					label: 'Extras',
					constraints: [{ field: 'mode', operator: 'equals', value: 'yes', $type: 'show' }],
					elements: [{ $type: 'input', id: 'extra', name: 'extra', label: 'Extra' }],
				},
				{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
			],
		},
	],
};

export const hiddenContainerDefaults = {
	address: { phones: ['123'] },
	people: [{ kind: 'person' }],
	extras: ['x'],
};

/** The controls inside a container that is hidden while `mode` is not `yes`. */
export const addressControls = ['address.street', 'address.note', 'address.geo.lat', 'address.phones.0'];
