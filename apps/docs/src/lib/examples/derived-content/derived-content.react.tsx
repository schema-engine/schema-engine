/** @jsxImportSource react */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@schema-engine/forms-react';
import { useFormRuntime } from '@schema-engine/forms-react/hooks';
import { quote } from './config';
import { insuredSum, pensionProjection, yearsLeft } from './derivations';
import { capitalChart, figure } from './bound-elements.react';
import { PROJECTION_ORIGIN, projectionServer } from './projection-server.helper';
import { quotes, reportQuote, type Quote } from './quote';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';

export const engine = createFormEngine({
	elements: [...schemaFormRegistrations, capitalChart, figure],
	derivations: [yearsLeft, insuredSum, pensionProjection],
	actions: [reportQuote],
	fetch: projectionServer.fetch,
	derivationOrigins: [PROJECTION_ORIGIN],
});

/** The fields the visitor has changed, and a button that brings the suggestions back. */
function Suggestions() {
	const { container } = useFormRuntime();
	const subscribe = useCallback((listener: () => void) => container.subscribe(listener), [container]);
	const changed = () => Object.keys(container.getSnapshot().dirty).join(', ');
	const names = useSyncExternalStore(subscribe, changed, changed);
	return (
		<>
			<p data-testid="changed">You changed: {names || 'nothing'}</p>
			<button type="button" onClick={() => container.reset()}>
				Start over
			</button>
		</>
	);
}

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
			<FormRenderer engine={engine} config={quote}>
				<Suggestions />
			</FormRenderer>
			<output>
				{insured === undefined ? 'Fill in your age and salary.' : `You could be insured for ${insured}.`}
			</output>
		</>
	);
}
