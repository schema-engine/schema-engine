/** @jsxImportSource react */
import { useEffect, useState } from 'react';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@schema-engine/forms-react';
import { quote } from './config';
import { insuredSum, yearsLeft } from './derivations';
import { quotes, reportQuote, type Quote } from './quote';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

export const engine = createFormEngine({
	elements: schemaFormRegistrations,
	derivations: [yearsLeft, insuredSum],
	actions: [reportQuote],
});

/** The form, and a line that shows the insured sum the `report_quote` action reads. */
export function PensionQuote() {
	const [insured, setInsured] = useState<number | undefined>();
	useEffect(() => {
		const show = (event: Event) => setInsured((event as CustomEvent<Quote>).detail.insured);
		quotes.addEventListener('quote', show);
		return () => quotes.removeEventListener('quote', show);
	}, []);

	return (
		<>
			<FormRenderer engine={engine} config={quote} />
			<output>
				{insured === undefined ? 'Fill in your age and salary.' : `You could be insured for ${insured}.`}
			</output>
		</>
	);
}
