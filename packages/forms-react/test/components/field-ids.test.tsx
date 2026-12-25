import { expect, test } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import * as z from 'zod/mini';
import {
	BaseFieldSchema,
	BaseStaticSchema,
	createFormEngine,
	defineDerivation,
	defineInput,
	defineStatic,
} from '@schema-engine/forms';
import { ArrayElementContract, FieldSetContract } from '@schema-engine/forms/default-elements';
import { FormElement } from '@/components/internals/field-renderer';
import { FormElements } from '@/components/internals/form-elements';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFieldArray, useFormField, type FormFieldConfig } from '@/hooks/form-state';

/** The label of a field as a part of its own, which calls the hook for itself. */
function LabelPart({ config, text }: { config: FormFieldConfig; text?: string }) {
	const { labelProps } = useFormField(config);
	return <label {...labelProps}>{text}</label>;
}

/** A field whose parts take their ids from the hook, and from `config.id` as a widget written before the hook gave one does. */
const Text = defineInput({
	$type: 'text',
	schema: z.extend(BaseFieldSchema, { $type: z.literal('text') }),
	bindable: ['id'],
	value: () => z.string(),
	metadata: { name: 'Text', category: 'input' },
	render: (config) => {
		const { fieldProps } = useFormField(config);
		return (
			<div data-testid={config.name} data-id={config.id}>
				<LabelPart config={config} text={config.label} />
				<input {...fieldProps} />
				<span id={`${config.id}-hint`} />
			</div>
		);
	},
});

const Note = defineStatic({
	$type: 'note',
	schema: z.extend(BaseStaticSchema, { $type: z.literal('note') }),
	metadata: { name: 'Note', category: 'content' },
	render: (config) => <p data-testid="note" data-id={config.id} />,
});

const Group = defineInput({
	...FieldSetContract,
	render: (config) => (
		<div data-testid="group" data-id={config.id}>
			<FormElements elements={config.elements} namePrefix={config.name} />
		</div>
	),
});

const List = defineInput({
	...ArrayElementContract,
	render: (config) => {
		const { fields } = useFieldArray(config.name);
		return (
			<div data-testid="list" data-id={config.id}>
				{fields.map(({ id }, index) => (
					<FormElements
						key={id}
						elements={config.elements}
						namePrefix={`${config.name}.${index}`}
						instanceId={id}
					/>
				))}
			</div>
		);
	},
});

/** An id made of a value of the form, and none while that value is empty. */
const Slug = defineDerivation({
	$type: 'slug',
	metadata: { name: 'Slug' },
	schema: z.strictObject({}),
	input: z.strictObject({ word: z.string().check(z.minLength(1)) }),
	output: z.string(),
	derive: ({ inputs }) => `slug-${inputs.word}`,
});

const engine = createFormEngine({ elements: [Text, Note, Group, List], derivations: [Slug] });

const idOf = (testId: string) => screen.getByTestId(testId).getAttribute('data-id');

function show(elements: unknown[], defaultValues?: Record<string, unknown>) {
	const config = engine.validateForm({ id: 'ids', steps: [{ id: 'main', title: 'Main', elements }] });
	render(<FormRenderer engine={engine} config={config} defaultValues={defaultValues} />);
}

test('a field without an id is given one, which its config and every call of the hook share', () => {
	show([
		{ $type: 'text', name: 'city', label: 'City' },
		{ $type: 'text', name: 'street', label: 'Street', id: '' },
		{ $type: 'text', name: 'zip', label: 'Zip', id: 'zip-code' },
	]);

	for (const [name, label] of [
		['city', 'City'],
		['street', 'Street'],
		['zip', 'Zip'],
	]) {
		expect(idOf(name)).toBeTruthy();
		expect(screen.getByLabelText(label)).toHaveAttribute('id', idOf(name));
	}
	expect(idOf('zip')).toBe('zip-code');
	expect(new Set(['city', 'street', 'zip'].map(idOf)).size).toBe(3);
});

test('a list and the fields of its rows are given an id of their own', () => {
	show(
		[
			{
				$type: 'arrayElements',
				name: 'stops',
				elements: [
					{ $type: 'text', name: 'city', label: 'City' },
					{ $type: 'text', name: 'zip', label: 'Zip' },
				],
			},
		],
		{ stops: [{ city: 'Rome' }, { city: 'Oslo' }] },
	);

	const ids = ['list', 'stops.0.city', 'stops.0.zip', 'stops.1.city', 'stops.1.zip'].map(idOf);
	expect(ids.every(Boolean)).toBe(true);
	expect(new Set(ids).size).toBe(ids.length);
});

test('a static element and a group are given no id', () => {
	show([
		{ $type: 'note' },
		{ $type: 'fieldSet', name: 'address', elements: [{ $type: 'text', name: 'city', label: 'City' }] },
	]);

	expect(idOf('note')).toBeNull();
	expect(idOf('group')).toBeNull();
	expect(idOf('address.city')).toBeTruthy();
});

/**
 * @remarks A form refuses a bound `id` (`forms/bound-without-key`), and so does `validateElement` when it is told the
 * derivations. One validated on its own without them and rendered in a form that lists the derivation is not checked.
 */
test('a field validated on its own whose id is bound has the derived id, and a generated one until it answers', () => {
	const config = engine.validateForm({
		id: 'bound',
		derivations: [{ $type: 'slug', id: 'slug', inputs: { word: 'word' } }],
		steps: [{ id: 'main', title: 'Main', elements: [{ $type: 'text', name: 'word', label: 'Word' }] }],
	});
	const city = engine.validateElement({ $type: 'text', name: 'city', label: 'City', id: { $from: 'slug' } });
	render(
		<FormRenderer engine={engine} config={config}>
			<FormElement config={city} />
		</FormRenderer>,
	);

	expect(idOf('city')).toBeTruthy();
	expect(screen.getByLabelText('City')).toHaveAttribute('id', idOf('city'));

	fireEvent.input(screen.getByLabelText('Word'), { target: { value: 'rome' } });

	expect(idOf('city')).toBe('slug-rome');
	expect(screen.getByLabelText('City')).toHaveAttribute('id', 'slug-rome');
});
