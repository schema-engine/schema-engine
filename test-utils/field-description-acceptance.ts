/**
 * Shared browser acceptance for what describes a field's control: every renderer mounts each default element with an
 * error, with a description and with both, and checks that `aria-describedby` only names elements that exist and that
 * the text a user needs reaches the control's accessible description.
 *
 * @remarks
 * The elements are those of the focus table (`packages/forms/test/default-elements/field-focus-behaviour.ts`), one
 * per default `$type`, so a new element is covered by both. The description is read the way assistive technology
 * does: the text of the elements `aria-describedby` names, found by id, hidden or not. A control that names no
 * element, or a name no element carries, fails.
 */
import { describe, expect, test } from 'vitest';
import {
	fieldFocusBehaviour,
	type FieldFocusCase,
} from '../packages/forms/test/default-elements/field-focus-behaviour';
import type { MountFocusForm } from './field-focus-acceptance';

/**
 * Where a renderer's elements are not the table's yet.
 *
 * @remarks
 * `lacks` lists the elements the renderer does not have, `only` the elements to run when a port replaces only some. `awaiting` maps an element to the issue that gives its
 * control what it needs: its cases are expected to fail (`test.fails`), so the entry has to go when the fix lands.
 */
export interface FieldDescriptionAdaptation {
	readonly lacks?: readonly string[];
	/** The only elements to run, for a port of the registry that replaces some of the shared ones. */
	readonly only?: readonly string[];
	readonly awaiting?: Readonly<Record<string, string>>;
}

const errorText = 'This value is not allowed';
const descriptionText = 'Shown as help under the control';

type Describing = 'error' | 'description' | 'both';

const describings: readonly Describing[] = ['error', 'description', 'both'];

/** The ids every `aria-describedby` of the page names, and the ones no element carries. */
function describedBy(): { carriers: readonly Element[]; missing: readonly string[] } {
	const carriers = [...document.querySelectorAll('[aria-describedby]')];
	const missing = carriers.flatMap((carrier) =>
		(carrier.getAttribute('aria-describedby') ?? '')
			.split(/\s+/)
			.filter((id) => id !== '' && document.getElementById(id) === null),
	);
	return { carriers, missing };
}

const descriptionOf = (carrier: Element): string =>
	(carrier.getAttribute('aria-describedby') ?? '')
		.split(/\s+/)
		.map((id) => document.getElementById(id)?.textContent ?? '')
		.join(' ');

async function check(mount: MountFocusForm, behaviour: FieldFocusCase, describing: Describing): Promise<void> {
	const element = {
		...behaviour.element,
		...(describing === 'error' ? {} : { description: descriptionText }),
		...(describing === 'description' ? {} : { rules: [{ $type: 'required', message: errorText }] }),
	};
	const wanted = [
		...(describing === 'error' ? [] : [descriptionText]),
		...(describing === 'description' ? [] : [errorText]),
	];
	const { container, cleanup } = await mount({
		id: 'field-description',
		steps: [{ id: 'main', title: 'Main', elements: [element] }],
	});
	try {
		if (describing !== 'description') await container.validate();
		for (const text of wanted) {
			await expect.poll(() => document.body.textContent, { message: `the form shows ${text}` }).toContain(text);
		}
		await expect
			.poll(
				() =>
					wanted.filter(
						(text) => !describedBy().carriers.some((carrier) => descriptionOf(carrier).includes(text)),
					),
				{
					message: 'a control is described by every text the field shows',
				},
			)
			.toEqual([]);
		expect(describedBy().missing, 'aria-describedby names only elements that exist').toEqual([]);
	} finally {
		cleanup();
	}
}

/**
 * Registers a test per default element and per way of describing it, each mounting the element alone.
 *
 * @remarks `mount` is called once per test, into `document.body`, and its `cleanup` runs when the test ends.
 */
export function describeFieldDescription(
	label: string,
	mount: MountFocusForm,
	adaptation: FieldDescriptionAdaptation = {},
): void {
	describe(`${label}: what describes a control exists and is read with it`, () => {
		const cases = fieldFocusBehaviour
			.filter((behaviour) => !adaptation.lacks?.includes(behaviour.name))
			.filter((behaviour) => adaptation.only?.includes(behaviour.name) ?? true)
			.flatMap((behaviour) =>
				describings.map(
					(describing) => [`${behaviour.name} with ${describing}`, behaviour, describing] as const,
				),
			);
		const awaitingCase = ([, behaviour]: (typeof cases)[number]) =>
			adaptation.awaiting?.[behaviour.name] !== undefined;

		test.each(cases.filter((run) => !awaitingCase(run)))('%s', (_name, behaviour, describing) =>
			check(mount, behaviour, describing),
		);
		test.fails.each(cases.filter(awaitingCase))('%s, until its issue is fixed', (_name, behaviour, describing) =>
			check(mount, behaviour, describing),
		);
	});
}
