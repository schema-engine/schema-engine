/**
 * Form grid CSS variables and alignment properties.
 *
 * @remarks
 * Variable emission is shared with the Radiant renderer
 * (`@schema-engine/layout`); the responsive behavior lives in
 * the theme stylesheet the engine generates and the renderer emits inline.
 */
import { getAppearanceAttributes, gridElement, type LayoutTheme } from '@schema-engine/layout';
import type React from 'react';
import { useMemo } from 'react';
import { FormProvider } from '../form-provider.js';
import type { FormProviderProps } from '../../hooks/form-state/types.js';
import { FormElements } from './form-elements.js';
import { GridContainer } from './grid-container.js';
import { useFormWizard, useOptionalFormEngine } from '../../hooks/use-form-context.js';
import { FormEngineProvider } from '../form-engine-provider.js';
import {
	type EngineOutputMaps,
	type FormEngineRuntime as FormEngine,
	type FormValues,
	type NormalizedFormConfig,
	isNormalizedFormConfig,
	type FormConfig,
	getRenderableSteps,
	assertFormEngine,
	gridTrackItems,
	stepGrid,
} from '@schema-engine/forms';
import { getViewRecipe } from '@schema-engine/forms/recipes';
import { RecipeRenderer } from './recipe-renderer.js';
import { ThemeSheetScope } from '../layout-theme-style.js';

function StepFields({
	step,
	config,
	layout,
}: {
	step: NormalizedFormConfig['steps'][number];
	config: NormalizedFormConfig;
	layout: LayoutTheme;
}) {
	const grid = gridElement(layout, 'grid', {
		grid: stepGrid(config, step),
		elements: gridTrackItems(step.elements),
	});
	return (
		<div
			className={`se-form-step ${step.className ?? ''}`.trim()}
			data-se-step={step.id}
			style={step.style}
			{...getAppearanceAttributes(step.appearance)}
		>
			{step.elements.length > 0 && (
				<GridContainer>
					<div className={`se-form-grid ${grid.className}`} {...grid.attributes} style={grid.style}>
						<FormElements elements={step.elements} />
					</div>
				</GridContainer>
			)}
		</div>
	);
}

function FormElementsRenderer<
	TElements extends Record<string, unknown>,
	TRecipes extends Record<string, unknown>,
	TActions extends Record<string, unknown>,
	TOutputs extends EngineOutputMaps,
>({
	config,
	layout,
	children,
}: {
	config: NormalizedFormConfig<TOutputs['elements'], TOutputs['recipes'], TOutputs['actions']>;
	layout: LayoutTheme;
	children?: React.ReactNode;
}) {
	const { current, steps: states } = useFormWizard();
	const engineContext = useOptionalFormEngine<TElements, TRecipes, TActions, TOutputs>();
	const recipe = engineContext ? getViewRecipe(engineContext.engine, config) : undefined;
	const skipped = new Set(states.filter((state) => state.skipped).map((state) => state.id));
	const steps = getRenderableSteps(config, current, recipe).filter(
		(step) => step.id === current || !skipped.has(step.id),
	);

	if (steps.length === 0) return null;

	return (
		<RecipeRenderer
			config={config}
			recipe={recipe}
			renderFields={() => (
				<>
					{steps.map((step) => (
						<StepFields key={step.id} step={step} config={config} layout={layout} />
					))}
				</>
			)}
		>
			{children}
		</RecipeRenderer>
	);
}

/**
 * @template TValues - The values the form submits, which the normalized `config` carries: `onSubmit`, `onAction` and
 * `defaultValues` are typed by it. A config passed as authoring input has none, so they are {@link FormValues}.
 */
export interface FormRendererProps<
	TElements extends Record<string, unknown> = Record<string, unknown>,
	TRecipes extends Record<string, unknown> = Record<string, unknown>,
	TActions extends Record<string, unknown> = Record<string, unknown>,
	TOutputs extends EngineOutputMaps = EngineOutputMaps,
	TValues extends FormValues = FormValues,
> extends Omit<FormProviderProps<TOutputs, TValues>, 'children' | 'config'> {
	/**
	 * The form: the normalized config of `engine.defineForm` or `engine.validateForm`, or an authoring config.
	 *
	 * @remarks An authoring config carries no values type, so it is accepted only where `TValues` is {@link FormValues}: a callback typed by other values needs a normalized config that says so.
	 */
	config:
		| NormalizedFormConfig<TOutputs['elements'], TOutputs['recipes'], TOutputs['actions'], TValues>
		| (FormValues extends TValues ? FormConfig<TElements, TRecipes, TActions> : never);
	className?: string;
	style?: React.CSSProperties;
	engine?: FormEngine<TElements, TRecipes, TActions, TOutputs>;
	/**
	 * Rendered after the fields, inside the form provider.
	 *
	 * @remarks
	 * Inside the view context only when the form has a `view`: in a form without one, `useViewContext()` and
	 * `useActiveStep()` throw here, while `useFormWizard().current` reads the active step.
	 */
	children?: React.ReactNode;
	/**
	 * Whether the form renders its layout theme's stylesheet, `true` by default. `false` for a page that ships the
	 * sheet itself, such as `engine.getLayout().css` in a stylesheet of its own.
	 *
	 * @remarks
	 * A form renders the sheet just before itself unless a `LayoutThemeStyle` above it already renders the same
	 * theme's: wrap the forms of a page in one to send the sheet once.
	 */
	themeStyle?: boolean;
}

