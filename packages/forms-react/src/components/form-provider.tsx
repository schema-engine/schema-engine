import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getAppearanceAttributes } from '@schema-engine/layout';
import {
	type EngineOutputMaps,
	createFormRuntime,
	defaultNavigate,
	type FormConfigView,
	type FormEngineRuntime,
	type FormRuntime,
	type FormValues,
} from '@schema-engine/forms';
import { focusStep } from '@schema-engine/forms/browser';
import { FormStateContext, type FormStateContextValue } from '../hooks/form-state/context.js';
import { createFieldRegistry, type FieldRegistry } from '../hooks/form-state/field-registry.js';
import type { FormProviderAction, FormProviderProps } from '../hooks/form-state/types.js';
import { useFormEngine } from '../hooks/use-form-context.js';

/** What a form is while its config and its engine stay the same, and what lasts longer: the registry of its controls. */
interface FormInstance {
	readonly config: object;
	readonly engine: object;
	readonly runtime: FormRuntime;
	readonly fields: FieldRegistry;
	/** The runtime this one replaced, whose form is on screen until this one is committed. */
	readonly replaced: FormRuntime | undefined;
}

/** What the instances of one provider share, besides what each is made from. */
interface FormInstanceSource<TOutputs extends EngineOutputMaps, TValues extends FormValues> extends Pick<
	FormProviderProps<TOutputs, TValues>,
	'config' | 'defaultValues' | 'snapshot'
> {
	readonly engine: FormEngineRuntime;
	readonly formElement: RefObject<HTMLFormElement | null>;
	readonly callbacks: RefObject<Pick<FormProviderProps<TOutputs, TValues>, CallbackName>>;
}

type CallbackName = 'onSubmit' | 'onChange' | 'onAction' | 'onActionResults' | 'navigate';

/**
 * Starts the form of a config and an engine, in place of `current` when there is one.
 *
 * @remarks Not in the provider, whose render scope holds the instance that is replaced: the callbacks below would keep it, and it the one before, for as long as the form lives.
 */
function startInstance<TOutputs extends EngineOutputMaps, TValues extends FormValues>(
	{ engine, config, defaultValues, snapshot, formElement, callbacks }: FormInstanceSource<TOutputs, TValues>,
	current: FormInstance | undefined,
): FormInstance {
	const runtime = createFormRuntime<FormProviderAction<TOutputs>, TValues>({
		engine,
		config,
		defaults: defaultValues,
		snapshot: current ? undefined : snapshot,
		previous: current?.runtime,
		host: {
			focus: (paths) => fields.focusFirst(paths),
			focusStep: (id) => focusStep(formElement.current, id),
		},
		onSubmit: (data, helpers) => callbacks.current.onSubmit?.(data, helpers),
		onChange: (data) => callbacks.current.onChange?.(data),
		onAction: (action, data) => callbacks.current.onAction?.(action, data),
		onActionResults: (results, trigger) => callbacks.current.onActionResults?.(results, trigger),
		navigate: (url) => (callbacks.current.navigate ?? defaultNavigate)(url),
	});
	const fields = current?.fields ?? createFieldRegistry(runtime.container);
	return { config, engine, runtime, fields, replaced: current?.runtime };
}

const subscribeNever = () => () => undefined;

/**
 * Moves the form's controls to the container of the runtime that was just committed.
 *
 * @remarks
 * A component of its own, placed before the `<form>`, because React runs the layout effects of a commit and attaches its
 * refs in tree order: the controls that stayed move first, and then a new one registers with the container it was
 * rendered from.
 */
function ConnectControls({ runtime, fields }: Pick<FormInstance, 'runtime' | 'fields'>) {
	useLayoutEffect(() => fields.connect(runtime.container), [fields, runtime]);
	return null;
}

