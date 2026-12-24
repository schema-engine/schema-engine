import type React from 'react';
import { useCallback, useId, useSyncExternalStore } from 'react';
import { useFormEngine, useFormRuntime } from '../../hooks/index.js';
import { useContainerSelector } from '../../hooks/form-state/context.js';
import {
	applyFieldOverlay,
	composeFieldId,
	composeParticipationPath,
	resolveBoundProps,
	type AnyElementRegistration,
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

interface RegisteredElementProps {
	config: NormalizedElementConfig;
	disabled: boolean;
	/** Whether the element is a field, which always gets an `id`. */
	isField: boolean;
	overlay: { name?: string; id?: string; instanceId?: string };
	Component: React.ComponentType<Record<string, unknown>>;
}

/** Whether elements of the registration are fields: inputs that hold a value or a list, not a static element or a group. */
const isFieldRegistration = (registration: AnyElementRegistration): boolean =>
	registration.kind === 'input' && (!registration.childPaths || registration.containerKind === 'array');

const noResults = (): undefined => undefined;
const subscribeNever = () => () => undefined;

/**
 * Renders an element, and renders it again when a derivation it binds a prop or its default to answers something else.
 *
 * @remarks
 * A field without an `id` is given one React generates, so every part of its widget that reads `config.id` or calls
 * `useFormField` builds its ids from the same one. A static element or a group is given none: it has no label or error to tie to a control.
 * An element that binds nothing subscribes to nothing. It is rendered here too, so a new config that binds one of its
 * props does not replace it. A change of the form's values re-reads the results, and so does an answer that settles, which changes no snapshot of
 * the container, so it follows both. The props are resolved from the normalized element, before the overlay adds its
 * name and id, so `resolveBoundProps` hands back the same object while no result it reads has changed. A read asks for
 * nothing the form does not want, so one made while the element is on its way out starts no request.
 */
function RegisteredElement({ config, disabled, isField, overlay, Component }: RegisteredElementProps) {
	const generatedId = useId();
	const { engine } = useFormEngine();
	const runtime = useFormRuntime();
	const bound = resolveBoundProps(engine, config, noResults) !== config;
	const subscribe = useCallback(
		(listener: () => void) => {
			const stopContainer = runtime.container.subscribe(listener);
			const stopRuntime = runtime.subscribe(listener);
			return () => {
				stopContainer();
				stopRuntime();
			};
		},
		[runtime],
	);
	const getSnapshot = () => resolveBoundProps(engine, config, runtime.getDerived);
	const getServerSnapshot = () => resolveBoundProps(engine, config, runtime.getServerDerived ?? runtime.getDerived);
	const props = useSyncExternalStore(bound ? subscribe : subscribeNever, getSnapshot, getServerSnapshot);
	const id = overlay.id || composeFieldId(config) || (isField ? generatedId : undefined);
	return <Component {...applyFieldOverlay({ ...props, disabled }, { ...overlay, id })} />;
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

	return (
		<FieldHostContext.Provider
			value={{
				appearance: config.appearance,
				className: config.className,
				itemClassName: itemClassName(engine.getLayout(), config),
			}}
		>
			<RegisteredElement
				config={config}
				disabled={disabled}
				isField={isFieldRegistration(elementRegistration)}
				overlay={{ name, id, instanceId }}
				Component={Component}
			/>
		</FieldHostContext.Provider>
	);
}