function FormRendererInner<
	TElements extends Record<string, unknown>,
	TRecipes extends Record<string, unknown>,
	TActions extends Record<string, unknown>,
	TOutputs extends EngineOutputMaps,
	TValues extends FormValues,
>({
	config,
	defaultValues,
	snapshot,
	onSubmit,
	onChange,
	onAction,
	onActionResults,
	navigate,
	formatIssue,
	className = '',
	style,
	layout,
	children,
	themeStyle = true,
}: Omit<FormRendererProps<TElements, TRecipes, TActions, TOutputs, TValues>, 'engine' | 'config'> & {
	config: NormalizedFormConfig<TOutputs['elements'], TOutputs['recipes'], TOutputs['actions'], TValues>;
	layout: LayoutTheme;
}) {
	const form = (
		<FormProvider
			config={config}
			defaultValues={defaultValues}
			snapshot={snapshot}
			onSubmit={onSubmit}
			onChange={onChange}
			onAction={onAction}
			onActionResults={onActionResults}
			navigate={navigate}
			formatIssue={formatIssue}
		>
			<div className={`se-form ${className}`.trim()} style={style}>
				<FormElementsRenderer config={config} layout={layout}>
					{children}
				</FormElementsRenderer>
			</div>
		</FormProvider>
	);
	return (
		<ThemeSheetScope layout={layout} sheet={themeStyle}>
			{form}
		</ThemeSheetScope>
	);
}

/**
 * The normalized form of a `FormRenderer` config, which keeps the values type of a normalized config.
 *
 * @remarks
 * A normalized config is validated as it is, so it keeps the type it carries. An authoring config carries none, and
 * `FormRendererProps['config']` accepts one only where `TValues` is `FormValues`, so the form it normalizes to is
 * a form of `TValues`; the engine has no signature that says so for a generic `TValues`.
 */
function normalize<
	TElements extends Record<string, unknown>,
	TRecipes extends Record<string, unknown>,
	TActions extends Record<string, unknown>,
	TOutputs extends EngineOutputMaps,
	TValues extends FormValues,
>(
	engine: FormEngine<TElements, TRecipes, TActions, TOutputs>,
	config: FormRendererProps<TElements, TRecipes, TActions, TOutputs, TValues>['config'],
): NormalizedFormConfig<TOutputs['elements'], TOutputs['recipes'], TOutputs['actions'], TValues> {
	if (isNormalizedFormConfig(config)) return engine.validateForm(config);
	return engine.validateForm(config) as NormalizedFormConfig<
		TOutputs['elements'],
		TOutputs['recipes'],
		TOutputs['actions'],
		TValues
	>;
}

/**
 * Renders a form: its fields, its recipe and the provider that runs it.
 *
 * @remarks
 * A normalized config (`engine.defineForm`, or `engine.validateForm` with a `values` schema) types `onSubmit`,
 * `onAction` and `defaultValues` by the values it carries, so a callback needs no annotation and no cast. Validating a
 * normalized config returns it unchanged, so it keeps that type; an authoring config has none and is {@link FormValues}.
 */
export function FormRenderer<
	TElements extends Record<string, unknown> = Record<string, unknown>,
	TRecipes extends Record<string, unknown> = Record<string, unknown>,
	TActions extends Record<string, unknown> = Record<string, unknown>,
	TOutputs extends EngineOutputMaps = EngineOutputMaps,
	TValues extends FormValues = FormValues,
>({ engine, ...props }: FormRendererProps<TElements, TRecipes, TActions, TOutputs, TValues>) {
	const inheritedEngine = useOptionalFormEngine<TElements, TRecipes, TActions, TOutputs>();
	const resolvedEngine = engine ?? inheritedEngine?.engine;
	const { config, layout } = useMemo(() => {
		assertFormEngine(resolvedEngine, props.config);
		return { config: normalize(resolvedEngine, props.config), layout: resolvedEngine.getLayout() };
	}, [props.config, resolvedEngine]);
	const innerProps = { ...props, config, layout };

	if (!resolvedEngine) {
		return <FormRendererInner {...innerProps} />;
	}

	return (
		<FormEngineProvider engine={resolvedEngine}>
			<FormRendererInner {...innerProps} />
		</FormEngineProvider>
	);
}
