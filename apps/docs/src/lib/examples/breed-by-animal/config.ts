import type { FormConfig } from '@schema-engine/forms';

/**
 * Two selects: the animal, and its breed. The options of the breed are not written in the document: `{ $from:
 * 'breeds-of' }` is the result of the derivation of that id, which looks the breeds of the animal up.
 *
 * @remarks
 * A choice element lists `options` as a key a document may bind. Until the animal is chosen the derivation is
 * `idle` and the breed select has no option; once it is, the select shows the list the derivation answered and
 * shows another when the animal changes. A breed the new list does not hold is kept and refused as a mismatch
 * when the form is checked, as a disabled option is: the form never changes a value the visitor did not.
 */
export const breeds: FormConfig = {
	id: 'breeds',
	title: 'Your pet',
	steps: [
		{
			id: 'pet',
			title: 'Your pet',
			elements: [
				{
					$type: 'select',
					id: 'animal',
					name: 'animal',
					label: 'Animal',
					options: [
						{ value: 'dog', label: 'Dog' },
						{ value: 'cat', label: 'Cat' },
					],
				},
				{ $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds-of' } },
				{ $type: 'submit', id: 'save', name: 'save', label: 'Save' },
			],
		},
	],
	derivations: [{ $type: 'breeds-of', id: 'breeds-of', inputs: { animal: 'animal' } }],
};

/**
 * The same form with the breeds asked of a server. Only the derivation differs: the select is the same element, and it
 * keeps showing the old list until the new one arrives.
 */
export const fetchedBreedsForm: FormConfig = {
	id: 'fetched-breeds',
	title: 'Your pet',
	steps: [
		{
			id: 'pet',
			title: 'Your pet',
			elements: [
				{
					$type: 'select',
					id: 'animal',
					name: 'animal',
					label: 'Animal',
					options: [
						{ value: 'dog', label: 'Dog' },
						{ value: 'cat', label: 'Cat' },
					],
				},
				{ $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'fetched-breeds' } },
				{ $type: 'submit', id: 'save', name: 'save', label: 'Save' },
			],
		},
	],
	derivations: [
		{
			$type: 'fetched-breeds',
			id: 'fetched-breeds',
			url: 'https://api.example.com/breeds',
			inputs: { animal: 'animal' },
		},
	],
};

/**
 * The same form with the breeds written in the document. The derivation is `options-by`, which the app declares once;
 * each form writes its own lists, so no code changes when a breed is added.
 */
export const writtenBreedsForm: FormConfig = {
	id: 'written-breeds',
	title: 'Your pet',
	steps: [
		{
			id: 'pet',
			title: 'Your pet',
			elements: [
				{
					$type: 'select',
					id: 'animal',
					name: 'animal',
					label: 'Animal',
					options: [
						{ value: 'dog', label: 'Dog' },
						{ value: 'cat', label: 'Cat' },
					],
				},
				{ $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds-by-animal' } },
				{ $type: 'submit', id: 'save', name: 'save', label: 'Save' },
			],
		},
	],
	derivations: [
		{
			$type: 'options-by',
			id: 'breeds-by-animal',
			lists: {
				dog: [
					{ value: 'labrador', label: 'Labrador' },
					{ value: 'pug', label: 'Pug' },
				],
				cat: [
					{ value: 'siamese', label: 'Siamese' },
					{ value: 'persian', label: 'Persian' },
				],
			},
			inputs: { key: 'animal' },
		},
	],
};
