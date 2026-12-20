import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { FormEngineProvider } from '@/components/form-engine-provider.js';
import { FormDebugger } from '@/debugger.js';
import { capitalChart, figure } from './derived-elements.js';
import { InputElementRegistration } from '@/components/schema-engine/forms/registrations.js';
import { schemaFormRecipeRegistrations } from '@/components/schema-engine/forms/recipes/registrations.js';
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

/** The pension quote with a fake projection server whose latency and failure the story's controls set, and the debugger. */
function PensionQuoteStory({ latency, outcome, debounce, origin, bound }: PensionQuoteStoryProps) {
	const api = useMemo(() => createProjectionApi(), []);
	useEffect(() => {
		Object.assign(api.controls, { latency, outcome });
	}, [api, latency, outcome]);
	const engine = useMemo(
		() =>
			createFormEngine({
				elements: [InputElementRegistration, capitalChart, figure],
				recipes: schemaFormRecipeRegistrations,
				derivations: [yearsLeft, insuredSum, pensionProjection],
				fetch: api.fetch,
				derivationOrigins: [PROJECTION_ORIGIN],
			}),
		[api],
	);
	const config = useMemo(
		() =>
			pensionQuoteConfig({ debounce, bound, origin: origin === 'listed' ? PROJECTION_ORIGIN : UNLISTED_ORIGIN }),
		[debounce, bound, origin],
	);
	const count = useSyncExternalStore(
		(listener) => {
			api.events.addEventListener('request', listener);
			api.events.addEventListener('aborted', listener);
			return () => {
				api.events.removeEventListener('request', listener);
				api.events.removeEventListener('aborted', listener);
			};
		},
		() => `${api.requests.count}/${api.requests.aborted}`,
	);
	const [requests, aborted] = count.split('/');
	return (
		<FormEngineProvider engine={engine}>
			<FormRenderer engine={engine} config={config}>
				<FormDebugger defaultOpen />
			</FormRenderer>
			<output data-testid="projection-requests">{`Requests: ${requests}, aborted: ${aborted}`}</output>
		</FormEngineProvider>
	);
}

const meta = {
	component: PensionQuoteStory,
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
		docs: {
			description: {
				component:
					'A pension quote with two derivations that answer at once and one that asks a fake server, whose latency and failure the controls set. The debugger shows each result with its status, never its value, and the line under the form counts the requests the fake server received.  With `bound` on, a chart and two figures below the fields are bound to the results, and show them as they change.',
			},
		},
	},
} satisfies Meta<typeof PensionQuoteStory>;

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