/**
 * Creates the form's runtime, and the state container it owns, and renders the `<form>` around its children.
 *
 * @remarks
 * The runtime is one instance of the lifecycle: the container (the only form state) plus the submission, the
 * wizard steps and every action dispatch. It is created from the normalized config, the engine, the defaults
 * and the config's `validationMode`, `reValidateMode`, `navigation` and `payload`, and lives as long as the
 * identities of the config and the engine do: a new normalized config or engine starts a new runtime, whichever
 * component renders the provider, which replaces the previous one (`createFormRuntime`'s `previous`): each value
 * the user changed is kept where the new config still has its field with the same `$type`, and so is the current
 * step where its id survives; the rest starts from the new defaults, and touched marks and errors start empty.
 * `defaultValues` are read when a runtime starts. `snapshot` is read by the first one only: it is the
 * hydration of one server render, so a later runtime starts from the previous one, as Forms Radiant's does.
 *
 * The `<form>` and what is under it stay mounted, so a field that survives keeps its element. The new runtime is made
 * in the render that brings the config and is part of that render's state, so one React throws away, or repeats under
 * StrictMode, leaves the runtime on screen as it was: only a committed runtime is mounted and gets the controls. React
 * renders again before it commits when the values or the open visit changed since the render read them, as when the visitor
 * typed or moved to another field during a transition, and the new runtime then starts from there.
 *
 * The callbacks may change on every render: the runtime calls the latest. The hooks under the provider read the runtime
 * and the container with `useSyncExternalStore`.
 *
 * The form is submitted by `onSubmit` and never by a React 19 `<form action>`: React resets the uncontrolled
 * fields of a form after an action, which would erase text the container still holds. Submitting before the
 * last step of a wizard acts as Next. A native reset button is the same: the browser would put the controls back
 * to their `defaultValue` attributes behind the container, so the form handles `reset` itself, restoring the
 * defaults through the container, whose write-back updates the controls; and since a reset bumps the container's
 * `generation`, the runtime returns to the first step and an idle submission with it. The one formatter of the
 * form is `formatIssue`, else the engine's.
 */
export function FormProvider<
	TOutputs extends EngineOutputMaps = EngineOutputMaps,
	TValues extends FormValues = FormValues,
>({
	config,
	defaultValues,
	snapshot,
	children,
	onSubmit,
	onChange,
	onAction,
	onActionResults,
	navigate,
	formatIssue,
}: FormProviderProps<TOutputs, TValues>) {
	const { engine } = useFormEngine();
	const runtimeConfig: FormConfigView = config;

	const formElement = useRef<HTMLFormElement>(null);
	const callbacks = useRef({ onSubmit, onChange, onAction, onActionResults, navigate });
	useEffect(() => {
		callbacks.current = { onSubmit, onChange, onAction, onActionResults, navigate };
	}, [onSubmit, onChange, onAction, onActionResults, navigate]);

	const [held, setInstance] = useState<FormInstance>();
	let instance = held;
	if (instance?.config !== config || instance.engine !== engine) {
		// oxlint-disable-next-line react/refs -- the runtime reads the form element and the callbacks when it calls the host or the application, never during render
		instance = startInstance({ engine, config, defaultValues, snapshot, formElement, callbacks }, held);
		setInstance(instance);
	}
	const { runtime, fields, replaced } = instance;
	useSyncExternalStore(
		subscribeNever,
		() => replaced?.container.getSnapshot(),
		() => undefined,
	);
	useSyncExternalStore(
		subscribeNever,
		() => replaced && fields.openVisit(),
		() => undefined,
	);
	useEffect(() => runtime.mount(), [runtime]);
	useEffect(
		() => (formElement.current ? fields.mount(formElement.current.ownerDocument) : undefined),
		[fields, formElement],
	);

	const resolvedFormatIssue = formatIssue ?? engine.getIssueFormatter();
	const formState = useMemo<FormStateContextValue>(
		() => ({ container: runtime.container, formatIssue: resolvedFormatIssue, fields, runtime }),
		[runtime, resolvedFormatIssue, fields],
	);

	return (
		<FormStateContext.Provider value={formState}>
			<ConnectControls runtime={runtime} fields={fields} />
			<form
				ref={formElement}
				onSubmit={(event) => {
					event.preventDefault();
					void runtime.submit();
				}}
				onReset={(event) => {
					event.preventDefault();
					runtime.container.reset();
				}}
				className={runtimeConfig.className}
				style={runtimeConfig.style}
				data-se-theme={engine.getLayout().id}
				{...getAppearanceAttributes(runtimeConfig.appearance)}
				noValidate
			>
				{children}
			</form>
		</FormStateContext.Provider>
	);
}
