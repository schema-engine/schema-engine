import * as z from 'zod/mini';
import { defineAction, type ActionConfigBase } from '@schema-engine/actions';
import type { BuilderActionBaseContext, FormActionTrigger } from '@schema-engine/forms';

/** What `report_quote` announces: the insured sum, or `undefined` while it cannot be worked out. */
export interface Quote {
	insured: number | undefined;
}

/** Where quotes go. A real app hands them to its own state here instead. */
export const quotes = new EventTarget();

const defineFormAction = defineAction<BuilderActionBaseContext, FormActionTrigger>();

/**
 * An action that reads a derivation: `context.form.getDerived` answers with the same result the runtime holds.
 *
 * @remarks
 * A result is `ready` with a `value`, or something else while an input is empty or the derivation failed, so the action
 * checks `status` before it uses `value`.
 */
export const reportQuote = defineFormAction<ActionConfigBase<'report_quote'>>({
	$type: 'report_quote',
	schema: z.strictObject({}),
	metadata: { name: 'Report quote', defaultTriggers: ['form_change'] },
	execute: ({ form }) => {
		const result = form.getDerived?.('insured-sum');
		const insured = result?.status === 'ready' ? (result.value as number) : undefined;
		quotes.dispatchEvent(new CustomEvent<Quote>('quote', { detail: { insured } }));
		return { success: true };
	},
});
