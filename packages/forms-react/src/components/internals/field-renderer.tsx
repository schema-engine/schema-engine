import type React from 'react';
import { useFormEngine } from '../../hooks/index.js';
import { useContainerSelector } from '../../hooks/form-state/context.js';
import {
	applyFieldOverlay,
	composeParticipationPath,
	type NormalizedElementConfig,
	isNormalizedElementConfig,
} from '@schema-engine/forms';
import { GRID_ITEM_CLASS, gridElement, type LayoutTheme } from '@schema-engine/layout';
import { selectFieldState } from '@schema-engine/forms/state-container';
import { FieldHostContext } from '../../contexts/field-constraint-context.js';
import { ElementError } from './element-error.js';

export interface FormElementProps {
	/**
	 * Element from a `NormalizedFormConfig` or `engine.validateElement`.
	 * Authoring JSON is not accepted.
	 */
	config: NormalizedElementConfig;
	/** Render-time field path. The frozen config is not cloned. */
	name?: string;
	/** Path of the enclosing object or array row, which an element without a name is keyed under by its `id`. */
	scopePath?: string;
	/** Render-time HTML id. Prefer a stable instance id, not an array index. */
	id?: string;
	/** Stable array-item identity forwarded to nested containers. */
	instanceId?: string;
	className?: string;
	style?: React.CSSProperties;
}

/** The classes {@link gridElement} gives an item beyond {@link GRID_ITEM_CLASS}; see `FieldHostConfig.itemClassName`. */
function itemClassName(layout: LayoutTheme, config: NormalizedElementConfig): string | undefined {
	if (!config.grid) return undefined;
	const classes = gridElement(layout, 'item', { grid: config.grid }).className.split(' ');
	return classes.filter((name) => name !== GRID_ITEM_CLASS).join(' ') || undefined;
}

/**
 * Renders a registered element. Config must already be normalized.
 *
 * @remarks
 * Whether the element is shown or disabled is the container's: `selectFieldState` says it, from the one ordered
 * evaluation of the form's constraints, with the constraints of the containers around the element folded in.
 * A field that takes no part is not rendered.
 */
export function FormElement({ config, name, scopePath, id, instanceId, className, style }: FormElementProps) {
	const { engine } = useFormEngine();
	const elementType = config.$type;
	if (!isNormalizedElementConfig(config)) {
		throw new Error(`FormElement config must be normalized before render (${elementType}).`);
	}
	const fieldPath = composeParticipationPath(config, name, scopePath);
	const state = useContainerSelector((snapshot) => selectFieldState(snapshot, fieldPath));
	const disabled = ('disabled' in config && config.disabled === true) || state.disabled;

	if (state.hidden) {
		return null;
	}

	const { $type } = config;

	const elementRegistration = engine.elements.get($type);

	if (!elementRegistration) {
		return (
			<ElementError
				title="Component not found"
				message={`The component type "${$type}" is not registered in the form engine.`}
				componentType={$type}
				className={className}
				style={style}
			/>
		);
	}

	const Component = elementRegistration.render as React.ComponentType<Record<string, unknown>>;

	const enhancedConfig = applyFieldOverlay({ ...config, disabled }, { name, id, instanceId });

	return (
		<FieldHostContext.Provider
			value={{
				appearance: config.appearance,
				className: config.className,
				itemClassName: itemClassName(engine.getLayout(), config),
			}}
		>
			<Component {...enhancedConfig} />
		</FieldHostContext.Provider>
	);
}
