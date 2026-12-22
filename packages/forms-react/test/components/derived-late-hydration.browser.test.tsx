import { Suspense, use } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import * as z from 'zod/mini';
import { BaseStaticSchema, createFormEngine, defineDerivation, defineStatic } from '@schema-engine/forms';
import { useDerived } from '@/hooks/form-state';
import { FormElement } from '@/components/internals/field-renderer';
import { FormEngineProvider } from '@/components/form-engine-provider';
import { FormRenderer } from '@/components/internals/form-renderer';
import { NumberElementRegistration } from '@/components/schema-engine/forms/inputs/form-number.registration';

const yearsLeft = defineDerivation({
	$type: 'years-left',
	metadata: { name: 'Years left' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	async: true,
	derive: async ({ inputs }) => 65 - inputs.age,
});

const readout = defineStatic({
	$type: 'readout',
	metadata: { name: 'Readout', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('readout'), years: z.optional(z.number()) }),
	bindable: ['years'],
	render: ({ years, derived }) => <output>{`${derived.years?.status} ${years ?? '-'}`}</output>,
});

const engine = createFormEngine({ elements: [NumberElementRegistration, readout], derivations: [yearsLeft] });

function Result() {
	const result = useDerived('years');
	return <output>{`${result?.status} ${result && 'value' in result ? result.value : '-'}`}</output>;
}

let formNumber = 0;

/**
 * Server renders a form with `read` inside a Suspense boundary, hydrates it with the boundary still waiting for its code,
 * and lets the boundary hydrate once the form is mounted and the derivation answered.
 */
async function hydrateLate(read: (element: object) => React.ReactNode) {
	formNumber += 1;
	const config = engine.validateForm({
		id: `late-${formNumber}`,
		derivations: [{ $type: 'years-left', id: 'years', inputs: { age: 'age' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'number', id: 'age', name: 'age', label: 'Age' },
					{ $type: 'readout', id: 'readout', years: { $from: 'years' } },
				],
			},
		],
	});
	let open!: () => void;
	const gate = new Promise<void>((resolve) => {
		open = resolve;
	});
	let onClient = false;
	function Late() {
		if (onClient) use(gate);
		return <div data-testid="late">{read(config.steps[0]!.elements[1]!)}</div>;
	}
	const form = (
		<FormEngineProvider engine={engine}>
			<FormRenderer config={config} engine={engine} defaultValues={{ age: 40 }}>
				<Suspense fallback={<i>wait</i>}>
					<Late />
				</Suspense>
			</FormRenderer>
		</FormEngineProvider>
	);
	const host = document.createElement('div');
	host.innerHTML = renderToString(form);
	document.body.append(host);
	const late = () => host.querySelector('[data-testid="late"] output')?.textContent;
	const server = late();
	onClient = true;
	const recoverable: unknown[] = [];
	const root = hydrateRoot(host, form, { onRecoverableError: (error) => recoverable.push(error) });
	await expect.poll(() => host.querySelector('output')?.textContent).toBe('ready 25');
	open();
	await expect.poll(late).toBe('ready 25');
	root.unmount();
	host.remove();
	return { server, recoverable };
}

test('useDerived in a boundary that hydrates after the form mounted matches the server markup', async () => {
	const { server, recoverable } = await hydrateLate(() => <Result />);

	expect(server).toBe('idle -');
	expect(recoverable).toEqual([]);
});

test('a bound element in a boundary that hydrates after the form mounted matches the server markup', async () => {
	const { server, recoverable } = await hydrateLate((element) => <FormElement config={element as never} />);

	expect(server).toBe('idle -');
	expect(recoverable).toEqual([]);
});
