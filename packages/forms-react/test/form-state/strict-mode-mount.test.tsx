import { StrictMode } from 'react';
import { afterEach, expect, test } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import * as z from 'zod/mini';
import { createFormEngine, type BuilderActionRuntimeContext } from '@schema-engine/forms';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { FormProvider } from '../../src/components/form-provider';
import { FormEngineContext } from '../../src/components/provider';

/** What each run of the `prefill` action did: it waits as a `fetch` does, and rejects with an `AbortError` when its signal aborts. */
const runs: Array<{ trigger: string; aborted: boolean | undefined }> = [];

const engine = createFormEngine({
	elements: [InputElementRegistration],
	actions: [
		{
			$type: 'prefill',
			schema: z.object({}),
			metadata: { name: 'Prefill', category: 'test' },
			execute: async ({ signal, trigger }: BuilderActionRuntimeContext) => {
				const run: (typeof runs)[number] = { trigger, aborted: undefined };
				runs.push(run);
				await new Promise<void>((resolve) => {
					const timer = setTimeout(resolve, 30);
					signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true });
				});
				run.aborted = signal.aborted;
				if (signal.aborted) throw new DOMException('Prefill aborted', 'AbortError');
				return { success: true };
			},
		},
	],
});

afterEach(() => {
	cleanup();
	runs.length = 0;
});

const config = engine.validateForm({
	id: 'prefill-form',
	steps: [{ id: 'one', title: 'One', elements: [{ $type: 'input', name: 'name', id: 'name' }] }],
	actions: [
		{ $type: 'prefill', id: 'mounted', triggers: ['form_mount'] },
		{ $type: 'prefill', id: 'leaving', triggers: ['form_unmount'] },
	],
});

const renderForm = (strict: boolean) => {
	const form = (
		<FormEngineContext.Provider value={{ engine }}>
			<FormProvider config={config}>
				<span>form</span>
			</FormProvider>
		</FormEngineContext.Provider>
	);
	return render(strict ? <StrictMode>{form}</StrictMode> : form);
};

const mounts = () => runs.filter(({ trigger }) => trigger === 'form_mount');

test('a form_mount action survives StrictMode: it completes once with a signal that is not aborted', async () => {
	renderForm(true);

	await waitFor(() => expect(mounts().filter(({ aborted }) => aborted === false)).toHaveLength(1));
	await new Promise((resolve) => setTimeout(resolve, 80));
	expect(mounts().filter(({ aborted }) => aborted === false)).toHaveLength(1);
	expect(mounts().map(({ aborted }) => aborted)).toEqual([true, false]);
});

test('without StrictMode the action runs once, and the form unmounting fires form_unmount once', async () => {
	const { unmount } = renderForm(false);
	await waitFor(() => expect(mounts().map(({ aborted }) => aborted)).toEqual([false]));

	unmount();

	await waitFor(() => expect(runs.filter(({ trigger }) => trigger === 'form_unmount')).toHaveLength(1));
	await waitFor(() => expect(runs.at(-1)?.aborted).toBe(false));
	expect(mounts()).toHaveLength(1);
});
