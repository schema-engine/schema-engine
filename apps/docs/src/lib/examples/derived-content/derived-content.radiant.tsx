import { customElement, RadiantElement } from '@ecopages/radiant';
import { createRadiantFormEngine, FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { quote } from './config';
import { insuredSum, pensionProjection, yearsLeft } from './derivations';
import { capitalChart, figure } from './bound-elements.radiant';
import { PROJECTION_ORIGIN, projectionServer } from './projection-server.helper';
import { quotes, reportQuote, type Quote } from './quote';

export const engine = createRadiantFormEngine({
	elements: [...schemaFormRegistrations, capitalChart, figure],
	derivations: [yearsLeft, insuredSum, pensionProjection],
	actions: [reportQuote],
	fetch: projectionServer.fetch,
	derivationOrigins: [PROJECTION_ORIGIN],
});

/**
 * The line under the form: it shows the insured sum the `report_quote` action reads, from the moment it is on the page
 * until it leaves.
 */
@customElement('quote-line')
export class QuoteLine extends RadiantElement {
	private stop?: () => void;

	protected override onConnected(): void {
		const show = (event: Event) => {
			const { insured } = (event as CustomEvent<Quote>).detail;
			this.textContent =
				insured === undefined ? 'Fill in your age and salary.' : `You could be insured for ${insured}.`;
		};
		quotes.addEventListener('quote', show);
		this.stop = () => quotes.removeEventListener('quote', show);
	}

	override disconnectedCallback(): void {
		this.stop?.();
		super.disconnectedCallback();
	}
}

/** The form, and the line that shows what the action read. */
export function PensionQuote() {
	return (
		<>
			<FormRenderer engine={engine} config={quote} />
			<output>
				<quote-line>Fill in your age and salary.</quote-line>
			</output>
		</>
	);
}
