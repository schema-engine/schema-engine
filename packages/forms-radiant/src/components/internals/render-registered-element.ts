import { jsx, type JsxRenderable } from '@ecopages/jsx/jsx-runtime';
import {
	type FormEngineRuntime as CoreFormEngine,
	applyFieldOverlay,
	composeParticipationPath,
	type NormalizedElementConfig,
	type FieldOverlay,
	isFieldRequired,
	type Participation,
	getValueAtPath,
	resolveBoundProps,
} from '@schema-engine/forms';
import {
	renderWithOwningFormEngine,
	renderWithConstraintValues,
	renderWithInitialValues,
	renderWithRowIds,
	peekOwningRowIds,
	peekOwningContainerState,
	peekOwningParticipation,
	renderWithContainerState,
	renderWithParticipation,
	peekOwningDerivedReader,
	peekOwningFieldErrors,
	renderWithFieldError,
} from '../../contexts/form-engine-owner.js';
import {
	constraintsFromParticipation,
	standaloneConstraints,
	type RenderedConstraints,
} from '../../lib/participation-snapshot.js';
import { SeBoundElement } from './bound-element.js';
import { applyBoundOverlay, noDerived, overlayOf, withoutFormState } from './bound-props.js';
import { ElementError } from './element-error.js';
import { isRenderedRequired } from '../../lib/field-rules.js';

/** Live values the constraint snapshot is evaluated against. */
export interface ConstraintEvaluationContext {
	values?: Record<string, unknown>;
	initialValues?: Record<string, unknown>;
	/** The server container's row ids by array path, for an array to render its rows with. */
	rowIds?: Readonly<Record<string, readonly string[]>>;
	/** The participation of the values the server rendered: what shows, is disabled and is required. */
	participation?: Pick<Participation, 'fields'>;
	fieldPath?: string;
	/** The path of the container around the element, which an element with no name of its own is keyed under. */
	scopePath?: string;
}

function addArrayInitialValues(
	config: NormalizedElementConfig,
	initialValues: Record<string, unknown> | undefined,
	rowIds: Readonly<Record<string, readonly string[]>> | undefined,
): NormalizedElementConfig & {
	ssrRowIds?: readonly string[];
	initialFormValues?: Record<string, unknown>;
} {
	const path = config.name ?? '';
	return {
		...config,
		ssrRowIds: rowIds?.[path],
		initialFormValues: initialValues,
	};
}

/**
 * @remarks
 * The form's start values replace the field's own `defaultValue`, an absent one included: a field the start values
 * leave out had its default refused (see `collectStartValues`), so it renders without one. A row an array renders on the
 * client passes the container's current values instead, so a row appended there renders the value it was created with.
 */
function addFieldInitialValue(
	config: NormalizedElementConfig,
	initialValues: Record<string, unknown> | undefined,
	fieldPath: string | undefined,
): NormalizedElementConfig {
	if (!initialValues || !fieldPath) return config;
	const value = getValueAtPath(initialValues, fieldPath);
	if (value === ('defaultValue' in config ? config.defaultValue : undefined)) return config;
	return { ...config, defaultValue: value } as NormalizedElementConfig;
}

/**
 * An element that binds a prop to a derivation, for a renderer to print.
 *
 * @remarks
 * An element none of whose bound keys holds a reference renders as it is, with no results (`derived` is empty), and has
 * no host. One that holds a reference is the element as the results the render has give it, inside the host that
 * renders it again with each result: the server's results are those of {@link peekOwningDerivedReader}, and a render
 * without them prints the element before any result is there. The host is told only what it cannot read from the
 * runtime: which element it is, where it is, and what this render added to its props. A host finds its element again by
 * `id`, or a field with a bound default, which needs none, by its path in its step; a validated form has no other element
 * without one.
 * Which keys hold a reference is what the form engine says (`derived` has an entry for each), and a bindable key a
 * document wrote as a literal keeps what the render added to it. A bound default is no bound key: the form holds it as
 * the field's value, so the `defaultValue` the render gave the field is kept.
 */
