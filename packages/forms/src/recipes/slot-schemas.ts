import * as z from 'zod/mini';
import { AppearanceConfigSchema } from '@schema-engine/layout';
import type { RecipeKind } from './protocol.js';

/**
 * Appearance pick for a slot that declares axes in its spec's `appearanceAxes`.
 *
 * @remarks The slot's width, padding and shadow are `size` and `surface` values, not slot config. The hero, split
 * screen and sidebar shells declare `size` alone: it sets their padding and gaps through `--se-space`.
 */
const SlotAppearance = z.optional(AppearanceConfigSchema);

export const CardShellConfigSchema = z.strictObject({
	appearance: SlotAppearance,
});

export const HeroShellConfigSchema = z.strictObject({
	appearance: SlotAppearance,
	backgroundImage: z.optional(z.string()),
	backgroundVideo: z.optional(z.string()),
	contentWidth: z._default(z.enum(['sm', 'md', 'lg', 'xl']), 'md'),
});

export const SplitScreenShellConfigSchema = z.strictObject({
	appearance: SlotAppearance,
	sideContent: z.optional(z.string()),
	sidePlacement: z._default(z.enum(['left', 'right']), 'left'),
	sideWidth: z._default(z.enum(['narrow', 'normal', 'wide']), 'normal'),
	contentAlignment: z._default(z.enum(['top', 'center', 'bottom']), 'center'),
});

export const SidebarShellConfigSchema = z.strictObject({
	appearance: SlotAppearance,
	showSeparator: z._default(z.boolean(), true),
});

/**
 * Config of the header slot that shows the step's title, description and counter.
 *
 * @remarks
 * `showTitle: false` hides the title only visually: it stays in the DOM as the heading, so a screen reader still finds
 * the form or step by its title.
 */
export const StepHeaderConfigSchema = z.strictObject({
	showTitle: z._default(z.boolean(), true),
	showDescription: z._default(z.boolean(), true),
	showStepCounter: z._default(z.boolean(), false),
	labels: z.prefault(
		z.strictObject({
			stepCounter: z._default(
				z.string().check(z.describe('Template with {current} and {total}')),
				'Step {current} of {total}',
			),
		}),
		{},
	),
	size: z._default(z.enum(['sm', 'md', 'lg']), 'md'),
	align: z._default(z.enum(['start', 'center']), 'start'),
	fallbackToFormTitle: z._default(z.boolean(), true),
	titleAs: z._default(z.enum(['h1', 'h2']), 'h2'),
	inheritColor: z._default(z.boolean(), false),
	counterPlacement: z._default(z.enum(['before', 'after']), 'after'),
});

export const MinimalProgressConfigSchema = z.strictObject({
	showPercentage: z._default(z.boolean(), true),
	labels: z.prefault(
		z.strictObject({
			progress: z._default(z.string(), 'Progress'),
			valueText: z._default(
				z.string().check(z.describe('Template with {current} and {total}, read as the bar value')),
				'Step {current} of {total}',
			),
		}),
		{},
	),
});

export const StepIndicatorsConfigSchema = z.strictObject({
	orientation: z._default(z.enum(['horizontal', 'sidebar']), 'horizontal'),
	showStepNumbers: z._default(z.boolean(), true),
	showStepTitles: z._default(z.boolean(), true),
	showStepDescriptions: z._default(z.boolean(), false),
	labels: z.prefault(
		z.strictObject({
			regionAriaLabel: z._default(z.string(), 'Form progress'),
			completed: z._default(
				z.string().check(z.describe('Template with {current} and {total}, the status of a finished step')),
				'Step {current}, completed',
			),
			untitledStep: z._default(
				z.string().check(z.describe('Template with {current} and {total}')),
				'Step {current}',
			),
		}),
		{},
	),
});

export const WizardActionsConfigSchema = z.strictObject({
	labels: z.prefault(
		z.strictObject({
			previous: z._default(z.string(), 'Previous'),
			next: z._default(z.string(), 'Next'),
			submit: z._default(z.string(), 'Submit'),
			submitting: z._default(z.string(), 'Submitting...'),
			stepCounter: z._default(
				z.string().check(z.describe('Template with {current} and {total}')),
				'Step {current} of {total}',
			),
		}),
		{},
	),
	showStepCounter: z._default(z.boolean(), true),
	variant: z._default(z.enum(['default', 'minimal']), 'default'),
});

export const FormActionsConfigSchema = z.strictObject({
	labels: z.prefault(
		z.strictObject({
			submit: z._default(z.string(), 'Submit'),
			submitting: z._default(z.string(), 'Submitting...'),
		}),
		{},
	),
	align: z._default(z.enum(['start', 'center', 'end']), 'end'),
});

export type CardShellConfig = z.infer<typeof CardShellConfigSchema>;
export type HeroShellConfig = z.infer<typeof HeroShellConfigSchema>;
export type SplitScreenShellConfig = z.infer<typeof SplitScreenShellConfigSchema>;
export type SidebarShellConfig = z.infer<typeof SidebarShellConfigSchema>;
export type StepHeaderConfig = z.infer<typeof StepHeaderConfigSchema>;
export type MinimalProgressConfig = z.infer<typeof MinimalProgressConfigSchema>;
export type StepIndicatorsConfig = z.infer<typeof StepIndicatorsConfigSchema>;
export type WizardActionsConfig = z.infer<typeof WizardActionsConfigSchema>;
export type FormActionsConfig = z.infer<typeof FormActionsConfigSchema>;

/**
 * @remarks
 * Fills every `{current}` and `{total}` in a label template; other text is left as is.
 * Also formats the progress value text, the untitled step title and the completed status.
 */
export function formatStepLabel(template: string, current: number, total: number): string {
	return template.replaceAll('{current}', String(current)).replaceAll('{total}', String(total));
}

/**
 * What a step header shows: the active step's title (else the form's, with `fallbackToFormTitle`), the step's
 * description (else the form's) and, with `showStepCounter`, the counter.
 *
 * @param step - The active step, with its position among the steps that are not skipped (`index` from 0) and their number
 *
 * @remarks
 * A single-step recipe shows every step on one page, so when more than one is shown the header names the form, by its
 * title and description, and shows no counter.
 */
export function stepHeaderContent(
	config: Pick<StepHeaderConfig, 'fallbackToFormTitle' | 'showStepCounter' | 'labels'>,
	{
		kind,
		form,
		step,
	}: {
		kind: RecipeKind;
		form: { title?: string; description?: string };
		step: { title?: string; description?: string; index: number; total: number };
	},
): { title?: string; description?: string; counter?: string } {
	if (kind === 'single-step' && step.total > 1) return { title: form.title, description: form.description };
	return {
		title: step.title || (config.fallbackToFormTitle ? form.title : undefined),
		description: step.description || form.description,
		counter: config.showStepCounter
			? formatStepLabel(config.labels.stepCounter, step.index + 1, step.total)
			: undefined,
	};
}
