/** The translations the server renders the fixture with, and the form that shows each string they replace. */
export const germanMessages = {
	required: 'Pflichtfeld',
	selectedOptions: 'Ausgewählte Optionen',
	clearSelection: 'Auswahl löschen',
	showOptions: 'Optionen anzeigen',
	showSuggestions: 'Vorschläge anzeigen',
	otpCharacter: 'Zeichen {index} von {count}',
};

const options = [
	{ value: 'news', label: 'News' },
	{ value: 'sales', label: 'Sales' },
];

export const messagesSsrConfig = {
	id: 'messages-ssr',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'select',
					id: 'topics',
					name: 'topics',
					label: 'Topics',
					options,
					multiple: true,
					defaultValue: ['sales'],
				},
				{
					$type: 'combobox',
					id: 'teams',
					name: 'teams',
					label: 'Teams',
					options,
					multiple: true,
					defaultValue: ['news'],
				},
				{ $type: 'input-otp', id: 'code', name: 'code', label: 'Code', length: 4 },
				{
					$type: 'checkbox-group',
					id: 'channels',
					name: 'channels',
					label: 'Channels',
					options,
					rules: [{ $type: 'required', message: 'Pick a channel' }],
				},
			],
		},
	],
};
