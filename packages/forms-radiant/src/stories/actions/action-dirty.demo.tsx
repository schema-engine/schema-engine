import { customElement, onEvent, RadiantElement, state } from '@ecopages/radiant';
import { RuiButton } from '@ecopages/radiant-ui/button';
import {
	type ActionExecutionResult,
	type BuilderActionConfig,
	type BuilderActionRegistration,
	type BuilderActionRuntimeContext,
	type FormConfig,
} from '@schema-engine/forms';
import * as z from 'zod/mini';
import { FormController } from '@/adapters/radiant/controller/index.js';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { schemaFormRegistrations } from '@/registrations/index.js';
import { createRadiantFormEngine } from '@/registries/builder-registry.js';

const DirtyPathsSchema = z.object({});

type DirtyPathsAction = BuilderActionConfig<'dirty_paths', typeof DirtyPathsSchema>;

const dirtyListeners = new Set<(paths: string[]) => void>();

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
		for (const listener of dirtyListeners) listener(paths);
		return { success: true };
	},
};

const dirtyEngine = createRadiantFormEngine({ elements: schemaFormRegistrations, actions: [dirtyPathsAction] });

const dirtyFormConfig = {
	id: 'action-dirty-form',
	title: 'Dirty paths',
	steps: [
		{
			id: 'demo',
			title: 'Demo',
			elements: [
				{ $type: 'input', id: 'name', name: 'name', label: 'Name', inputType: 'text' },
				{ $type: 'input', id: 'nickname', name: 'nickname', label: 'Nickname', inputType: 'text' },
			],
		},
	],
	actions: [{ $type: 'dirty_paths', id: 'dirty-paths', enabled: true, triggers: ['form_change', 'form_reset'] }],
} as unknown as FormConfig;

@customElement('se-dirty-paths')
export class DirtyPathsElement extends RadiantElement {
	@state paths: string[] = [];

	protected override onConnected(): void {
		const show = (paths: string[]) => {
			this.paths = paths;
		};
		dirtyListeners.add(show);
		this.registerCleanupCallback(() => dirtyListeners.delete(show));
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

@customElement('se-dirty-reset')
export class DirtyResetElement extends RadiantElement {
	@onEvent({ type: 'click', selector: '[data-action="reset"]' })
	reset(): void {
		const ruiForm = this.closest('.se-dirty-demo')?.querySelector('rui-form');
		if (ruiForm instanceof HTMLElement) new FormController(ruiForm).container?.reset();
	}

	override render() {
		return (
			<RuiButton type="button" variant="outline" size="sm" data-action="reset">
				Reset form
			</RuiButton>
		);
	}
}

export function DirtyPathsDemo() {
	return (
		<div class="se-dirty-demo">
			<h2>Dirty paths</h2>
			<p>A form_change action reads context.dirty: the fields whose value differs from the defaults.</p>
			<FormRenderer config={dirtyFormConfig} engine={dirtyEngine} defaultValues={{ name: 'Ada', nickname: '' }} />
			<se-dirty-reset />
			<se-dirty-paths />
		</div>
	);
}
