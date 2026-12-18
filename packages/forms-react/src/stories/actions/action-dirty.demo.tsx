import { useEffect, useId, useMemo, useState } from 'react';
import {
	type ActionExecutionResult,
	type BuilderActionConfig,
	type BuilderActionRegistration,
	type BuilderActionRuntimeContext,
} from '@schema-engine/forms';
import * as z from 'zod/mini';
import { FormEngineProvider } from '@/components/form-engine-provider.js';
import { FormRenderer } from '@/components/internals/form-renderer.js';
import { Button } from '@/components/ui/button.js';
import { getEngine } from '@/stories/shared/form-builder.ui.js';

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

const dirtyEngine = getEngine().extend({ actions: [dirtyPathsAction] });

const dirtyFormConfig = (formId: string) =>
	dirtyEngine.defineForm({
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
	});

export const DirtyPathsDemo = ({ name = 'dirty-demo' }: { name?: string }) => {
	const formId = `action-dirty-${useId()}`;
	const [paths, setPaths] = useState<string[]>([]);
	const config = useMemo(() => dirtyFormConfig(formId), [formId]);

	useEffect(() => {
		dirtyListeners.set(formId, setPaths);
		return () => {
			if (dirtyListeners.get(formId) === setPaths) dirtyListeners.delete(formId);
		};
	}, [formId]);

	return (
		<FormEngineProvider engine={dirtyEngine}>
			<div className="space-y-4" data-testid={name}>
				<h2 className="text-2xl font-bold">Dirty paths</h2>
				<p className="text-muted-foreground">
					A form_change action reads context.dirty: the fields whose value differs from the defaults.
				</p>
				<FormRenderer config={config} engine={dirtyEngine} defaultValues={{ name: 'Ada', nickname: '' }}>
					<Button type="reset" variant="outline" size="sm">
						Reset form
					</Button>
				</FormRenderer>
				<p>
					Dirty paths: <output data-testid="dirty-paths">{paths.length ? paths.join(', ') : 'none'}</output>
				</p>
			</div>
		</FormEngineProvider>
	);
};

/** Two instances on one page, to show that each readout follows its own form. */
export const DirtyPathsPairDemo = () => (
	<>
		<DirtyPathsDemo name="first-dirty-form" />
		<DirtyPathsDemo name="second-dirty-form" />
	</>
);

/** Two instances with the same `name`, the first of which can be removed: each readout still follows its own form. */
export const DirtyPathsSameNameDemo = () => {
	const [firstShown, setFirstShown] = useState(true);
	return (
		<>
			<Button type="button" variant="outline" size="sm" onClick={() => setFirstShown(false)}>
				Remove first form
			</Button>
			{firstShown ? <DirtyPathsDemo key="first" /> : null}
			<DirtyPathsDemo key="second" />
		</>
	);
};
