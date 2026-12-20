import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import * as z from 'zod/mini';
import { BaseStaticSchema, defineStatic } from '@schema-engine/forms';
import {
	boundServerCases,
	boundServerForm,
	boundServerShout,
	boundServerSlow,
} from '../../../../test-utils/bound-props-server';
import { FormEngineProvider } from '@/components/form-engine-provider';
import { FormRenderer } from '@/components/internals/form-renderer';
import { testEngine } from '../utils/form-harness';

const readout = defineStatic({
	$type: 'readout',
	metadata: { name: 'Readout', category: 'content' },
	schema: z.extend(BaseStaticSchema, { $type: z.literal('readout'), text: z.optional(z.string()) }),
	bindable: ['text'],
	render: ({ text, derived, id }) => {
		const result = derived.text;
		return (
			<output
				data-case={id}
				data-status={result?.status ?? 'literal'}
				data-reason={result?.status === 'idle' ? result.reason : undefined}
			>
				{text ?? ''}
			</output>
		);
	},
});

const engine = testEngine.extend({ elements: [readout], derivations: [boundServerShout, boundServerSlow] });

const html = renderToStaticMarkup(
	<FormEngineProvider engine={engine}>
		<FormRenderer engine={engine} config={engine.validateForm(boundServerForm('bound-server'))} />
	</FormEngineProvider>,
);

const outputOf = (id: string): string =>
	new RegExp(`<output[^>]*data-case="${id}"[^>]*>([^<]*)</output>`).exec(html)?.[0] ?? '';

test.each(boundServerCases)('the server prints the bound element $id as the other renderer does', (expected) => {
	const output = outputOf(expected.id);
	expect(output).toContain(`data-status="${expected.status}"`);
	expect(output).toContain(expected.reason === undefined ? 'data-status' : `data-reason="${expected.reason}"`);
	expect(output.endsWith(`>${expected.text}</output>`)).toBe(true);
});
