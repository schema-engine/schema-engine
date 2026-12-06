import * as z from 'zod/mini';
import { createRegistry, safeParseStandardSchema } from '@schema-engine/registry';
import {
	ActionDispatcher,
	debounceSchema,
	defineAction,
	parseActions,
	type ActionConfigBase,
	type ActionDispatchResult,
	type Debounce,
} from '@schema-engine/actions';

type Trigger = 'edit' | 'submit';

interface Context {
	readonly text: string;
	readonly saved: string[];
}

const defineSave = defineAction<Context, Trigger>();

const save = defineSave<ActionConfigBase<'save'>>({
	$type: 'save',
	schema: z.object({}),
	metadata: { name: 'Save', defaultTriggers: ['submit'] },
	execute: async ({ config, text, saved }) => {
		saved.push(`${config.id}: ${text}`);
		return { success: true };
	},
});

const registry = createRegistry('Action', [save]);

/** The domain's triggers: `edit` takes `debounce`, checked by the package's `debounceSchema`; `submit` takes no option. */
const triggers = {
	edit: z.object({
		debounce: z.optional(z.custom<Debounce>((value) => safeParseStandardSchema(debounceSchema, value).success)),
	}),
	submit: null,
};

/** Parses the entries, then dispatches `edit` with the field as the lane, so two fields never wait on each other. */
export function createEditor(input: unknown, onResults: (results: ActionDispatchResult[]) => void) {
	const parsed = parseActions(registry, input, { triggers });
	if (!parsed.success) return { issues: parsed.issues };
	const dispatcher = new ActionDispatcher(registry, { onResults });
	const saved: string[] = [];
	return {
		saved,
		edit: (field: string, text: string) =>
			dispatcher.dispatch({ actions: parsed.data, trigger: 'edit', context: { text, saved }, lane: field }),
		leave: () => dispatcher.flush(),
		close: () => dispatcher.cancel(),
	};
}
