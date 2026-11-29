/**
 * Shared browser acceptance for the masked input: every renderer drives its real input with the cases of
 * `maskedInputBehaviour` and checks what the user sees, where the caret stands and what the form holds.
 *
 * @remarks
 * The cases are data (`packages/forms/test/default-elements/masked-input-behaviour.ts`); this file is the one
 * driver, so a renderer cannot read an action differently from the other. A renderer passes the way it mounts
 * its masked input.
 */
import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
	maskedInputBehaviour,
	type MaskedInputBehaviourCase,
} from '../packages/forms/test/default-elements/masked-input-behaviour';

/** A mounted masked input the driver can act on. */
export interface MountedMaskedInput {
	input: HTMLInputElement;
	/** What the form holds for the field right now. */
	value: () => string;
	/** Every value the renderer reported to the form (`onChange` or `on:input`) since it was mounted, in order. */
	reports: () => readonly string[];
}

/**
 * The order a browser fires the events that end an IME composition: Chrome and Firefox stop at `compositionend`,
 * Safari then fires one more `input` that is no longer composing.
 */
type CompositionOrder = 'compositionend-last' | 'trailing-input';

/** How a renderer mounts its masked input for one case, in the given `unmask` mode. */
export type MountMaskedInput = (options: {
	mask: string;
	definitions?: Record<string, string>;
	unmask: boolean;
	defaultValue?: string;
}) => Promise<MountedMaskedInput>;

async function perform(
	{ input, value, reports }: MountedMaskedInput,
	action: MaskedInputBehaviourCase['action'],
	order: CompositionOrder,
): Promise<void> {
	if (action.kind === 'compose') {
		const held = value();
		const reportedBefore = reports().length;
		input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
		const start = input.selectionStart ?? input.value.length;
		input.setRangeText(action.text, start, input.selectionEnd ?? start, 'end');
		const provisional = input.value;
		input.dispatchEvent(
			new InputEvent('input', {
				bubbles: true,
				isComposing: true,
				inputType: 'insertCompositionText',
				data: action.text,
			}),
		);
		expect(input.value, 'the provisional composition').toBe(provisional);
		expect(value(), 'the value during composition').toBe(held);
		expect(reports().slice(reportedBefore), 'the reports during composition').toEqual([]);
		input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: action.text }));
		if (order === 'trailing-input') {
			input.dispatchEvent(
				new InputEvent('input', {
					bubbles: true,
					isComposing: false,
					inputType: 'insertCompositionText',
					data: action.text,
				}),
			);
		}
		return;
	}
	if (action.kind === 'type') {
		if (action.text) await userEvent.keyboard(action.text);
		return;
	}
	if (action.kind === 'paste') {
		await navigator.clipboard.writeText(action.text);
		await userEvent.paste();
		return;
	}
	if (action.kind === 'cut') {
		await userEvent.cut();
		return;
	}
	await userEvent.keyboard(action.kind === 'backspace' ? '{Backspace}' : '{Delete}');
}

async function run(
	mount: MountMaskedInput,
	behaviour: MaskedInputBehaviourCase,
	unmask: boolean,
	order: CompositionOrder,
): Promise<void> {
	const mounted = await mount({
		mask: behaviour.mask,
		definitions: behaviour.definitions,
		unmask,
		defaultValue: unmask ? behaviour.defaultValue?.unmasked : behaviour.defaultValue?.masked,
	});
	const { input, value, reports } = mounted;

	input.focus();
	if (behaviour.typed) await userEvent.keyboard(behaviour.typed);
	expect(input.value, 'the display before the action').toBe(behaviour.from);

	const selection = behaviour.selection ?? input.value.length;
	const [start, end] = typeof selection === 'number' ? [selection, selection] : selection;
	input.setSelectionRange(start, end);
	const reportedBefore = reports().length;
	await perform(mounted, behaviour.action, order);

	await expect.poll(() => input.value).toBe(behaviour.shown);
	expect(input.selectionStart, 'the caret').toBe(behaviour.caret);
	expect(input.selectionEnd, 'the end of the selection').toBe(behaviour.caret);
	const held = unmask ? behaviour.unmasked : behaviour.shown;
	expect(value()).toBe(held);
	if (behaviour.action.kind === 'compose') {
		expect(reports().slice(reportedBefore), 'the final text, reported once').toEqual([held]);
	}
}

/**
 * Registers one test per case of the behaviour table, each run with the form holding the masked display and
 * again with `unmask: true`.
 *
 * @remarks `mount` is called once per run and the page is cleared after each test, so a renderer mounts into
 * `document.body`.
 */
export function describeMaskedInputBehaviour(label: string, mount: MountMaskedInput): void {
	afterEach(() => document.body.replaceChildren());

	describe(`${label}: the masked input behaviour`, () => {
		const runs = maskedInputBehaviour.flatMap((behaviour) =>
			behaviour.action.kind === 'compose'
				? ([
						[behaviour.name, behaviour, 'compositionend-last'],
						[`${behaviour.name} (Safari event order)`, behaviour, 'trailing-input'],
					] as const)
				: ([[behaviour.name, behaviour, 'compositionend-last']] as const),
		);

		test.each(runs)('%s', async (_name, behaviour, order) => {
			await run(mount, behaviour, false, order);
			document.body.replaceChildren();
			await run(mount, behaviour, true, order);
		});
	});
}
