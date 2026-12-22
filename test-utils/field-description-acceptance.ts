/**
 * Shared browser acceptance for what describes and names a field's control: every renderer mounts each default
 * element with an error, with a description and with both, and checks that `aria-describedby` only names elements
 * that exist, that the text a user needs reaches the control's accessible description and that a control with an
 * error says it is invalid. It also mounts each element with its label and checks that the label names what it
 * labels and that the control's accessible name contains it.
 *
 * @remarks
 * The elements are those of the focus table (`packages/forms/test/default-elements/field-focus-behaviour.ts`), one
 * per default `$type`, so a new element is covered by both, and the groups the table has none for (the array, which
 * is visited through the fields of its rows). The description is read the way assistive technology
 * does: the text of the elements `aria-describedby` names, found by id, hidden or not. A control that names no
 * element, or a name no element carries, fails.
 *
 * The control that is invalid is the element that takes the `aria-describedby` naming the error: a renderer that
 * describes a control describes it as invalid, wherever it puts both (the input, or the group that holds the
 * options; a `group`'s role takes no `aria-invalid`, so the group carries none and its members hold it). With no
 * error, no element is invalid. An array's group is described by its error and no element is invalid (`membersInvalid: false`): the
 * `group` role takes no `aria-invalid`, and its rows are fields of their own, valid while the array's count is not.
 *
 * Each element's control is named by its label: its accessible name contains the label's text, so a control library
 * that names its control from something else (a select that is named by its value alone) fails. The control is the
 * focus table's target when that is a role and name, and otherwise the role the element's markup is known by.
 *
 * No label's `for` may name an id no element carries or an element no label labels (a `div`, which is not labelable:
 * a press on such a label focuses nothing), and a group, which its label names and does not focus
 * (`labelRefocuses: false` in the focus table, and the array, which the table does not hold), has the label's text as
 * its accessible name, as a `group` or a `radiogroup`.
 */
import { describe, expect, test } from 'vitest';
import { queryAllByRole } from '@testing-library/dom';
import {
	fieldFocusBehaviour,
	type FieldFocusCase,
} from '../packages/forms/test/default-elements/field-focus-behaviour';
import type { MountFocusForm } from './field-focus-acceptance';

/**
 * Where a renderer's elements are not the table's yet.
 *
 * @remarks
 * `lacks` lists the elements the renderer does not have, `only` the elements to run when a port replaces only some.
 */
