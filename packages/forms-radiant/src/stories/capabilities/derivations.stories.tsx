import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { createRadiantFormEngine } from '@/registries/builder-registry.js';
import { schemaFormRegistrations } from '@/registrations/index.js';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { FormRendererElement } from '@/components/internals/form-renderer.script.js';
import { FormDebugger } from '@/debugger.js';
import { queryDeep } from '@/stories/shared/dom-utils.js';
import { capitalChart, figure } from './derived-elements.js';
import {
	createProjectionApi,
	insuredSum,
	PROJECTION_ORIGIN,
	pensionProjection,
	pensionQuoteConfig,
	UNLISTED_ORIGIN,
	yearsLeft,
	type ProjectionOutcome,
} from '../../../../../test-utils/pension-quote.js';
import {
	boundFailedPlay,
	boundPropsPlay,
	derivedCachedPlay,
	derivedFailedPlay,
	derivedInvalidInputPlay,
	derivedOvertakenPlay,
	derivedRefusedOriginPlay,
	derivedResultsPlay,
	derivedSlowPlay,
} from './derivations.play.js';

interface PensionQuoteStoryProps {
	/** Milliseconds the fake projection server takes to answer. */
	latency: number;
	/** What the fake projection server answers with. */
	outcome: ProjectionOutcome;
	/** The wait of the projection for quiet while the visitor types, in milliseconds. */
	debounce: number;
	/** Whether the projection asks an origin the engine lists or one it does not. */
	origin: 'listed' | 'unlisted';
	/** Whether three elements below the fields show the results, bound to the derivations. */
	bound: boolean;
}

const countText = ({ count, aborted }: { count: number; aborted: number }) => `Requests: ${count}, aborted: ${aborted}`;

/**
 * The pension quote with a fake projection server whose latency and failure the story's controls set, and the debugger.
 *
 * @remarks
 * Each render builds its own server, so a story that runs again in the same page starts with no request counted, and the
 * line under the form is rewritten each time the server receives or gives up a request.
 */
function renderPensionQuote({ latency, outcome, debounce, origin, bound }: PensionQuoteStoryProps) {
	const api = createProjectionApi({ latency, outcome });
	const engine = createRadiantFormEngine({
		elements: [...schemaFormRegistrations, capitalChart, figure],
		derivations: [yearsLeft, insuredSum, pensionProjection],
		fetch: api.fetch,
		derivationOrigins: [PROJECTION_ORIGIN],
	});
	const config = pensionQuoteConfig({
		debounce,
		bound,
		origin: origin === 'listed' ? PROJECTION_ORIGIN : UNLISTED_ORIGIN,
	});
	const show = () => {
		const line = queryDeep(document, '[data-testid="projection-requests"]');
		if (line) line.textContent = countText(api.requests);
	};
	api.events.addEventListener('request', show);
	api.events.addEventListener('aborted', show);
	return (
		<>
			<FormRenderer class="se-form-story--narrow" engine={engine} config={config}>
				<FormDebugger defaultOpen />
			</FormRenderer>
			<output data-testid="projection-requests">{countText(api.requests)}</output>
		</>
	);
}

const meta = {
	component: renderPensionQuote,
	args: { latency: 400, outcome: 'ok', debounce: 100, origin: 'listed', bound: false },
	argTypes: {
		latency: { control: { type: 'number', min: 0, step: 100 } },
		outcome: { control: 'select', options: ['ok', 'server-error', 'not-found', 'offline'] },
		debounce: { control: { type: 'number', min: 0, step: 100 } },
		origin: { control: 'inline-radio', options: ['listed', 'unlisted'] },
		bound: { control: 'boolean' },
	},
	parameters: {
		layout: 'padded',
		radiant: { element: FormRendererElement },
		docs: {
			description: {
				component:
					'A pension quote with two derivations that answer at once and one that asks a fake server, whose latency and failure the controls set. The debugger shows each result with its status, never its value, and the line under the form counts the requests the fake server received.  With `bound` on, a chart and two figures below the fields are bound to the results, and show them as they change.',
			},
		},
	},
} satisfies Meta<typeof renderPensionQuote>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Typing an age and a salary takes the derivations from idle to ready: the second through the result of the first, and the projection through pending. */
export const PensionQuote: Story = {
	play: derivedResultsPlay,
};

/** Text that is not a whole number leaves the derivation idle with the path of the input the schema refused, and typing a good one recovers. */
export const InvalidInput: Story = {
	play: derivedInvalidInputPlay,
};

/** A slow server keeps the projection pending until its answer arrives. */
export const SlowAnswer: Story = {
	args: { latency: 1500 },
	play: derivedSlowPlay,
};

/** With no wait for quiet, each keystroke asks again: the earlier requests are aborted and only the newest answer counts. */
export const OvertakenAnswer: Story = {
	args: { debounce: 0, latency: 600 },
	play: derivedOvertakenPlay,
};

/** A response that is not 2xx is an error result: `derivationFailed`. */
export const FailedAnswer: Story = {
	args: { outcome: 'server-error' },
	play: derivedFailedPlay,
};

/** A projection that asks an origin the engine does not list is an error result, `originRefused`, and sends nothing. */
export const RefusedOrigin: Story = {
	args: { origin: 'unlisted' },
	play: derivedRefusedOriginPlay,
};

/** Going back to inputs the form already asked for is ready at once, from the session cache, with no new request. */
export const CachedAnswer: Story = {
	args: { debounce: 300 },
	play: derivedCachedPlay,
};

/** A chart and two figures bound to the results: each is idle until the fields are filled in, pending while the server answers, then ready, and the debugger lists the same results. */
export const BoundProps: Story = {
	args: { bound: true },
	play: boundPropsPlay,
};

/** A failing server makes the bound chart and figure `error`, and the debugger says why, never with a value. */
export const BoundPropsFailed: Story = {
	args: { bound: true, outcome: 'server-error' },
	play: boundFailedPlay,
};
