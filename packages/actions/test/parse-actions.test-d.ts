import { expectTypeOf } from 'vitest';
import { ActionDispatcher } from '../src/dispatcher';
import { parseActions } from '../src/parse-actions';
import { createRegistry } from '@schema-engine/registry';
import type {
	ActionConfigBase,
	ActionConfigInput,
	ActionRegistration,
	ParsedAction,
	ParsedActionSequence,
	TriggerInput,
	TriggerItem,
} from '../src/types';

const registry = createRegistry('Action', [] as ActionRegistration[]);
const dispatcher = new ActionDispatcher(registry);
const raw = [{ id: 'a', $type: 'post' }];

// @ts-expect-error raw object literals are not parsed actions
void dispatcher.dispatch({ actions: [{ id: 'a', $type: 'post' }], trigger: 'submit', context: {} });
// @ts-expect-error a typed config is not a parsed action
void dispatcher.dispatch({ actions: raw satisfies ActionConfigBase[], trigger: 'submit', context: {} });
// @ts-expect-error hasMatching takes parsed actions too
dispatcher.hasMatching(raw, 'submit');

const result = parseActions(registry, raw);
if (result.success) {
	expectTypeOf(result.data).toEqualTypeOf<ParsedActionSequence>();
	void dispatcher.dispatch({ actions: result.data, trigger: 'submit', context: {} });
	dispatcher.hasMatching(result.data, 'submit');
	expectTypeOf(result.data[0]).toExtend<ParsedAction | readonly ParsedAction[] | undefined>();
}

// a parsed entry holds items only; what an author writes is a name or an item
expectTypeOf<ActionConfigBase['triggers']>().toEqualTypeOf<readonly TriggerItem[] | undefined>();
expectTypeOf<ActionConfigInput['triggers']>().toEqualTypeOf<readonly TriggerInput[] | undefined>();
expectTypeOf<'submit'>().toExtend<TriggerInput>();
expectTypeOf<{ trigger: 'submit' }>().toExtend<TriggerInput>();
// @ts-expect-error a parsed entry does not hold a bare name
const bare: ActionConfigBase = { id: 'a', $type: 'post', triggers: ['submit'] };
void bare;

// a lane is a string, and accept sees the item that matched
void dispatcher.dispatch({
	actions: [],
	trigger: 'submit',
	context: {},
	lane: 'email',
	accept: (item) => item.trigger === 'submit',
});
// @ts-expect-error a lane key is a string
void dispatcher.dispatch({ actions: [], trigger: 'submit', context: {}, lane: 1 });
