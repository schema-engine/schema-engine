/** The translations the server renders the fixture with, and the form that shows each string they replace. */
export const germanMessages = {
	selectedOptions: 'Ausgewählte Optionen',
	clearSelection: 'Auswahl löschen',
	showOptions: 'Optionen anzeigen',
	showSuggestions: 'Vorschläge anzeigen',
	otpCharacter: 'Zeichen {index} von {count}',
	increment: 'Erhöhen',
	decrement: 'Verringern',
	noResults: 'Keine Treffer.',
	dropZoneTitle: 'Datei hochladen',
	dropZoneTitleMultiple: 'Dateien hochladen',
	dropZoneUpload: 'Ziehen oder klicken, um hochzuladen',
	dropZoneReplace: 'Ziehen oder klicken, um zu ersetzen',
	dropZoneAccepts: 'Akzeptiert {types}',
	dropZoneSizeBetween: 'zwischen {min} und {max}',
	dropZoneSizeMin: 'mindestens {min}',
	dropZoneSizeMax: 'weniger als {max}',
	dropZoneMoreFiles: '{files} und {count} weitere',
	locale: 'de',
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
				{
					$type: 'number',
					id: 'seats',
					name: 'seats',
					label: 'Seats',
					defaultValue: 2,
					constraints: [{ field: 'code', operator: 'equals', value: '0000', $type: 'disable' }],
				},
				{ $type: 'drop-zone', id: 'photo', name: 'photo', label: 'Photo', maxSize: 512 },
				{
					$type: 'drop-zone',
					id: 'scans',
					name: 'scans',
					label: 'Scans',
					maxFiles: 3,
					accept: { 'image/png': ['.png'], 'application/pdf': ['.pdf'] },
					minSize: 1024,
					maxSize: 2 * 1024 * 1024,
				},
				{ $type: 'drop-zone', id: 'proofs', name: 'proofs', label: 'Proofs', maxFiles: 5, minSize: 1536 },
				{
					$type: 'arrayElements',
					id: 'guests',
					name: 'guests',
					label: 'Guests',
					minItems: 1,
					elements: [{ $type: 'number', id: 'age', name: 'age', label: 'Age' }],
				},
			],
		},
	],
};