export interface FieldDescriptionAdaptation {
	readonly lacks?: readonly string[];
	/** The only elements to run, for a port of the registry that replaces some of the shared ones. */
	readonly only?: readonly string[];
	/**
	 * The elements whose control library, by its design, puts no `aria-invalid` on the control the error describes,
	 * each with the reason and where the library shows it.
	 *
	 * @remarks
	 * Their "invalid with an error" case is registered as skipped, named with the reason, so the exclusion shows in
	 * every run; their "valid with none" case still runs. The renderer checks the library's own invalid output in its
	 * test instead. Not for a control the renderer could mark and does not: fix that.
	 */
	readonly invalidByLibrary?: Readonly<Record<string, string>>;
	/**
	 * The role of the control that carries an element's name, for an element whose control library gives it another
	 * role than the focus table's target does.
	 *
	 * @remarks For instance a React Aria `Select` is a `button` that opens a listbox, where the table names a `combobox`.
	 */
	readonly controlRoles?: Readonly<Record<string, string>>;
	/**
	 * The elements whose control has no role to find it by, each with the reason and the renderer's own test of its name.
	 *
	 * @remarks Their name case is registered as skipped, named with the reason, so the exclusion shows in every run.
	 */
	readonly namedElsewhere?: Readonly<Record<string, string>>;
	/**
	 * The selector of the controls that hold `aria-invalid` for a group, by element name, for a group whose members
	 * are not checkboxes.
	 *
	 * @remarks For instance the text slots of a code.
	 */
	readonly groupMembers?: Readonly<Record<string, string>>;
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

/** An element to run: a focus table case, or one of the groups the table has none for. */
type FieldCase = Pick<FieldFocusCase, 'name' | 'element' | 'labelRefocuses'> & {
	/** The role of the control that carries the name, for the groups the table does not hold. */
	readonly role?: string;
	/**
	 * `false` for a group whose members are not controls of the group, so that no element says it is invalid.
	 *
	 * @remarks The `group` role takes no `aria-invalid` (WAI-ARIA 1.2), and a checkbox group puts it on each checkbox
	 * because its checkboxes are the group's values, as a code of several slots puts it on each slot. An array's rows are fields of their own, valid while the array is
	 * not, so marking them would be wrong: the error reaches the group through `aria-describedby`, whose error text
	 * is a `role="alert"`, and no element is `aria-invalid`.
	 */
	readonly membersInvalid?: false;
};

/**
 * The role of the control a text target of the focus table stands for: a checkbox, a switch or a drop zone's button is
 * found by its visible label or text there, and a group by the text of one of its options.
 */
const roleOfTextTarget: Readonly<Record<string, string>> = {
	checkbox: 'checkbox',
	switch: 'switch',
	'checkbox-group': 'group',
	radio: 'radiogroup',
	'drop-zone': 'button',
};

/**
 * The groups the focus table has no case for.
 *
 * @remarks An array is visited through the fields of its rows, so it has no visit of its own to put in the table.
 */
const groupsOutsideTheTable: readonly FieldCase[] = [
	{
		name: 'array',
		role: 'group',
		element: {
			$type: 'arrayElements',
			id: 'items',
			name: 'items',
			label: 'Items',
			elements: [{ $type: 'input', id: 'item', name: 'item', label: 'Item' }],
		},
		labelRefocuses: false,
		membersInvalid: false,
	},
];

async function check(mount: MountFocusForm, behaviour: FieldCase, describing: Describing): Promise<void> {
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

/** The members of a group that hold its `aria-invalid`, unless {@link FieldDescriptionAdaptation.groupMembers} says. */
const checkboxMembers = 'input[type="checkbox"], [role="checkbox"]';

/**
 * Whether a control says it is invalid: it carries `aria-invalid="true"`. A `group` (a `fieldset` is one) says it
 * through its members alone: its role takes no `aria-invalid`, so it must carry none, and every member must.
 */
function saysInvalid(control: Element, invalid: ReadonlySet<Element>, members: string): boolean {
	if (control.getAttribute('role') !== 'group' && control.tagName !== 'FIELDSET') return invalid.has(control);
	if (control.hasAttribute('aria-invalid')) return false;
	const held = [...control.querySelectorAll(members)];
	return held.length > 0 && held.every((member) => invalid.has(member));
}

async function checkInvalid(
	mount: MountFocusForm,
	behaviour: FieldCase,
	erroring: boolean,
	members: string,
): Promise<void> {
	const element = {
		...behaviour.element,
		description: descriptionText,
		...(erroring ? { rules: [{ $type: 'required', message: errorText }] } : {}),
	};
	const { container, cleanup } = await mount({
		id: 'field-invalid',
		steps: [{ id: 'main', title: 'Main', elements: [element] }],
	});
	try {
		if (erroring) await container.validate();
		await expect
			.poll(() => document.body.textContent, { message: 'the form shows what it should' })
			.toContain(erroring ? errorText : descriptionText);
		const invalid = new Set(document.querySelectorAll('[aria-invalid="true"]'));
		if (!erroring) {
			expect([...invalid], 'no element is invalid while the field has no error').toEqual([]);
			return;
		}
		const described = describedBy().carriers.filter((carrier) => descriptionOf(carrier).includes(errorText));
		expect(described, 'a control is described by the error').not.toEqual([]);
		if (behaviour.membersInvalid === false) {
			expect([...invalid], 'the group takes no aria-invalid and its rows are valid').toEqual([]);
			return;
		}
		expect(
			described.filter((carrier) => !saysInvalid(carrier, invalid, members)),
			'the element that is described by the error is invalid',
		).toEqual([]);
	} finally {
		cleanup();
	}
}

/** The labels of the page whose `for` names an id no element carries. */
function labelsOfMissing(): readonly string[] {
	return [...document.querySelectorAll('label[for]')]
		.filter((label) => document.getElementById(label.getAttribute('for') ?? '') === null)
		.map((label) => `${label.textContent} (for="${label.getAttribute('for')}")`);
}

/** The labels of the page whose `for` names an element that no label labels, so that a press on them does nothing. */
function labelsOfNonLabelable(): readonly string[] {
	return [...document.querySelectorAll<HTMLLabelElement>('label[for]')]
		.filter((label) => document.getElementById(label.htmlFor) !== null && label.control === null)
		.map(
			(label) =>
				`${label.textContent} (for="${label.htmlFor}", a ${document.getElementById(label.htmlFor)?.localName})`,
		);
}

async function checkLabel(mount: MountFocusForm, behaviour: FieldCase): Promise<void> {
	const { cleanup } = await mount({
		id: 'field-label',
		steps: [{ id: 'main', title: 'Main', elements: [behaviour.element] }],
	});
	try {
		const label = String(behaviour.element.label);
		await expect.poll(() => document.body.textContent, { message: 'the form shows the label' }).toContain(label);
		expect(labelsOfMissing(), 'no label points at an id no element carries').toEqual([]);
		expect(labelsOfNonLabelable(), 'no label points at an element that no label labels').toEqual([]);
		if (behaviour.labelRefocuses === false) {
			const named = ['group', 'radiogroup'].flatMap((role) =>
				queryAllByRole(document.body, role, { name: label }),
			);
			expect(named, 'one group is named by the label text').toHaveLength(1);
		}
	} finally {
		cleanup();
	}
}

/** The role of the control that carries the name of an element: the adaptation's, the table target's or the markup's. */
function controlRoleOf(behaviour: FieldCase, adaptation: FieldDescriptionAdaptation): string {
	const listed = adaptation.controlRoles?.[behaviour.name];
	if (listed) return listed;
	if (behaviour.role) return behaviour.role;
	const table = fieldFocusBehaviour.find(({ name }) => name === behaviour.name);
	if (table && 'role' in table.target) return table.target.role;
	return roleOfTextTarget[behaviour.name] ?? 'textbox';
}

async function checkName(
	mount: MountFocusForm,
	behaviour: FieldCase,
	adaptation: FieldDescriptionAdaptation,
): Promise<void> {
	const { cleanup } = await mount({
		id: 'field-name',
		steps: [{ id: 'main', title: 'Main', elements: [behaviour.element] }],
	});
	try {
		const label = String(behaviour.element.label);
		const role = controlRoleOf(behaviour, adaptation);
		await expect.poll(() => document.body.textContent, { message: 'the form shows the label' }).toContain(label);
		/* A control may show only once its library has measured it, as a Base UI slider's thumb does. */
		await expect
			.poll(() => queryAllByRole(document.body, role), { message: `the form has a ${role}` })
			.not.toEqual([]);
		const controls = queryAllByRole(document.body, role);
		const named = queryAllByRole(document.body, role, { name: (name) => name.includes(label) });
		expect(
			controls.filter((control) => !named.includes(control)),
			`every ${role} is named by the label "${label}"`,
		).toEqual([]);
	} finally {
		cleanup();
	}
}

/**
 * Registers a test per default element and per way of describing it, each mounting the element alone, per
 * element a test that it is invalid with an error and not without, and per element a test that its label names it.
 *
 * @remarks `mount` is called once per test, into `document.body`, and its `cleanup` runs when the test ends.
 */
export function describeFieldDescription(
	label: string,
	mount: MountFocusForm,
	adaptation: FieldDescriptionAdaptation = {},
): void {
	describe(`${label}: what describes a control exists and is read with it`, () => {
		const runs = (behaviour: FieldCase) =>
			!adaptation.lacks?.includes(behaviour.name) && (adaptation.only?.includes(behaviour.name) ?? true);
		const cases = [...fieldFocusBehaviour, ...groupsOutsideTheTable]
			.filter(runs)
			.flatMap((behaviour) =>
				describings.map(
					(describing) => [`${behaviour.name} with ${describing}`, behaviour, describing] as const,
				),
			);
		test.each(cases)('%s', (_name, behaviour, describing) => check(mount, behaviour, describing));

		const elements = [...new Set(cases.map(([, behaviour]) => behaviour))];
		const invalidRuns = elements.flatMap((behaviour) =>
			([true, false] as const).map(
				(erroring) =>
					[
						`${behaviour.name} is ${erroring ? 'invalid with an error' : 'valid with none'}`,
						behaviour,
						erroring,
					] as const,
			),
		);
		const membersOf = (behaviour: FieldCase) => adaptation.groupMembers?.[behaviour.name] ?? checkboxMembers;
		const byLibrary = ([, behaviour, erroring]: (typeof invalidRuns)[number]) =>
			erroring ? adaptation.invalidByLibrary?.[behaviour.name] : undefined;
		test.each(invalidRuns.filter((run) => byLibrary(run) === undefined))('%s', (_name, behaviour, erroring) =>
			checkInvalid(mount, behaviour, erroring, membersOf(behaviour)),
		);
		test.skip.each(
			invalidRuns.flatMap((run) => {
				const reason = byLibrary(run);
				return reason === undefined
					? []
					: [[`${run[0]}, by its library's model: ${reason}`, run[1], run[2]] as const];
			}),
		)('%s', (_name, behaviour, erroring) => checkInvalid(mount, behaviour, erroring, membersOf(behaviour)));
		const labelRuns = elements.map((behaviour) => [`${behaviour.name} with its label`, behaviour] as const);
		test.each(labelRuns)('%s', (_name, behaviour) => checkLabel(mount, behaviour));
		const nameRuns = elements.map((behaviour) => [`${behaviour.name} is named by its label`, behaviour] as const);
		const elsewhere = (behaviour: FieldCase) => adaptation.namedElsewhere?.[behaviour.name];
		test.each(nameRuns.filter(([, behaviour]) => elsewhere(behaviour) === undefined))('%s', (_name, behaviour) =>
			checkName(mount, behaviour, adaptation),
		);
		test.skip.each(
			nameRuns.flatMap(([name, behaviour]) => {
				const reason = elsewhere(behaviour);
				return reason === undefined ? [] : [[`${name}, tested elsewhere: ${reason}`, behaviour] as const];
			}),
		)('%s', (_name, behaviour) => checkName(mount, behaviour, adaptation));
	});
}
