import type { FormConfig } from '@schema-engine/forms';

/**
 * A profile: a country, the edition of the catalogue the professions are listed from, a profession, and the
 * languages the person speaks. The options of the last two are not written in the document: each `{ $from }` is
 * the result of an asynchronous derivation that asks a server.
 *
 * @remarks
 * Choosing another country or another edition asks again. The profession select keeps showing the list it has
 * while the new one is on its way, and a profession the new list does not hold stays what the form holds: it is
 * refused as a mismatch when the form is checked, and the visitor chooses again. The languages select takes
 * several values (`multiple`), so the form holds the list of those chosen, and refuses the whole list when one of
 * them is not an option.
 */
export const profile: FormConfig = {
	id: 'profile',
	title: 'Your profile',
	steps: [
		{
			id: 'about',
			title: 'About you',
			elements: [
				{
					$type: 'select',
					id: 'country',
					name: 'country',
					label: 'Country',
					options: [
						{ value: 'nl', label: 'Netherlands' },
						{ value: 'de', label: 'Germany' },
					],
				},
				{
					$type: 'select',
					id: 'edition',
					name: 'edition',
					label: 'List edition',
					options: [
						{ value: '2025', label: '2025' },
						{ value: '2026', label: '2026' },
					],
				},
				{
					$type: 'select',
					id: 'profession',
					name: 'profession',
					label: 'Profession',
					options: { $from: 'professions' },
				},
				{
					$type: 'select',
					id: 'languages',
					name: 'languages',
					label: 'Languages',
					multiple: true,
					options: { $from: 'languages' },
				},
				{ $type: 'submit', id: 'save', name: 'save', label: 'Save' },
			],
		},
	],
	derivations: [
		{
			$type: 'professions-of',
			id: 'professions',
			url: 'https://api.example.com/professions',
			inputs: { country: 'country', edition: 'edition' },
		},
		{
			$type: 'languages-of',
			id: 'languages',
			url: 'https://api.example.com/languages',
			inputs: { country: 'country' },
		},
	],
};

/** A profile saved earlier, which the form starts from: the lists are asked for it when the form opens. */
export const savedProfile = {
	country: 'nl',
	edition: '2025',
	profession: 'tailor',
	languages: ['nl', 'en'],
};
