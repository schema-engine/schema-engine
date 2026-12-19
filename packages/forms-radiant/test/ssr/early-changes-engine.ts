import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { testAction, type TestActionContext } from '../adapters/test-actions';

const yearsLeft = defineDerivation({
	$type: 'years-left',
	metadata: { name: 'Years left' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	derive: ({ inputs }) => 65 - inputs.age,
});

/** The engine of the fixture, which the server renders and the client binds, with `track` run on every change. */
export const createEarlyChangesEngine = (track: (context: TestActionContext) => void = () => {}) =>
	createRadiantFormEngine({
		elements: schemaFormRegistrations,
		derivations: [yearsLeft],
		actions: [
			testAction('track', ['form_change'], async (context) => {
				track(context);
				return { success: true };
			}),
		],
	});
