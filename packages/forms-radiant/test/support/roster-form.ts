import { ArrayElementConfigSchema } from '@schema-engine/forms/default-elements';
import * as z from 'zod/mini';
import { FormArrayElements } from '@/elements/inputs/form-array-elements';
import { ArrayElementRegistration } from '@/elements/inputs/form-array-elements.registration';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

/**
 * An array type of an application: its schema takes one name only, and its render adds a key of its own and copies the
 * children with labels of its own.
 */
const rosterRegistration = {
	...ArrayElementRegistration,
	$type: 'roster',
	schema: z.extend(ArrayElementConfigSchema, { $type: z.literal('roster'), name: z.literal('people') }),
	render: (config: Parameters<typeof FormArrayElements>[0]) =>
		FormArrayElements({
			...config,
			tone: 'compact',
			elements: config.elements.map((element) => ({ ...element, label: 'Roster cells' })),
		} as typeof config),
};

/** An array type whose render gives its children a key their schema does not take. */
const taggedRegistration = {
	...ArrayElementRegistration,
	$type: 'tagged',
	schema: z.extend(ArrayElementConfigSchema, { $type: z.literal('tagged') }),
	render: (config: Parameters<typeof FormArrayElements>[0]) =>
		FormArrayElements({
			...config,
			elements: config.elements.map((element) => ({ ...element, tone: 'compact' })),
		} as typeof config),
};

export const createRosterEngine = () =>
	createRadiantFormEngine({ elements: [...schemaFormRegistrations, rosterRegistration, taggedRegistration] });

const cells = (id: string) => ({
	$type: 'arrayElements',
	id,
	name: 'cells',
	elements: [{ $type: 'input', id: `${id}Cell`, name: 'cell', label: 'Cell' }],
});

/**
 * A roster whose rows are arrays, teams with an array of arrays in each row, and two arrays of the same name without an
 * id, which `mode` shows one of: the rows of one are arrays, those of the other text.
 */
export const rosterConfig = {
	id: 'roster',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'mode', name: 'mode', label: 'Mode' },
				{
					$type: 'roster',
					id: 'people',
					name: 'people',
					label: 'People',
					addButtonText: 'Add person',
					elements: [cells('cells')],
				},
				{
					$type: 'arrayElements',
					name: 'items',
					addButtonText: 'Add grid row',
					constraints: [{ field: 'mode', operator: 'equals', value: 'grid', $type: 'show' }],
					elements: [cells('gridCells')],
				},
				{
					$type: 'arrayElements',
					name: 'items',
					addButtonText: 'Add line',
					constraints: [{ field: 'mode', operator: 'equals', value: 'text', $type: 'show' }],
					elements: [{ $type: 'input', id: 'line', name: 'line', label: 'Line', defaultValue: 'new line' }],
				},
				{
					$type: 'tagged',
					id: 'tags',
					name: 'tags',
					addButtonText: 'Add tag',
					elements: [{ $type: 'input', id: 'tag', name: 'tag', label: 'Tag' }],
				},
				{
					$type: 'arrayElements',
					id: 'teams',
					name: 'teams',
					addButtonText: 'Add team',
					elements: [
						{ $type: 'input', id: 'team', name: 'team', label: 'Team' },
						{
							$type: 'arrayElements',
							id: 'shifts',
							name: 'shifts',
							addButtonText: 'Add shift',
							elements: [cells('shiftCells')],
						},
					],
				},
			],
		},
	],
};

export const rosterDefaults = {
	mode: 'text',
	people: [['a']],
	items: ['x'],
	tags: ['t'],
	teams: [
		{ team: 'first', shifts: [] },
		{ team: 'second', shifts: [] },
	],
};
