import { customElement, RadiantElement, state } from '@ecopages/radiant';
import { RuiHeading, RuiHeadingDescription, RuiHeadingTitle } from '@ecopages/radiant-ui/heading';
import {
	type ActionExecutionResult,
	type BuilderActionConfig,
	type BuilderActionRegistration,
	type BuilderActionRuntimeContext,
	type FormConfig,
} from '@schema-engine/forms';
import * as z from 'zod/mini';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { schemaFormRegistrations } from '@/registrations/index.js';
import { createRadiantFormEngine } from '@/registries/builder-registry.js';
import { ActionDemoControls } from './action-triggers.demo.js';

const DirtyPathsSchema = z.object({});

type DirtyPathsAction = BuilderActionConfig<'dirty_paths', typeof DirtyPathsSchema>;

/** The readout of each demo instance, by the id of its form: the action reports to the form it ran for, and no instance hears another. */
const dirtyListeners = new Map<string, (paths: string[]) => void>();

const dirtyPathsAction: BuilderActionRegistration<'dirty_paths', typeof DirtyPathsSchema> = {
	$type: 'dirty_paths',
	schema: DirtyPathsSchema,
	metadata: {
		name: 'Dirty paths',
		description: 'Shows the fields whose value differs from the defaults',
		defaultTriggers: ['form_change', 'form_reset'],
	},
	execute: async (context: BuilderActionRuntimeContext<DirtyPathsAction>): Promise<ActionExecutionResult> => {
		const paths = Object.keys(context.dirty ?? {});
		dirtyListeners.get(context.formId)?.(paths);
		return { success: true };
	},
};

const dirtyEngine = createRadiantFormEngine({ elements: schemaFormRegistrations, actions: [dirtyPathsAction] });

const dirtyFormConfig = (formId: string) =>
	({
		id: formId,
		title: 'Dirty paths',
		steps: [
			{
				id: 'demo',
				title: 'Demo',
				elements: [
					{ $type: 'input', id: `${formId}-name`, name: 'name', label: 'Name', inputType: 'text' },
					{
						$type: 'input',
						id: `${formId}-nickname`,
						name: 'nickname',
						label: 'Nickname',
						inputType: 'text',
					},
				],
			},
		],
		actions: [{ $type: 'dirty_paths', id: 'dirty-paths', enabled: true, triggers: ['form_change', 'form_reset'] }],
	}) as unknown as FormConfig;

@customElement('se-dirty-paths')
export class DirtyPathsElement extends RadiantElement {
	@state paths: string[] = [];

	protected override onConnected(): void {
		const show = (paths: string[]) => {
			this.paths = paths;
		};
		const formId = this.dataset.formId ?? '';
		dirtyListeners.set(formId, show);
		this.registerCleanupCallback(() => dirtyListeners.delete(formId));
	}

	override render() {
		return (
			<p>
				Dirty paths:{' '}
				<output data-testid="dirty-paths">{this.paths.length ? this.paths.join(', ') : 'none'}</output>
			</p>
		);
	}
}

export function DirtyPathsDemo({ name = 'dirty-demo' }: { name?: string } = {}) {
	const formId = `action-dirty-${name}`;
	return (
		<div class="se-action-demo" data-testid={name}>
			<header class="se-action-demo__header">
				<RuiHeading size="sm" class="se-action-demo__page-heading">
					<RuiHeadingTitle as="h2">Dirty paths</RuiHeadingTitle>
					<RuiHeadingDescription>
						A form_change action reads context.dirty: the fields whose value differs from the defaults.
					</RuiHeadingDescription>
				</RuiHeading>
				<div class="se-action-demo__controls">
					<ActionDemoControls />
				</div>
			</header>
			<section class="se-action-demo__card">
				<div class="se-action-demo__form">
					<FormRenderer
						config={dirtyFormConfig(formId)}
						engine={dirtyEngine}
						defaultValues={{ name: 'Ada', nickname: '' }}
					/>
				</div>
				<se-dirty-paths data-form-id={formId} />
			</section>
		</div>
	);
}

/** Two instances on one page, to show that each readout follows its own form. */
export function DirtyPathsPairDemo() {
	return (
		<>
			<DirtyPathsDemo name="first-dirty-form" />
			<DirtyPathsDemo name="second-dirty-form" />
		</>
	);
}
