import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { createRadiantFormEngine } from '@/registries/builder-registry.js';
import { schemaFormRegistrations } from '@/registrations/index.js';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { FormRendererElement } from '@/components/internals/form-renderer.script.js';
import { FormDebugger } from '@/debugger.js';
import { queryDeep } from '@/stories/shared/dom-utils.js';
import {
	animalBreedConfig,
	breedsOf,
	createOptionsApi,
	fetchedBreeds,
	languagesOf,
	optionsBy,
	OPTIONS_ORIGIN,
	professionProfileConfig,
	professionsOf,
	SAVED_PROFILE,
	type OptionsOutcome,
} from '../../../../../test-utils/derived-options.js';
import {
	breedKeptSelectionPlay,
	breedOptionsFollowAnimalPlay,
	breedOvertakenPlay,
	breedPendingKeepsListPlay,
	breedServerFailedPlay,
	breedWrittenPlay,
	professionMultiplePlay,
	professionRefreshPlay,
	professionRestoredPlay,
} from './derived-options.play.js';

/** The source of the breeds of each breed form. */
const breedSource = { 'breeds-table': 'table', 'breeds-server': 'server', 'breeds-written': 'written' } as const;

interface DerivedOptionsStoryProps {
	/** Which form: the breeds looked up in a table, asked of a server or written in the form, or the profile with lists from a server. */
	form: 'breeds-table' | 'breeds-server' | 'breeds-written' | 'profile';
	/** Milliseconds the fake options server takes to answer. */
	latency: number;
	/** What the fake options server does with a request. */
	outcome: OptionsOutcome;
	/** Whether the profile starts from a profile saved earlier, whose lists are asked for when the form opens. */
	restored: boolean;
}

const countText = ({ count, aborted }: { count: number; aborted: number }) => `Requests: ${count}, aborted: ${aborted}`;

/**
 * One of the forms whose select options are bound to a derivation, with a fake options server whose latency and failure
 * the story's controls set, and the debugger.
 *
 * @remarks
 * Each render builds its own server, so a story that runs again in the same page starts with no request counted, and the
 * line under the form is rewritten each time the server receives or gives up a request.
 */
function renderDerivedOptions({ form, latency, outcome, restored }: DerivedOptionsStoryProps) {
	const api = createOptionsApi({ latency, outcome });
	const engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
		derivations: [breedsOf, fetchedBreeds, optionsBy, professionsOf, languagesOf],
		fetch: api.fetch,
		derivationOrigins: [OPTIONS_ORIGIN],
	});
	const config = form === 'profile' ? professionProfileConfig() : animalBreedConfig(breedSource[form]);
	const show = () => {
		const line = queryDeep(document, '[data-testid="options-requests"]');
		if (line) line.textContent = countText(api.requests);
	};
	api.events.addEventListener('request', show);
	api.events.addEventListener('aborted', show);
	return (
		<>
			<FormRenderer
				class="se-form-story--narrow"
				engine={engine}
				config={config}
				defaultValues={form === 'profile' && restored ? SAVED_PROFILE : undefined}
			>
				<FormDebugger defaultOpen />
			</FormRenderer>
			<output data-testid="options-requests">{countText(api.requests)}</output>
		</>
	);
}

const meta = {
	component: renderDerivedOptions,
	args: { form: 'breeds-table', latency: 600, outcome: 'ok', restored: false },
	argTypes: {
		form: { control: 'inline-radio', options: ['breeds-table', 'breeds-server', 'breeds-written', 'profile'] },
		latency: { control: { type: 'number', min: 0, step: 100 } },
		outcome: { control: 'select', options: ['ok', 'server-error', 'offline'] },
		restored: { control: 'boolean' },
	},
	parameters: {
		layout: 'padded',
		radiant: { element: FormRendererElement },
		docs: {
			description: {
				component:
					'Forms whose select options are the result of a derivation: an animal and the breeds it can be, looked up in a table, asked of a fake server or written in the form, and a profile whose profession list refreshes with the country and the catalogue edition and whose languages select takes several values. The debugger shows each result with its status, never its value, and the line under the form counts the requests the fake server received.',
			},
		},
	},
} satisfies Meta<typeof renderDerivedOptions>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The options of the breed select follow the animal, looked up in a table so they are ready in the same render: no breed until an animal is chosen, then the breeds of each animal. */
export const BreedOptionsFollowAnimal: Story = {
	play: breedOptionsFollowAnimalPlay,
};

/** A breed the new animal does not have stays what the form holds, shows as chosen by nothing and is refused when the form is saved, like a disabled option. */
export const BreedKeptSelectionRefused: Story = {
	play: breedKeptSelectionPlay,
};

/** The breeds are written in the form, and `options-by`, a derivation the app declares, picks the list of the animal. */
export const BreedOptionsWrittenInTheForm: Story = {
	args: { form: 'breeds-written' },
	play: breedWrittenPlay,
};

/** Asked of a server, the breeds are pending while the request is on its way and the select keeps the last list until the new one lands. */
export const BreedOptionsFromServer: Story = {
	args: { form: 'breeds-server', latency: 1000 },
	play: breedPendingKeepsListPlay,
};

/** Choosing another animal before the answer lands gives the first request up, and only the answer of the last animal shows. */
export const BreedOvertakenRequest: Story = {
	args: { form: 'breeds-server', latency: 1000 },
	play: breedOvertakenPlay,
};

/** A failed request is an error result with no text of the engine, the select offers nothing, and the next animal recovers. */
export const BreedServerFailed: Story = {
	args: { form: 'breeds-server', outcome: 'server-error', latency: 200 },
	play: breedServerFailedPlay,
};

/** Choosing another edition refreshes the profession list, and a profession the new list no longer holds is kept and refused until the visitor chooses again. */
export const ProfessionRefreshDropsSelection: Story = {
	args: { form: 'profile', latency: 300 },
	play: professionRefreshPlay,
};

/** A form that starts from a saved profile holds its profession while the list that must hold it is on its way, and shows it when the list lands. */
export const ProfessionRestoredWhilePending: Story = {
	args: { form: 'profile', restored: true, latency: 1000 },
	play: professionRestoredPlay,
};

/** The languages select takes several values from the list of the country. */
export const LanguagesMultipleSelect: Story = {
	args: { form: 'profile', latency: 300 },
	play: professionMultiplePlay,
};
