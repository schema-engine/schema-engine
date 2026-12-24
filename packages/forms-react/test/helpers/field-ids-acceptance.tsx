/**
 * Shared browser acceptance for the ids of a field: every port of the registry mounts each input without an `id`, twice
 * in one form, and the browser's accessibility tree must name and describe each control by its own field's texts.
 *
 * @remarks
 * The elements are those of the focus table, one per input `$type`, and the array, so a new input is covered here too.
 * Two fields of a type are what tells a missing id from a shared one: ids built from an absent `id` are the same in
 * both, and the second control is then read with the texts of the first.
 */
import { StrictMode } from 'react';
import { act, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { fieldFocusBehaviour } from '../../../forms/test/default-elements/field-focus-behaviour';
import { accessibleNodes } from '../../../../test-utils/accessibility-tree';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { CardRecipe } from '@/components/schema-engine/forms/recipes/registrations/card';

type Element = Record<string, unknown> & { name: string };

const engine = createFormEngine({ elements: schemaFormRegistrations, recipes: [CardRecipe] });

/** The role of the control a field's label names, for the elements whose focus target is found by its text. */
const roleOfTextTarget: Readonly<Record<string, string>> = {
	checkbox: 'checkbox',
	switch: 'switch',
	'checkbox-group': 'group',
	radio: 'radiogroup',
	'drop-zone': 'button',
};

interface InputCase {
	readonly name: string;
	readonly element: Element;
	readonly role: string;
	/** Whether a press of the label moves focus to the control or opens it: the label of a group or of a slider names it and focuses nothing. */
	readonly labelFocuses: boolean;
}

const inputs: readonly InputCase[] = [
	...fieldFocusBehaviour.map(({ name, element, target, labelRefocuses }) => ({
		name,
		element,
		role: 'role' in target ? target.role : (roleOfTextTarget[name] ?? 'textbox'),
		labelFocuses: labelRefocuses !== false && name !== 'slider',
	})),
	{
		name: 'array',
		element: { $type: 'arrayElements', name: 'items', elements: [{ $type: 'input', name: 'item', label: 'Item' }] },
		role: 'group',
		labelFocuses: false,
	},
];

/** The field `name` of an input's type, with no id and texts of its own. */
const fieldOf = ({ element }: InputCase, name: string): Element => ({
	...element,
	id: undefined,
	name,
	label: `Label of ${name}`,
	description: `Help for ${name}`,
	rules: [{ $type: 'required', message: `Error of ${name}` }],
});

/** A text input with no id. */
const text = (name: string) => ({ $type: 'input', name, label: `Label of ${name}`, description: 'Help' });

const form = (id: string, ...steps: ReadonlyArray<readonly Element[]>) =>
	engine.validateForm({
		id,
		view: { $type: 'card' },
		steps: steps.map((elements, index) => ({
			id: `${id}-step-${index}`,
			title: `Step ${index}`,
			elements: JSON.parse(JSON.stringify(elements)) as Element[],
		})),
	});

type Config = ReturnType<typeof form>;

function mount(first: Config) {
	const probed: Partial<FormStateContextValue> = {};
	function Probe() {
		Object.assign(probed, useFormStateContext());
		return null;
	}
	const page = (config: Config) => (
		<FormRenderer config={config} engine={engine}>
			<Probe />
		</FormRenderer>
	);
	const view = render(page(first));
	return {
		show: (config: Config) => view.rerender(page(config)),
		validate: async () => act(async () => void (await probed.container?.validate())),
	};
}

const idsOf = (root: ParentNode) => [...root.querySelectorAll('[id]')].map(({ id }) => id);

/** The ids more than one element of the page carries, and those built from an absent id. */
function badIds(): string[] {
	const ids = idsOf(document);
	return ids.filter((id, index) => ids.indexOf(id) !== index || id.startsWith('undefined') || id === '');
}

/**
 * The elements of `root` that name a description on the page, each with its id and those of its descriptions.
 *
 * @remarks React Aria's server render also names slots of its own that turn out empty, and drops them once it mounts.
 */
function describedElements(root: ParentNode) {
	const ids = idsOf(root);
	return [...root.querySelectorAll('[aria-describedby]')]
		.map((element) => ({
			element,
			id: element.id,
			descriptions: element
				.getAttribute('aria-describedby')!
				.split(' ')
				.filter((id) => ids.includes(id)),
		}))
		.filter(({ descriptions }) => descriptions.length > 0);
}

const labelOf = (name: string) =>
	[...document.querySelectorAll('label')].find((label) => label.textContent?.includes(`Label of ${name}`));

/** What the browser exposes of the controls labelled by the fields `names`, by field. */
const controls = async (role: string, names: readonly string[]) => {
	const nodes = await accessibleNodes(role);
	return names.map((name) => nodes.filter((node) => node.name.includes(`Label of ${name}`)));
};

export interface FieldIdsAdaptation {
	/** The role of the named control, for an input whose library gives it another than the focus table's. */
	readonly roles?: Readonly<Record<string, string>>;
}

/** Registers the tests for the port whose files the project resolves; `port` names it. */
export function describeFieldIds(port: string, { roles = {} }: FieldIdsAdaptation = {}): void {
	const cases = inputs.map((input) => [input.name, { ...input, role: roles[input.name] ?? input.role }] as const);

	describe(`${port}: fields without an id`, () => {
		test.each(cases)('each %s is named and described by its own texts', async (_name, input) => {
			const { validate } = mount(form('trip', [fieldOf(input, 'one'), fieldOf(input, 'two')]));

			await expect
				.poll(async () => (await controls(input.role, ['one', 'two'])).map((found) => found.length))
				.toEqual([1, 1]);
			const [[one], [two]] = await controls(input.role, ['one', 'two']);
			expect(one.description).toContain('Help for one');
			expect(two.description).toContain('Help for two');

			await validate();
			await expect
				.poll(async () => (await controls(input.role, ['two']))[0][0]?.description)
				.toContain('Error of two');
			const [[first], [second]] = await controls(input.role, ['one', 'two']);
			expect(first.description).toContain('Error of one');
			expect(first.description).not.toContain('two');
			expect(second.description).not.toContain('one');
			expect(badIds()).toEqual([]);
		});

		const focusing = cases.filter(([, input]) => input.labelFocuses);
		test.each(focusing)('a press of the label of a %s focuses its control or opens it', async (_name, input) => {
			mount(form('trip', [fieldOf(input, 'one'), fieldOf(input, 'two')]));

			await userEvent.click(labelOf('two')!);

			const field = labelOf('two')!.closest('[data-slot="field-group-root"]')!;
			const page = field.closest('form')!;
			const reached = () => {
				const { activeElement } = document;
				return (
					field.contains(activeElement) || (activeElement !== document.body && !page.contains(activeElement))
				);
			};
			await expect.poll(reached).toBe(true);
		});

		test('two forms, list rows, groups and steps give no id twice', async () => {
			const everyInput = (prefix: string) =>
				cases.map(([, input], index) => ({ ...fieldOf(input, `${prefix}${index}`), rules: undefined }));
			const page = (id: string) =>
				form(
					id,
					everyInput('top'),
					[{ $type: 'fieldSet', name: 'group', legend: 'Group', elements: [text('inner'), text('other')] }],
					[
						{
							$type: 'arrayElements',
							name: 'list',
							label: 'List',
							elements: [text('cell'), { ...text('named'), id: 'named' }],
						},
					],
				);
			render(
				<>
					<FormRenderer
						engine={engine}
						config={page('left')}
						defaultValues={{ list: [{ cell: 'a' }, { cell: 'b' }] }}
					/>
					<FormRenderer engine={engine} config={page('right')} />
				</>,
			);

			expect(document.querySelectorAll('input[name="list.1.cell"]')).toHaveLength(1);
			expect(document.querySelectorAll('input[name="group.inner"]')).toHaveLength(2);
			expect(badIds()).toEqual([]);
		});
	});

	/** The first config shown again leaves the id as it is: React Aria follows fewer changes of an id once it has rendered twice with the same one. */
	describe(`${port}: an id that arrives with a later config, changes and is removed again`, () => {
		test.each(cases)('leaves the %s on the page, with its focus, and its texts', async (_name, input) => {
			const { show } = mount(form('trip', [fieldOf(input, 'one')]));
			const field = labelOf('one')!.closest('[data-slot="field-group-root"]')!;
			const focusable = () =>
				[...field.querySelectorAll<HTMLElement>('input, textarea, button, [tabindex="0"]')].find((element) => {
					element.focus();
					return document.activeElement === element;
				});
			await expect.poll(focusable).toBeDefined();
			const control = focusable()!;
			const before = document.activeElement;

			for (const id of [undefined, 'first', 'second', undefined]) {
				show(form('trip', [{ ...fieldOf(input, 'one'), id }, fieldOf(input, 'two')]));

				expect(control.isConnected).toBe(true);
				expect(document.activeElement).toBe(before);
				await expect
					.poll(async () => (await controls(input.role, ['one', 'two'])).map((found) => found.length))
					.toEqual([1, 1]);
				const [[one]] = await controls(input.role, ['one']);
				expect(one.description).toContain('Help for one');
				if (id) expect(document.getElementById(`${id}-description`)).toHaveTextContent('Help for one');
				const stale = ['first', 'second'].filter((other) => other !== id);
				expect(idsOf(document).filter((given) => stale.some((other) => given.startsWith(other)))).toEqual([]);
				expect(badIds()).toEqual([]);
				const pointed = labelOf('one')!.getAttribute('for');
				if (pointed !== null) expect(field.contains(document.getElementById(pointed))).toBe(true);
			}
		});
	});

	describe(`${port}: fields without an id that a server rendered`, () => {
		test.each(cases)('the %s hydrates with the ids of the server', async (_name, input) => {
			const page = (
				<StrictMode>
					<FormRenderer
						engine={engine}
						config={form('trip', [fieldOf(input, 'one'), fieldOf(input, 'two')])}
					/>
				</StrictMode>
			);
			const host = document.createElement('div');
			host.innerHTML = renderToString(page);
			document.body.append(host);
			const [first, second] = [...host.querySelectorAll('[data-slot="field-group-root"]')].map(idsOf);
			expect(first.length).toBeGreaterThan(0);
			expect(first.filter((id) => second.includes(id) || id.startsWith('undefined'))).toEqual([]);
			const served = describedElements(host);
			expect(served.length).toBeGreaterThan(0);
			const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
			try {
				await act(async () => void render(page, { container: host, hydrate: true }));

				expect(logged.mock.calls).toEqual([]);
				expect(describedElements(host)).toEqual(served);
			} finally {
				logged.mockRestore();
				host.remove();
			}
		});
	});
}
