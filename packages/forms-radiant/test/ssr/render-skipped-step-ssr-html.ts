import { renderToString } from '@ecopages/jsx/server';
import {
	withRadiantServerCustomElementRenderBridge,
	withServerRadiantElementSsrRuntime,
} from '@ecopages/radiant/server/radiant-element-ssr';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';
import { skippedStepConfig, skippedStepDefaults } from '../support/skipped-step-form';
import { BareControlsRecipe } from '@/recipes';

await import('@/components/form-instance.script');

/** The form of a step skipped at first render, as a server renders it. */
export function renderSkippedStepSsrHtml(): string {
	const engine = createFormEngine({ elements: schemaFormRegistrations, recipes: [BareControlsRecipe] });
	const config = engine.validateForm(skippedStepConfig);
	return withServerRadiantElementSsrRuntime(() =>
		withRadiantServerCustomElementRenderBridge(() =>
			renderToString(FormRenderer({ config, engine, defaultValues: skippedStepDefaults }), { mode: 'hydrate' }),
		),
	);
}
