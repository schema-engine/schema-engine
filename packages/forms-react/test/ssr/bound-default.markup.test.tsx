import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';
import { FormEngineProvider } from '@/components/form-engine-provider';
import { FormRenderer } from '@/components/internals/form-renderer';
import { NumberElementRegistration } from '@/components/schema-engine/forms/inputs/form-number.registration';
import { testEngine } from '../utils/form-harness';

const yearsLeft = defineDerivation({
	$type: 'years-left-on-the-server',
	metadata: { name: 'Years left' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	derive: ({ inputs }) => 65 - inputs.age,
});

const engine = testEngine.extend({ elements: [NumberElementRegistration], derivations: [yearsLeft] });

test('the server prints the derived default of a field as its value', () => {
	const config = engine.validateForm({
		id: 'bound-default-server',
		derivations: [{ $type: 'years-left-on-the-server', id: 'years', inputs: { age: 'age' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'number', name: 'age', label: 'Age' },
					{ $type: 'number', name: 'years', label: 'Years', defaultValue: { $from: 'years' } },
				],
			},
		],
	});
	const html = renderToStaticMarkup(
		<FormEngineProvider engine={engine}>
			<FormRenderer engine={engine} config={config} defaultValues={{ age: 40 }} />
		</FormEngineProvider>,
	);
	expect(html).toMatch(/<input[^>]*name="years"[^>]*value="25"|<input[^>]*value="25"[^>]*name="years"/);
});
