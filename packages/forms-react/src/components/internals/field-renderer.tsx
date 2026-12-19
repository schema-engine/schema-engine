import type React from 'react';
import { useMemo, useSyncExternalStore } from 'react';
import { useFormEngine, useFormRuntime } from '../../hooks/index.js';
import { useContainerSelector } from '../../hooks/form-state/context.js';
import {
	applyFieldOverlay,
	composeParticipationPath,
	resolveBoundProps,
	type FormEngineRuntime as CoreFormEngine,
	type FormRuntime,
	type NormalizedElementConfig,
	isNormalizedElementConfig,
} from '@schema-engine/forms';
import { GRID_ITEM_CLASS, gridElement, type LayoutTheme } from '@schema-engine/layout';
import { selectFieldState, selectFieldTakesPart } from '@schema-engine/forms/state-container';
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

interface BoundElementProps {
	config: NormalizedElementConfig;
	fieldPath: string;
	disabled: boolean;
	overlay: { name?: string; id?: string; instanceId?: string };
	Component: React.ComponentType<Record<string, unknown>>;
}

const noResults = (): undefined => undefined;

/**
 * The external store of the props of one bound element: resolved again on a read while the element takes part, else the props it had.
 *
 * @remarks An element that does not take part at its first read has no props to keep, so it gets those of no results, which ask for nothing.
 */
export function createBoundStore(
	engine: CoreFormEngine,
	runtime: FormRuntime,
	config: NormalizedElementConfig,
	fieldPath: string,
) {
	const read = runtime.getDerived ?? noResults;
	let held: ReturnType<typeof resolveBoundProps> | undefined;
	return {
		subscribe: (listener: () => void) => {
			const stopContainer = runtime.container.subscribe(listener);
			const stopRuntime = runtime.subscribe(listener);
			return () => {
				stopContainer();
				stopRuntime();
			};
		},
		getSnapshot: () => {
			if (selectFieldTakesPart(runtime.container.getSnapshot(), fieldPath)) {
				held = resolveBoundProps(engine, config, read);
			}
			held ??= resolveBoundProps(engine, config, noResults);
			return held;
		},
	};
}

/**
 * Renders an element that binds a prop or its default to a derivation, and renders again when a result it reads changes.
 *
 * @remarks
 * A change of the form's values re-reads the results, and so does an answer that settles, which changes no snapshot of
 * the container, so it follows both. The props are resolved from the normalized element, before the overlay adds its
 * name and id, so `resolveBoundProps` hands back the same object while no result it reads has changed.
 *
 * Reading a result asks for it, so an element that no longer takes part (hidden, or in a row that was removed) reads
 * nothing and keeps the props it had: React reads a snapshot as the container changes, before it has unmounted the
 * element, and that read would otherwise start again the request that its leaving ended.
 */
function BoundElement({ config, fieldPath, disabled, overlay, Component }: BoundElementProps) {
	const { engine } = useFormEngine();
	const runtime = useFormRuntime();
	const store = useMemo(
		() => createBoundStore(engine, runtime, config, fieldPath),
		[engine, runtime, config, fieldPath],
	);
	const props = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
	return <Component {...applyFieldOverlay({ ...props, disabled }, overlay)} />;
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

	const overlay = { name, id, instanceId };
	const enhancedConfig =
		resolveBoundProps(engine, config, noResults) === config
			? applyFieldOverlay({ ...config, disabled }, overlay)
			: undefined;

	return (
		<FieldHostContext.Provider
			value={{
				appearance: config.appearance,
				className: config.className,
				itemClassName: itemClassName(engine.getLayout(), config),
			}}
		>
			{enhancedConfig ? (
				<Component {...enhancedConfig} />
			) : (
				<BoundElement
					config={config}
					fieldPath={fieldPath}
					disabled={disabled}
					overlay={overlay}
					Component={Component}
				/>
			)}
		</FieldHostContext.Provider>
	);
}
