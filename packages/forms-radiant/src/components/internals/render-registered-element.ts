import { jsx, type JsxRenderable } from '@ecopages/jsx/jsx-runtime';
import {
	type FormEngineRuntime as CoreFormEngine,
	applyFieldOverlay,
	getElementChildren,
	seedArrayRows,
	usesScalarArrayItem,
	getElementContainerKind,
	type NormalizedElementConfig,
	type FieldOverlay,
	isFieldRequired,
	type Participation,
	getValueAtPath,
} from '@schema-engine/forms';
import {
	renderWithOwningFormEngine,
	renderWithConstraintValues,
	renderWithRowIds,
	peekOwningRowIds,
	peekOwningParticipation,
	renderWithParticipation,
} from '../../contexts/form-engine-owner.js';
import {
	constraintsFromParticipation,
	standaloneConstraints,
	type RenderedConstraints,
} from '../../lib/participation-snapshot.js';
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
}

function addArrayInitialValues(
	config: NormalizedElementConfig,
	values: Record<string, unknown> | undefined,
	initialValues: Record<string, unknown> | undefined,
	rowIds: Readonly<Record<string, readonly string[]>> | undefined,
): NormalizedElementConfig & {
	ssrInitialRows: readonly unknown[];
	ssrRowIds?: readonly string[];
	initialFormValues: Record<string, unknown>;
} {
	const path = 'name' in config ? config.name : '';
	const formValues = values ?? initialValues ?? {};
	const configuredValues = getValueAtPath(formValues, path);
	const defaultValues = 'defaultValue' in config ? config.defaultValue : undefined;
	const rows = [configuredValues, defaultValues].find(Array.isArray);
	const children = (getElementChildren(config) ?? []) as object[];
	return {
		...config,
		ssrInitialRows: seedArrayRows(config, rows, usesScalarArrayItem(config, children)),
		ssrRowIds: rowIds?.[path],
		initialFormValues: initialValues ?? {},
	};
}

/**
 * @remarks
 * The form's start values replace the field's own `defaultValue`, an absent one included: a field the start values
 * leave out had its default refused (see `collectStartValues`), so it renders without one.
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
 * Renders a registered element. Config must already be normalized
 * (from a form or `engine.validateElement`). Field path overlays are
 * render-time only — the frozen config is not cloned.
 *
 * @remarks
 * `disabled` and `required` compose with the values a container passed down,
 * so a fieldset's or array's own and constraint-driven state reaches the fields
 * inside it at render the way the constraint hosts compose it afterwards.
 */
export function renderRegisteredElement(
	config: NormalizedElementConfig,
	engine: CoreFormEngine,
	overlays?: FieldOverlay,
	constraintContext?: ConstraintEvaluationContext,
	renderWhenHidden = false,
	snapshot?: RenderedConstraints,
): JsxRenderable {
	const participation = constraintContext?.participation ?? peekOwningParticipation();
	const fieldPath = constraintContext?.fieldPath ?? ('name' in config ? config.name : undefined);
	const baseRequired = isFieldRequired('rules' in config ? config.rules : undefined);
	const { shouldShow, shouldDisable, isRequired } =
		snapshot ??
		(participation && fieldPath !== undefined
			? constraintsFromParticipation(participation, fieldPath, baseRequired)
			: standaloneConstraints(config, fieldPath ?? '', constraintContext?.values ?? {}, baseRequired));

	if (!shouldShow && !renderWhenHidden) {
		return null;
	}

	const { $type } = config;
	const elementRegistration = engine.elements.get($type);

	if (!elementRegistration) {
		return jsx(ElementError, {
			title: 'Component not found',
			message: `The component type "${$type}" is not registered in the form engine.`,
			componentType: $type,
		});
	}

	const enhancedConfig = applyFieldOverlay(
		{
			...config,
			disabled: ('disabled' in config ? config.disabled : false) || shouldDisable,
			required: isRenderedRequired(config) || isRequired,
		},
		overlays,
	);
	const renderConfig =
		getElementContainerKind(config) === 'array'
			? addArrayInitialValues(
					enhancedConfig,
					constraintContext?.values,
					constraintContext?.initialValues,
					constraintContext?.rowIds ?? peekOwningRowIds(),
				)
			: addFieldInitialValue(
					enhancedConfig,
					constraintContext?.initialValues,
					constraintContext?.fieldPath ?? ('name' in config ? config.name : undefined),
				);

	return renderWithConstraintValues(constraintContext?.values, () =>
		renderWithRowIds(constraintContext?.rowIds, () =>
			renderWithParticipation(participation, () =>
				renderWithOwningFormEngine(engine, () => elementRegistration.render(renderConfig) as JsxRenderable),
			),
		),
	);
}
