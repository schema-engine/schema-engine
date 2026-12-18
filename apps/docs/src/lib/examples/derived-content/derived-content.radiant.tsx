import { createRadiantFormEngine, FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { quote } from './config';
import { insuredSum, pensionProjection, yearsLeft } from './derivations';
import { PROJECTION_ORIGIN, projectionServer } from './projection-server.helper';
import { quotes, reportQuote, type Quote } from './quote';

export const engine = createRadiantFormEngine({
	elements: schemaFormRegistrations,
	derivations: [yearsLeft, insuredSum, pensionProjection],
	actions: [reportQuote],
	fetch: projectionServer.fetch,
	derivationOrigins: [PROJECTION_ORIGIN],
});

/** The form, and a line that {@link showQuotes} fills. */
export function PensionQuote() {
	return (
		<>
			<FormRenderer engine={engine} config={quote} />
			<output data-quote>Fill in your age and salary.</output>
		</>
	);
}

/** Shows the insured sum the `report_quote` action reads in the line under `root`, until the returned function runs. */
export function showQuotes(root: ParentNode): () => void {
	const show = (event: Event) => {
		const { insured } = (event as CustomEvent<Quote>).detail;
		const line = root.querySelector('[data-quote]');
		if (line)
			line.textContent =
				insured === undefined ? 'Fill in your age and salary.' : `You could be insured for ${insured}.`;
	};
	quotes.addEventListener('quote', show);
	return () => quotes.removeEventListener('quote', show);
}