function renderBound(
	engine: CoreFormEngine,
	registration: { readonly bindable?: readonly string[]; readonly render: (config: never) => unknown },
	config: NormalizedElementConfig,
	renderConfig: NormalizedElementConfig,
	fieldPath: string,
	state: Pick<RenderedConstraints, 'shouldDisable' | 'isRequired'>,
): JsxRenderable {
	const resolved = resolveBoundProps(engine, config, peekOwningDerivedReader() ?? noDerived);
	const read = Object.keys((resolved as { derived?: object }).derived ?? {});
	if (read.length === 0) return registration.render({ ...renderConfig, derived: {} } as never) as JsxRenderable;
	const overlay = overlayOf(
		config as Readonly<Record<string, unknown>>,
		renderConfig as Readonly<Record<string, unknown>>,
		read.filter((key) => key !== 'defaultValue'),
	);
	const rendered = registration.render(applyBoundOverlay(resolved, overlay) as never) as JsxRenderable;
	if (!config.id && !read.includes('defaultValue')) return rendered;
	return jsx(SeBoundElement, {
		'data-se-bound-id': config.id ?? '',
		'data-se-constraint-field': fieldPath,
		'data-se-bound-overlay': JSON.stringify(withoutFormState(overlay, state)),
		children: rendered,
	});
}

/**
 * Renders a registered element. Config must already be normalized
 * (from a form or `engine.validateElement`). Field path overlays are
 * render-time only — the frozen config is not cloned.
 *
 * @remarks
 * `disabled` and `required` compose with the state a container passed down,
 * so a fieldset's or array's own and constraint-driven state reaches the fields
 * inside it at render the way the constraint hosts compose it afterwards. They compose into the config the
 * registration renders, not into `config`, which a bound default is read from. A copy a custom render made carries
 * none of what the engine marked, so whether an element is an array is asked of its registration.
 *
 * A hidden element renders like any other. Visibility belongs to the `se-constraint` host `FormElement` puts around
 * a constrained element, which hides the element and everything inside it. Nothing renders an element again once it
 * shows, so one left out here would never appear.
 */
export function renderRegisteredElement(
	config: NormalizedElementConfig,
	engine: CoreFormEngine,
	overlays?: FieldOverlay,
	constraintContext?: ConstraintEvaluationContext,
	snapshot?: RenderedConstraints,
): JsxRenderable {
	const participation = constraintContext?.participation ?? peekOwningParticipation();
	const fieldErrors = peekOwningFieldErrors();
	const fieldPath = constraintContext?.fieldPath ?? ('name' in config ? config.name : undefined);
	const baseRequired = isFieldRequired('rules' in config ? config.rules : undefined);
	const { shouldDisable, isRequired } =
		snapshot ??
		(participation && fieldPath !== undefined
			? constraintsFromParticipation(participation, fieldPath, baseRequired)
			: standaloneConstraints(config, fieldPath ?? '', constraintContext?.values ?? {}, baseRequired));

	const { $type } = config;
	const elementRegistration = engine.elements.get($type);

	if (!elementRegistration) {
		return jsx(ElementError, {
			title: 'Component not found',
			message: `The component type "${$type}" is not registered in the form engine.`,
			componentType: $type,
		});
	}

	const container = peekOwningContainerState();
	const enhancedConfig = applyFieldOverlay(
		{
			...config,
			disabled: ('disabled' in config ? config.disabled : false) || container?.disabled || shouldDisable,
			required: isRenderedRequired(config) || container?.required || isRequired,
		},
		overlays,
	);
	const renderConfig =
		elementRegistration.kind === 'input' && elementRegistration.containerKind === 'array'
			? addArrayInitialValues(
					enhancedConfig,
					constraintContext?.initialValues,
					constraintContext?.rowIds ?? peekOwningRowIds(),
				)
			: addFieldInitialValue(
					enhancedConfig,
					constraintContext?.initialValues,
					constraintContext?.fieldPath ?? ('name' in config ? config.name : undefined),
				);

	const render = () =>
		renderWithConstraintValues(constraintContext?.values, () =>
			renderWithInitialValues(constraintContext?.initialValues, () =>
				renderWithRowIds(constraintContext?.rowIds, () =>
					renderWithParticipation(participation, () =>
						renderWithOwningFormEngine(engine, () =>
							renderWithFieldError(
								fieldPath !== undefined && fieldErrors && Object.hasOwn(fieldErrors, fieldPath)
									? fieldErrors[fieldPath]
									: undefined,
								() =>
									resolveBoundProps(engine, config, noDerived) !== config
										? renderBound(
												engine,
												elementRegistration,
												config,
												renderConfig,
												composeParticipationPath(
													config,
													overlays?.name,
													constraintContext?.scopePath,
												),
												{ shouldDisable, isRequired },
											)
										: (elementRegistration.render(renderConfig) as JsxRenderable),
							),
						),
					),
				),
			),
		);
	return renderWithContainerState(undefined, render);
}
