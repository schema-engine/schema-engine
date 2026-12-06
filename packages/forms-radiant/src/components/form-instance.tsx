import type { JsxRenderable } from '@ecopages/jsx';
import { isServer } from '@ecopages/radiant/is-server';
import {
	collectStartValues,
	type DefaultValuesOf,
	type FormValues,
	type NormalizedFormConfig,
	type FormEngineRuntime as CoreFormEngine,
} from '@schema-engine/forms';
import { getViewRecipe } from '@schema-engine/forms/recipes';
import { RecipeRenderer } from './internals/recipe-renderer.js';
import { ConfiguredRuiForm } from '../adapters/radiant/rui-form-shell.js';
import type { FormAction, FormSubmitContext } from '../adapters/types.js';
import { feedInstanceCallbacks, type InstanceCallbacks } from '../lib/instance-callbacks.js';
import { createFormStateContainer, toHydration, type FormStateHydration } from '@schema-engine/forms/state-container';

/** Registers `<se-form-instance>` when this view is imported. */
import { FormInstanceElement } from './form-instance.script.js';

export { FormInstanceElement };

/**
 * The snapshot the instance's first form starts from: on the server, that of a container built for the render; on the client, the application's `snapshot` as it is.
 *
 * @remarks
 * A container is built only on the server (`isServer`, since Radiant's light-DOM shim defines `document` there): a client render builds its container in `se-form-instance` and
 * reads the serialized payload once, so it makes none here. The server builds one container per render, from `snapshot` when there is one, and
 * takes its row ids for the arrays and its snapshot for the payload.
 */
function hydrationOf(
	config: NormalizedFormConfig,
	engine: CoreFormEngine,
	defaults: Record<string, unknown>,
	snapshot: FormStateHydration | undefined,
): FormStateHydration | undefined {
	if (!isServer) return snapshot;
	return toHydration(
		createFormStateContainer({ config, registry: engine.validations, defaults, snapshot }).getServerSnapshot(),
	);
}

/**
 * JSX view around `<se-form-instance>`.
 *
 * @remarks
 * View-owned shell: the `ConfiguredRuiForm` tree is authored as light-DOM
 * children so SSR expands it. The recipe renderer receives the live `engine`,
 * while the enclosing `se-form-renderer` publishes it to this host through
 * `formEngineContext`, which is how an element hydrated from server markup gets
 * it. The element re-attaches `engine` as a property, mirroring `RuiForm`'s `prop:resolver`, and the callbacks reach it
 * through `ref` and {@link feedInstanceCallbacks}, not through properties: it has none for an application to assign, and
 * a form rendered on the server has no callback until the application renders it with one. The server's snapshot of the form
 * (`hydration`) is serialized with the instance, and the rows it renders carry its row ids,
 * so the client starts from the state the server rendered. A `snapshot`, such as the values a visitor typed before the
 * server rendered the form again, is what the form renders and starts from, on the server and on the client; the same
 * `defaultValues` still say what the form started from, and what `reset` restores.
 */
export function FormInstance<TValues extends FormValues = FormValues>({
	config,
	engine,
	defaultValues,
	snapshot,
	onSubmit,
	action,
	method,
	onChange,
	onAction,
	onActionResults,
	navigate,
	themeStyle,
	children,
}: {
	config: NormalizedFormConfig<Record<string, unknown>, Record<string, unknown>, Record<string, unknown>, TValues>;
	engine: CoreFormEngine;
	defaultValues?: DefaultValuesOf<TValues>;
	snapshot?: FormStateHydration;
	onSubmit?: (data: TValues, context: FormSubmitContext) => void | Promise<void>;
	action?: string;
	method?: string;
	onChange?: (data: FormValues) => void;
	onAction?: (action: FormAction, data: TValues) => void | Promise<void>;
	onActionResults?: InstanceCallbacks['onActionResults'];
	navigate?: (url: string) => void;
	themeStyle?: boolean;
	children?: JsxRenderable;
}): JsxRenderable {
	const initialValues = collectStartValues(engine, config, defaultValues);
	const hydration = hydrationOf(config, engine, initialValues, snapshot);
	return (
		<FormInstanceElement
			config={config}
			defaultValues={defaultValues}
			engine={engine}
			hydration={hydration}
			ref={(instance) => {
				if (instance)
					feedInstanceCallbacks(instance, { onSubmit, onChange, onAction, onActionResults, navigate });
			}}
		>
			<ConfiguredRuiForm config={config} layoutThemeId={engine.getLayout().id} action={action} method={method}>
				<RecipeRenderer
					config={config}
					engine={engine}
					recipe={getViewRecipe(engine, config)}
					initialValues={snapshot?.values ?? initialValues}
					rowIds={hydration?.rowIds}
					themeStyle={themeStyle}
				>
					{children}
				</RecipeRenderer>
			</ConfiguredRuiForm>
		</FormInstanceElement>
	);
}
