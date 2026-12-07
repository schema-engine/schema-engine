import { contextSelector } from '@ecopages/radiant/context';
import { customElement, prop, RadiantElement } from '@ecopages/radiant';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { RuiHeading, RuiHeadingDescription, RuiHeadingTitle } from '@ecopages/radiant-ui/heading';
import { stepHeaderContent, type StepHeaderConfig } from '@schema-engine/forms/recipes/built-in';
import type { RecipeKind } from '@schema-engine/forms/recipes';
import type { FormMeta } from '../../lib/instance-view.js';
import type { RecipeSlotContext } from '../../recipes/types.js';
import { formInstanceContext, type FormInstanceContextValue } from '../../contexts/form-instance-context.js';
import { deriveFormSteps, deriveInitialInstance } from '../../lib/instance-view.js';

@customElement('se-step-header')
export class StepHeaderElement extends RadiantElement {
	declare readonly [JSX_PROPS]?: { meta?: FormMeta; kind?: RecipeKind; slotConfig?: StepHeaderConfig };

	@prop({ type: Object }) meta?: FormMeta;
	/** The recipe's kind; without one the header reads as a wizard's. */
	@prop({ type: String }) kind?: RecipeKind;
	@prop({ type: Object }) slotConfig?: StepHeaderConfig;

	@contextSelector({ context: formInstanceContext })
	protected instance?: FormInstanceContextValue;

	override render(): JsxRenderable {
		const meta = this.meta;
		if (!meta) return null;
		const instance = this.instance ?? deriveInitialInstance(meta);

		const headerConfig = this.slotConfig;
		if (!headerConfig) return null;
		const steps = deriveFormSteps(meta, instance);
		const stepIndex = Math.max(
			steps.findIndex(({ isActive }) => isActive),
			0,
		);
		const step = meta.steps.find(({ id }) => id === instance.current) ?? meta.steps[0];
		if (!step) return null;
		const { title, description, counter } = stepHeaderContent(headerConfig, {
			kind: this.kind ?? 'wizard',
			form: meta,
			step: { title: step.title, description: step.description, index: stepIndex, total: steps.length },
		});

		const shownDescription = headerConfig.showDescription ? description : undefined;
		if (!title && !shownDescription && !counter) return null;
		const hidden = !(headerConfig.showTitle && title) && !shownDescription && !counter;

		return (
			<RuiHeading
				as="header"
				size={headerConfig.size}
				data={{ align: headerConfig.align }}
				class={[
					'se-step-header',
					headerConfig.inheritColor && 'se-step-header--inherit-color',
					hidden && 'se-step-header--hidden',
				]
					.filter(Boolean)
					.join(' ')}
			>
				{counter && headerConfig.counterPlacement === 'before' ? (
					<p class="se-step-header__counter">{counter}</p>
				) : null}
				{title ? (
					<RuiHeadingTitle
						as={headerConfig.titleAs}
						class={headerConfig.showTitle ? undefined : 'se-visually-hidden'}
					>
						{title}
					</RuiHeadingTitle>
				) : null}
				{shownDescription ? <RuiHeadingDescription>{shownDescription}</RuiHeadingDescription> : null}
				{counter && headerConfig.counterPlacement === 'after' ? (
					<p class="se-step-header__counter">{counter}</p>
				) : null}
			</RuiHeading>
		);
	}
}

export function StepHeaderBlock(context?: RecipeSlotContext<StepHeaderConfig>): JsxRenderable {
	return <StepHeaderElement meta={context?.meta} kind={context?.kind} slotConfig={context?.slotConfig} />;
}
