import { jsx, type JsxRenderable } from '@ecopages/jsx/jsx-runtime';
import {
	type FormEngineRuntime as CoreFormEngine,
	applyFieldOverlay,
	composeParticipationPath,
	getElementChildren,
	type NormalizedElementConfig,
	type FieldOverlay,
	isFieldRequired,
	type Participation,
	getValueAtPath,
	resolveBoundProps,
} from '@schema-engine/forms';
import { GRID_CONTENTS_CLASS } from '@schema-engine/layout';
import {
	peekRenderScope,
	renderInScope,
	type ChildrenPlace,
	type ElementPlace,
} from '../../contexts/form-engine-owner.js';
import { constraintsFromParticipation, standaloneConstraints } from '../../lib/participation-snapshot.js';
import { ElementHost, LiveElementHost } from './element-host.js';
import { applyElementOverlay, noDerived, overlayOf, withoutFormState, type ElementOverlay } from './element-overlay.js';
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
	place: ElementPlace,
): NormalizedElementConfig & {
	ssrRowIds?: readonly string[];
	initialFormValues?: Record<string, unknown>;
	place: ElementPlace;
} {
	const path = config.name ?? '';
	return {
		...config,
		ssrRowIds: rowIds?.[path],
		initialFormValues: initialValues,
		place,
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

/**
 * The place of `config` among the children of the container around it.
 *
 * @remarks
 * It is found by identity, or by `id` for a copy a custom container made, so a container may leave out or reorder its
 * children. A copy with no `id` has no place, and neither has an element rendered on its own.
 */
function placeOf(config: NormalizedElementConfig, around: ChildrenPlace | undefined): ElementPlace {
	const constraints = ('constraints' in config && config.constraints) || [];
	const index =
		around?.elements.findIndex(
			(child) => child === config || (config.id && (child as { readonly id?: unknown }).id === config.id),
		) ?? -1;
	return {
		at: around?.at !== undefined && index >= 0 ? `${around.at}.${index}` : undefined,
		stateful: around?.stateful || constraints.some(({ $type }) => $type !== 'show' && $type !== 'hide'),
	};
}

/**
 * Renders a registered element. Config must already be normalized
 * (from a form or `engine.validateElement`). Field path overlays are
 * render-time only — the frozen config is not cloned.
 *
 * @remarks
 * `disabled` and `required` compose with the state a container passed down,
 * so a fieldset's or array's own and constraint-driven state reaches the fields
 * inside it at render the way the fields and hosts follow it afterwards. They compose into the config the
 * registration renders, not into `config`, which a bound default is read from. A copy a custom render made carries
 * none of what the engine marked, so whether an element is an array is asked of its registration.
 *
 * A hidden element renders like any other. Visibility belongs to the host printed here around a constrained element,
 * which hides the element and everything inside it. Nothing renders an element again once it shows, so one left out here
 * would never appear.
 *
 * The host is a live one, which renders the element again, when what the registration is given can change: it reads a
 * derivation's result, or it is a static, which follows no state itself, and a constraint of it or of a container around
 * it disables or requires. Such a host is told only what it cannot read from the runtime: which element it is (its `id`,
 * or its place), and what this render added to its props. An element with neither has no live host. Which keys hold a
 * reference is what the form engine says (`derived` has an entry for each): the result owns such a key, and a bindable
 * key a document wrote as a literal keeps what the render added to it. A bound default is no bound key: the form holds
 * it as the field's value, so the `defaultValue` the render gave the field is kept.
 */
export function renderRegisteredElement(
	config: NormalizedElementConfig,
	engine: CoreFormEngine,
	overlays?: FieldOverlay,
	constraintContext?: ConstraintEvaluationContext,
	presentation: ElementPresentation = {},
): JsxRenderable {
	const around = peekRenderScope();
	const participation = constraintContext?.participation ?? around.participation;
	const { fieldErrors, containerState: container } = around;
	const place = placeOf(config, around.place);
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
	const host = { class: GRID_CONTENTS_CLASS, 'data-se-element-path': hostPath, hidden: !shouldShow };

	if (!elementRegistration) {
		const error = jsx(ElementError, {
			title: 'Component not found',
			message: `The component type "${$type}" is not registered in the form engine.`,
			componentType: $type,
		});
		return constrained ? jsx(ElementHost, { ...host, children: error }) : error;
	}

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
					constraintContext?.rowIds ?? around.rowIds,
					place,
				)
			: addFieldInitialValue(enhancedConfig, constraintContext?.initialValues, fieldPath);
	const renderConfig = addPresentation(fieldConfig, presentation);

	const resolved = resolveBoundProps(engine, config, around.derived ?? noDerived);
	const read = Object.keys((resolved as { derived?: object }).derived ?? {});
	const changes = read.length > 0 || (elementRegistration.kind === 'static' && place.stateful);
	const overlay =
		changes &&
		overlayOf(
			config as Readonly<Record<string, unknown>>,
			renderConfig as Readonly<Record<string, unknown>>,
			read.filter((key) => key !== 'defaultValue'),
		);
	let props: object = renderConfig;
	if (overlay && read.length) props = applyElementOverlay(resolved, overlay);
	else if (resolved !== config) props = { ...renderConfig, derived: {} };

	const rendered = renderInScope(
		{
			engine,
			values: constraintContext?.values,
			initialValues: constraintContext?.initialValues,
			rowIds: constraintContext?.rowIds,
			participation,
			place: { ...place, elements: (getElementChildren(config) as readonly object[] | undefined) ?? [] },
			fieldError:
				fieldPath !== undefined && fieldErrors && Object.hasOwn(fieldErrors, fieldPath)
					? fieldErrors[fieldPath]
					: undefined,
		},
		() => elementRegistration.render(props as never) as JsxRenderable,
	);

	if (overlay && (config.id || place.at !== undefined)) {
		return jsx(LiveElementHost, {
			...host,
			'data-se-element-id': config.id ?? '',
			'data-se-element-overlay': JSON.stringify({
				...withoutFormState(overlay, { shouldDisable, isRequired }),
				place,
			} satisfies ElementOverlay),
			children: rendered,
		});
	}
	return constrained ? jsx(ElementHost, { ...host, children: rendered }) : rendered;
}
