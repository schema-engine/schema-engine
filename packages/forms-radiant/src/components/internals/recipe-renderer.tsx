import type { JsxRenderable } from '@ecopages/jsx';
import { jsx } from '@ecopages/jsx/jsx-runtime';
import { gridElement } from '@schema-engine/layout';
import {
	type NormalizedFormConfig,
	type RecipeRegistration,
	type FormEngineRuntime as FormEngine,
	gridTrackItems,
	isOnePage,
	stepGrid,
	resolveParticipation,
	collectStartValues,
} from '@schema-engine/forms';
import type { RecipeSlot } from '@schema-engine/forms/recipes';
import type { RadiantRecipeAdapterPayload } from '../../recipes/types.js';
import { createFormMeta } from '../../lib/instance-view.js';
import { FormElements } from './form-elements.js';
import { GridContainer } from './grid-container.js';
import { renderInScope } from '../../contexts/form-engine-owner.js';
import { FormStep } from '../form-step.js';

function LayoutThemeStyle({ themeId, css }: { themeId: string; css: string }): JsxRenderable {
	return jsx('style', { 'data-se-theme-css': themeId, children: css });
}

/**
 * Authors every step's fields once, inside the recipe chrome.
 *
 * @remarks
 * View-owned shell: no per-step filtering and no slot projection. The
 * `se-form-step` hosts bind their own `hidden` attribute to the instance's
 * step state, so SSR emits the whole form and step switching is pure DOM.
 *
 * A step is hidden when its constraints skip it, and when it is not the current one unless the form is on one page
 * (`isOnePage`): a form with no view shows one step at a time, as its runtime walks them. The fields of a skipped step are authored with the participation of the step as if it were shown, so they are hidden, disabled and
 * required as they will be when the step opens; the step's host hides them, and the container's participation decides what takes part.
 */
export function RecipeRenderer({
	config,
	engine,
	recipe,
	children,
	initialValues,
	rowIds,
	themeStyle = true,
}: {
	config: NormalizedFormConfig;
	engine: FormEngine;
	recipe: RecipeRegistration | undefined;
	children?: JsxRenderable;
	initialValues?: Record<string, unknown>;
	/** The row ids the server's container gave each array, which the arrays render their rows with. */
	rowIds?: Readonly<Record<string, readonly string[]>>;
	/** Whether the form renders its layout theme's stylesheet. */
	themeStyle?: boolean;
}): JsxRenderable {
	const values = initialValues ?? collectStartValues(engine, config);
	const participation = resolveParticipation(config.steps, values);
	const layout = engine.getLayout();
	const viewConfig = (config.view as Record<string, unknown> | undefined) ?? {};
	const meta = createFormMeta(config);
	const onePage = isOnePage(recipe);

	const content = (
		<>
			{themeStyle && <LayoutThemeStyle themeId={layout.id} css={layout.css} />}
			{config.steps.map((step, index) => {
				const grid = gridElement(layout, 'grid', {
					grid: stepGrid(config, step),
					elements: gridTrackItems(step.elements),
				});
				return (
					<FormStep
						key={step.id}
						stepId={step.id}
						title={step.title || `Step ${index + 1}`}
						hidden={participation.skippedSteps.includes(step.id) || (!onePage && index !== 0)}
						class={step.className}
						style={step.style}
						appearance={step.appearance}
					>
						{step.elements.length ? (
							<GridContainer engine={engine}>
								<div
									class={`se-form-elements se-form-grid ${grid.className}`}
									{...grid.attributes}
									style={grid.style}
								>
									{renderInScope(
										{ place: { at: String(index), elements: step.elements, stateful: false } },
										() => (
											<FormElements
												elements={step.elements}
												engine={engine}
												initialValues={values}
												values={values}
												constraintContext={{
													values,
													initialValues: values,
													rowIds,
													participation: participation.skippedSteps.includes(step.id)
														? resolveParticipation(config.steps, values, {
																shownStep: step.id,
															})
														: participation,
												}}
											/>
										),
									)}
								</div>
							</GridContainer>
						) : null}
					</FormStep>
				);
			})}
			{children}
		</>
	);
	if (!recipe) return content;

	const adapter = recipe.render as RadiantRecipeAdapterPayload;
	if (!adapter?.slots) throw new Error(`Recipe '${recipe.$type}' is missing a Radiant adapter payload.`);
	const slotContext = (slot: Exclude<RecipeSlot, 'shell'>) => ({
		meta,
		kind: recipe.kind,
		slotConfig: viewConfig[slot] as Record<string, unknown> | undefined,
	});
	const slots = {
		header: adapter.slots.header?.(slotContext('header')),
		progress: adapter.slots.progress?.(slotContext('progress')),
		content,
		actions: adapter.slots.actions?.(slotContext('actions')),
	};
	const output = adapter.shell ? (
		adapter.shell({ slots, viewConfig, meta })
	) : (
		<>
			{slots.header}
			{slots.progress}
			{slots.content}
			{slots.actions}
		</>
	);
	return output;
}
