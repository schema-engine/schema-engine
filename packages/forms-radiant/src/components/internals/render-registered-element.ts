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
import { GRID_CONTENTS_CLASS } from '@schema-engine/layout';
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
	followsFormState,
	standaloneConstraints,
	type RenderedConstraints,
} from '../../lib/participation-snapshot.js';
import { ElementHost, LiveElementHost } from './element-host.js';
import { applyElementOverlay, noDerived, overlayOf, withoutFormState } from './element-overlay.js';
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

/** The class and style a renderer of the element adds to what its config says. */
export interface ElementPresentation {
	readonly className?: string;
	readonly style?: Record<string, string | number | undefined>;
}

function addPresentation(
	config: NormalizedElementConfig,
	{ className, style }: ElementPresentation,
): NormalizedElementConfig {
	if (!className && !style) return config;
	const authored = config as { readonly className?: string; readonly style?: ElementPresentation['style'] };
	return {
		...config,
		...(className ? { className: [authored.className, className].filter(Boolean).join(' ') } : {}),
		...(style ? { style: { ...authored.style, ...style } } : {}),
	} as NormalizedElementConfig;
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

/** An element with a prop or default bound to a derivation, as a render prints it. */
interface BoundRendering {
	readonly rendered: JsxRenderable;
	/** What the host that renders it again is told, for an element one can find again. */
	readonly live?: { readonly 'data-se-element-id': string; readonly 'data-se-element-overlay': string };
}

/**
 * An element that binds a prop to a derivation, for a renderer to print.
 *
 * @remarks
 * An element none of whose bound keys holds a reference renders as it is, with no results (`derived` is empty), and needs
 * no host to render it again. One that holds a reference is the element as the results the render has give it, inside the
 * host that renders it again with each result: the server's results are those of {@link peekOwningDerivedReader}, and a
 * render without them prints the element before any result is there. The host is told only what it cannot read from the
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
	state: Pick<RenderedConstraints, 'shouldDisable' | 'isRequired'>,
): BoundRendering {
	const resolved = resolveBoundProps(engine, config, peekOwningDerivedReader() ?? noDerived);
	const read = Object.keys((resolved as { derived?: object }).derived ?? {});
	if (read.length === 0) {
		return { rendered: registration.render({ ...renderConfig, derived: {} } as never) as JsxRenderable };
	}
	const overlay = overlayOf(
		config as Readonly<Record<string, unknown>>,
		renderConfig as Readonly<Record<string, unknown>>,
		read.filter((key) => key !== 'defaultValue'),
	);
	const rendered = registration.render(applyElementOverlay(resolved, overlay) as never) as JsxRenderable;
	if (!config.id && !read.includes('defaultValue')) return { rendered };
	return {
		rendered,
		live: {
			'data-se-element-id': config.id ?? '',
			'data-se-element-overlay': JSON.stringify(withoutFormState(overlay, state)),
		},
	};
}

/**
 * What a live host is told of a static element it renders again only for the state the form gives it.
 *
 * @remarks Every key is in the overlay as this render gave it, so what the renderer added reaches the next render.
 */
function followState(
	config: NormalizedElementConfig,
	renderConfig: NormalizedElementConfig,
	state: Pick<RenderedConstraints, 'shouldDisable' | 'isRequired'>,
): NonNullable<BoundRendering['live']> {
	const overlay = overlayOf(
		config as Readonly<Record<string, unknown>>,
		renderConfig as Readonly<Record<string, unknown>>,
		[],
	);
	return {
		'data-se-element-id': config.id ?? '',
		'data-se-element-overlay': JSON.stringify(withoutFormState(overlay, state)),
	};
}

/**
 * The host around a rendered element, when it needs one: a live one to render it again, else one to hide it when it is
 * constrained.
 */
function printHost(
	{ rendered, live }: BoundRendering,
	constrained: boolean,
	fieldPath: string,
	hidden: boolean,
): JsxRenderable {
	if (!live && !constrained) return rendered;
	const host = { class: GRID_CONTENTS_CLASS, 'data-se-element-path': fieldPath, hidden, children: rendered };
	return live ? jsx(LiveElementHost, { ...host, ...live }) : jsx(ElementHost, host);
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
 * A hidden element renders like any other. Visibility belongs to the host printed here around a constrained element,
 * which hides the element and everything inside it. Nothing renders an element again once it shows, so one left out here
 * would never appear.
 */
export function renderRegisteredElement(
	config: NormalizedElementConfig,
	engine: CoreFormEngine,
	overlays?: FieldOverlay,
	constraintContext?: ConstraintEvaluationContext,
	presentation: ElementPresentation = {},
): JsxRenderable {
	const participation = constraintContext?.participation ?? peekOwningParticipation();
	const fieldErrors = peekOwningFieldErrors();
	const fieldPath = constraintContext?.fieldPath ?? ('name' in config ? config.name : undefined);
	const baseRequired = isFieldRequired('rules' in config ? config.rules : undefined);
	const constrained = Boolean('constraints' in config && config.constraints?.length);
	const hostPath = composeParticipationPath(
		config,
		overlays?.name,
		constraintContext?.fieldPath ?? constraintContext?.scopePath,
	);
	const { shouldShow, shouldDisable, isRequired } = participation
		? constraintsFromParticipation(participation, hostPath, baseRequired)
		: standaloneConstraints(config, hostPath, constraintContext?.values ?? {}, baseRequired);

	const { $type } = config;
	const elementRegistration = engine.elements.get($type);

	if (!elementRegistration) {
		const error = jsx(ElementError, {
			title: 'Component not found',
			message: `The component type "${$type}" is not registered in the form engine.`,
			componentType: $type,
		});
		return printHost({ rendered: error }, constrained, hostPath, !shouldShow);
	}

	const container = peekOwningContainerState();
	const enhancedConfig = applyFieldOverlay(
		{
			...config,
			disabled: ('disabled' in config ? config.disabled : false) || container?.disabled || shouldDisable,
			required: isRenderedRequired(config) || container?.required || isRequired,
			...(container?.ownDisabled ? { ownDisabled: true } : {}),
		},
		overlays,
	);
	const fieldConfig =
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
	const renderConfig = addPresentation(fieldConfig, presentation);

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
								() => {
									const state = { shouldDisable, isRequired };
									const rendering: BoundRendering =
										resolveBoundProps(engine, config, noDerived) !== config
											? renderBound(engine, elementRegistration, config, renderConfig, state)
											: { rendered: elementRegistration.render(renderConfig) as JsxRenderable };
									const follows =
										!rendering.live &&
										elementRegistration.kind === 'static' &&
										followsFormState(participation, hostPath, constrained);
									return printHost(
										follows
											? { ...rendering, live: followState(config, renderConfig, state) }
											: rendering,
										constrained,
										hostPath,
										!shouldShow,
									);
								},
							),
						),
					),
				),
			),
		);
	return renderWithContainerState(undefined, render);
}
