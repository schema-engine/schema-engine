import type { JsxRenderable } from '@ecopages/jsx';
import { isServer } from '@ecopages/radiant/is-server';
import {
	collectStartValues,
	createFormRuntime,
	type DefaultValuesOf,
	type DerivedResult,
	type FormValues,
	type NormalizedFormConfig,
	type FormEngineRuntime as CoreFormEngine,
} from '@schema-engine/forms';
import { getViewRecipe } from '@schema-engine/forms/recipes';
import { RecipeRenderer } from './internals/recipe-renderer.js';
import { ConfiguredRuiForm } from '../adapters/radiant/rui-form-shell.js';
import type { FormAction, FormSubmitContext } from '../adapters/types.js';
import { feedInstanceCallbacks, type InstanceCallbacks } from '../lib/instance-callbacks.js';
import {
	createFormStateContainer,
	issueText,
	toHydration,
	type FormIssueFormatter,
	type FormStateErrorsInput,
	type FormStateHydration,
	type FormStateSnapshot,
} from '@schema-engine/forms/state-container';
import { renderWithDerivedReader, renderWithFieldErrors } from '../contexts/form-engine-owner.js';

/** Registers `<se-form-instance>` when this view is imported. */
import { FormInstanceElement } from './form-instance.script.js';

export { FormInstanceElement };

/** What a render of an instance starts from. */
interface RenderState {
	/** The snapshot the instance's first form starts from: on the client, the application's `snapshot` as it is. */
	readonly hydration: FormStateHydration | undefined;
	/** The server's snapshot of the form. */
	readonly server?: FormStateSnapshot;
	/** The reader of the derivations' held results for a server render, for a form that lists derivations. */
	readonly derived?: (id: string) => DerivedResult | undefined;
}

/**
 * The state a render starts from: on the server, that of a container built for the render, with its server snapshot; on
 * the client, the application's `snapshot` as it is.
 *
 * @remarks
 * A container is built only on the server (`isServer`, since Radiant's light-DOM shim defines `document` there): a client
 * render builds its container in `se-form-instance` and reads the serialized payload once, so it makes none here. The
 * server builds one container per render, from `snapshot` when there is one, and takes its row ids for the arrays and its
 * snapshot for the payload.
 *
 * A form that lists derivations builds a runtime, never mounted, and takes its container: its snapshot holds the values a
 * bound default gives, and the runtime answers as the React renderer's first render reads, where a synchronous derivation
 * is ready over the start values, an asynchronous one is `idle` with reason `unmounted`, and nothing is requested.
 */
function renderStateOf(
	config: NormalizedFormConfig,
	engine: CoreFormEngine,
	defaultValues: Record<string, unknown> | undefined,
	startValues: Record<string, unknown>,
	snapshot: FormStateHydration | undefined,
	serverErrors: FormStateErrorsInput | undefined,
): RenderState {
	if (!isServer) return { hydration: snapshot };
	const runtime = config.derivations?.length
		? createFormRuntime({
				engine,
				config,
				defaults: defaultValues,
				snapshot,
				serverErrors,
				host: { focus: () => undefined },
			})
		: undefined;
	const container =
		runtime?.container ??
		createFormStateContainer({
			config,
			registry: engine.validations,
			defaults: startValues,
			snapshot,
			serverErrors,
		});
	const server = container.getServerSnapshot();
	return { hydration: toHydration(server), server, derived: runtime?.getDerived };
}

/**
 * The text of each field's error in a server snapshot, as the client's `rui-form` words it: the formatter's, else the issue's own `message`.
 *
 * @remarks Only the server errors of fields: an error on the form itself has no field to print it in.
 */
function fieldErrorTexts(
	server: FormStateSnapshot | undefined,
	formatIssue: FormIssueFormatter | undefined,
): Record<string, string> | undefined {
	if (!server) return undefined;
	const texts: Record<string, string> = {};
	for (const [path, issue] of Object.entries(server.errors)) {
		if (!issue || issue.source !== 'server') continue;
		const text = issueText(issue, path, formatIssue);
		if (text) texts[path] = text;
	}
	return Object.keys(texts).length > 0 ? texts : undefined;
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
 * `defaultValues` still say what the form started from, and what `reset` restores. `serverErrors` are the errors a server
 * refused that snapshot with: on the server each field prints its own (see `FormField`), and the client's container
 * starts with them as its server errors.
 */
export function FormInstance<TValues extends FormValues = FormValues>({
	config,
	engine,
	defaultValues,
	snapshot,
	serverErrors,
	formatIssue,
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
	serverErrors?: FormStateErrorsInput;
	formatIssue?: FormIssueFormatter;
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
	const { hydration, server, derived } = renderStateOf(
		config,
		engine,
		defaultValues as Record<string, unknown> | undefined,
		initialValues,
		snapshot,
		serverErrors,
	);
	const fieldErrors = fieldErrorTexts(server, formatIssue ?? engine.getIssueFormatter());
	return renderWithDerivedReader(derived, () =>
		renderWithFieldErrors(fieldErrors, () => (
			<FormInstanceElement
				config={config}
				defaultValues={defaultValues}
				engine={engine}
				hydration={hydration}
				serverErrors={serverErrors}
				ref={(instance) => {
					if (instance)
						feedInstanceCallbacks(instance, { onSubmit, onChange, onAction, onActionResults, navigate });
				}}
			>
				<ConfiguredRuiForm
					config={config}
					layoutThemeId={engine.getLayout().id}
					action={action}
					method={method}
				>
					<RecipeRenderer
						config={config}
						engine={engine}
						recipe={getViewRecipe(engine, config)}
						initialValues={(derived && server?.values) || (snapshot?.values ?? initialValues)}
						rowIds={hydration?.rowIds}
						themeStyle={themeStyle}
					>
						{children}
					</RecipeRenderer>
				</ConfiguredRuiForm>
			</FormInstanceElement>
		)),
	);
}
