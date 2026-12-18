import * as z from 'zod/mini';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import { BaseStaticSchema, defineStatic } from '@schema-engine/forms';
import { boundServerShout } from '../../../../test-utils/bound-props-server';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

const readout = defineStatic({
	$type: 'readout',
	metadata: { name: 'Readout', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('readout'), text: z.optional(z.string()) }),
	bindable: ['text'],
	render: ({ text, derived, id }) =>
		jsx('output', { 'data-case': id, 'data-status': derived.text?.status ?? 'literal', children: text ?? '' }),
});

/** The engine of the bound element fixture, which the server renders and the client binds again. */
export const createBoundHydrationEngine = () =>
	createRadiantFormEngine({
		elements: [...schemaFormRegistrations, readout],
		derivations: [boundServerShout],
	});

/** The document of the fixture: a field `word` that starts as `abc`, and a readout of its upper-cased copy. */
export const boundHydrationDocument = () => ({
	id: 'bound-hydration',
	derivations: [{ $type: 'shout', id: 'loud', inputs: { word: 'word' } }],
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'word', name: 'word', label: 'Word', defaultValue: 'abc' },
				{ $type: 'readout', id: 'sync', text: { $from: 'loud' } },
			],
		},
	],
});
