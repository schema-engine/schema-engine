import { useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import type { ChangeEvent, CSSProperties } from 'react';
import { mergeControlProps, createDefaultValidationRegistry, type ValidationRegistry } from '@schema-engine/forms';
import { issueText, selectFieldState, selectValue } from '@schema-engine/forms/state-container';
import { getGridItemVariables } from '@schema-engine/layout';
import { isElementRequired } from '../is-element-required.js';
import { useOptionalFormEngine } from '../use-form-context.js';
import { logger } from '../../lib/logger.js';
import { useContainerSelector, useFormStateContext } from './context.js';
import type { FieldVisitListener } from './field-registry.js';
import { useFieldFocus, useFieldVisitListener } from './use-field-focus.js';
import type {
	ControlledFormField,
	ControlledFormFieldOptions,
	FormField,
	FormFieldConfig,
	FormFieldOptions,
	FormFieldStatus,
} from './types.js';

let fallbackValidationRegistry: ValidationRegistry | undefined;

/**
 * The built-in validation registry a field uses when it renders outside a form engine.
 *
 * @remarks
 * Built on first use and shared. A registry is read-only, and building one checks every built-in
 * rule's schema, so a field should not build its own on each mount.
 */
function getFallbackValidationRegistry(): ValidationRegistry {
	fallbackValidationRegistry ??= createDefaultValidationRegistry();
	return fallbackValidationRegistry;
}

/** The state of the field at `path`, with its texts formatted. */
function useFieldStatus(path: string): FormFieldStatus {
	const { formatIssue } = useFormStateContext();
	const { error, warning, invalid, isTouched, isDirty, isValidating } = useContainerSelector((snapshot) =>
		selectFieldState(snapshot, path),
	);
	return {
		error: error && issueText(error, path, formatIssue),
		warning: warning && issueText(warning, path, formatIssue),
		issue: error,
		invalid,
		isTouched,
		isDirty,
		isValidating,
	};
}

const noValue = () => undefined;

/**
 * The value of the field at `path` when the component renders it, and nothing when it does not.
 *
 * @remarks
 * The hook is called in both modes with a selector that always answers `undefined`, so an uncontrolled field
 * subscribes to the container and is never told a value changed: a keystroke renders nothing.
 */
function useControlledValue(path: string, controlled: boolean): unknown {
	return useContainerSelector(controlled ? (snapshot) => selectValue(snapshot, path) : noValue);
}

const subscribeNever = () => () => undefined;

/**
 * The value an uncontrolled control starts with, frozen when the field mounts.
 *
 * @remarks
 * While the form hydrates it reads the container's server snapshot, so the control renders the markup the
 * server sent. It never follows the container afterwards: the control owns its text, and the registry writes
 * the container's changes back into it, those of a new container included.
 */
function useDefaultValue(path: string): unknown {
	const { container } = useFormStateContext();
	const first = useSyncExternalStore(
		subscribeNever,
		() => selectValue(container.getSnapshot(), path),
		() => selectValue(container.getServerSnapshot(), path),
	);
	return useState(first)[0];
}

/**
 * The `ref` of the field's controls.
 *
 * @remarks
 * Relies on React 19, where a ref callback returns its own cleanup: the registry's disposer runs when the
 * control detaches or the path changes, and the callback is never called with `null`.
 */
function useFieldRef(
	path: string,
	controlled: boolean,
	rendered: unknown,
	options: unknown,
	listener: FieldVisitListener,
) {
	const { fields } = useFormStateContext();
	/** Frozen as `rendered` is: a list that changes must not register the control again, which would settle it. */
	const [first] = useState(options);
	return useCallback(
		(element: HTMLElement | null) =>
			element
				? fields.register(
						path,
						element,
						controlled ? { mode: 'controlled' } : { mode: 'uncontrolled', rendered, options: first },
						listener,
					)
				: undefined,
		[fields, path, controlled, rendered, first, listener],
	);
}

/**
 * Reports what the browser says about the field's native control after each render, and warns in development
 * when an uncontrolled field has none.
 *
 * @remarks
 * A control's verdict changes with its constraint attributes (`required`, `min`, `disabled`) and, in controlled
 * mode, with the value the component renders. Both reach the control through a render of this field, so
 * reading after every render keeps the fact current. The container ignores a fact it already holds, so a
 * render that changed nothing costs a read.
 */
function useNativeBinding(path: string, controlled: boolean, bound: boolean): void {
	const { fields } = useFormStateContext();
	useEffect(() => {
		if (bound) fields.reportNative(path);
	});
	useEffect(() => {
		if (!bound || controlled || process.env.NODE_ENV === 'production') return;
		const { registered, native } = fields.inspect(path);
		if (registered && !native) {
			logger.warn(
				`The field "${path}" is uncontrolled but its ref is not on an input, select or textarea. Use useFormField(config, { controlled: true }) for a component that takes value and onChange.`,
			);
		}
	}, [fields, path, controlled, bound]);
}

/**
 * The write of a controlled field: puts the value in the container, reads the control's native validity when the value
 * stayed the same, and answers whether the container's value changed.
 *
 * @remarks
 * A change of value renders the field, and the read after that render ({@link useNativeBinding}) sees the control
 * once the component has rendered the new value: React Aria sets its custom validity in an effect of that render,
 * so a read in the handler would bind the validity of the earlier value to the new one. A change that keeps the
 * value, such as the text of a date that is not complete yet, renders nothing, so it is read here, as the native
 * path reads every change; the control already says what it thinks of the text the user typed.
 */
function useControlledChange(path: string): (next: unknown) => boolean {
	const { container, fields } = useFormStateContext();
	return useCallback(
		(next: unknown) => {
			const before = selectValue(container.getSnapshot(), path);
			container.setValue(path, next);
			const changed = !Object.is(selectValue(container.getSnapshot(), path), before);
			if (!changed) fields.reportNative(path);
			return changed;
		},
		[container, fields, path],
	);
}

/**
 * The `onChange` of a controlled field: one handler that writes the value and then tells the field's `onChange`
 * option. It does neither while the field is `readOnly` or `disabled`.
 *
 * @remarks
 * A list the container keeps as it was is not told to the option: a control may report a change it did not make, such as
 * a key that removes a chip whose choice cannot be unchosen.
 */
function useUserChange<TValue>(
	path: string,
	config: FormFieldConfig | undefined,
	onChange: ((value: TValue) => void) | undefined,
): (value: TValue) => void {
	const write = useControlledChange(path);
	const locked = config?.readOnly === true || Boolean(config?.disabled);
	return useCallback(
		(next: TValue) => {
			if (locked) return;
			const changed = write(next);
			if (changed || !Array.isArray(next)) onChange?.(next);
		},
		[write, locked, onChange],
	);
}

/**
 * Whether a field is required: the field's own rules say so, or a `require` constraint of it or of a container around it holds.
 *
 * @remarks The constraint part is the container's (`selectFieldState`), so it agrees with show and hide. With no config it is not required.
 */
function useFieldRequired(config: FormFieldConfig | undefined): boolean {
	const { required: constraintRequired } = useContainerSelector((snapshot) =>
		selectFieldState(snapshot, config?.name ?? ''),
	);
	const engineContext = useOptionalFormEngine();
	const registry = useMemo(
		() => engineContext?.engine.validations ?? getFallbackValidationRegistry(),
		[engineContext],
	);
	return constraintRequired || (config !== undefined && isElementRequired(config, registry));
}

/**
 * Binds a widget to a field of the form.
 *
 * @remarks
 * Given the config of an element it is everything a registry widget needs: the field's state (`error`,
 * `warning`, `issue`, `invalid` and the flags), its `required` evaluated against the element's constraints,
 * and the props of its control, label, description and error (`fieldProps`, `labelProps`, `descriptionProps`,
 * `errorProps`, `containerStyles`). The control's `aria-describedby` names the ids in `descriptionProps` and `errorProps`,
 * so the widget gives them to the elements that show those texts and the control is described by both.
 * The ids of all of them start from `fieldProps.id`: the config's `id`, which `FormElement` generates for a field that
 * leaves it out, so every call for one field agrees and no two fields share an id. A group is not a field: without an
 * `id` of its own, as for a config used outside `FormElement`, each call gives it another one, so a group calls the hook
 * once. A later config may bring the `id`; the ids then change together and the control stays.
 * Given a path (a field, an array, or `FORM_ROOT` for the form itself) it is the state and formatted texts
 * of that path alone; `useWatch` reads values.
 *
 * A `readOnly` config keeps the value as it is while the field stays focusable, submitted and validated:
 * `fieldProps` carries `readOnly` and `aria-readonly`. A controlled field's `onChange` ignores every write while the
 * config is `readOnly` or `disabled`, so a control with no such state of its own (a select, a checkbox, a slider)
 * keeps showing the value, and a widget checks neither. Code still changes it (`setValue`, a reset). The `onChange`
 * option is not called for a list the field already holds, though it is for a single value the field already holds.
 *
 * By default the control keeps its own value (`defaultValue`, `fieldProps.onChange`) and the field
 * re-renders only when its error, warning or flags change, never for a keystroke. A component that takes only
 * `value` and `onChange` props passes `{ controlled: true }` and re-renders with its value. In both modes
 * `fieldProps.ref` also reports what the browser says about a native control (`validity`) as the native
 * facts of the container, and focuses it for `setFocus` and a failed submit.
 *
 * `focusProps` is the field's focus and blur: spread them on the element that holds the field's controls, once
 * per field. They report one focus and one blur per visit, so a move between two controls of the field, or into a
 * popup it renders, is neither, and a field validates on blur when the user leaves it.
 */
export function useFormField(path: string): FormFieldStatus;
export function useFormField<TValue = unknown>(
	config: FormFieldConfig,
	options: ControlledFormFieldOptions<TValue>,
): ControlledFormField<TValue>;
export function useFormField(config: FormFieldConfig, options?: FormFieldOptions & { controlled?: false }): FormField;
export function useFormField<TValue>(
	target: string | FormFieldConfig,
	options?: FormFieldOptions & { onChange?: (value: TValue) => void },
): FormFieldStatus | FormField | ControlledFormField<TValue> {
	const config = typeof target === 'string' ? undefined : target;
	const path = typeof target === 'string' ? target : target.name;
	if (path === undefined || (config && !path)) {
		throw new Error(`Field configuration is missing required "name" property. Config: ${JSON.stringify(config)}`);
	}
	const controlled = options?.controlled === true;
	const generatedId = useId();
	const { fields } = useFormStateContext();
	const listener = useFieldVisitListener({
		onFocus: options?.onFocus,
		onBlur: options?.onBlur,
		focus: options?.focus,
	});
	const focusProps = useFieldFocus(path, listener);
	const status = useFieldStatus(path);
	const required = useFieldRequired(config);
	const value = useControlledValue(path, controlled);
	const defaultValue = useDefaultValue(path);
	useNativeBinding(path, controlled, config !== undefined);

	/** A choice element's list, which a config that is one carries beyond what {@link FormFieldConfig} names. */
	const choices = config && 'options' in config ? config.options : undefined;
	const ref = useFieldRef(path, controlled, defaultValue, choices, listener);
	const onNativeChange = useCallback(
		(event: ChangeEvent<HTMLElement>) => fields.change(path, event.currentTarget, choices),
		[fields, path, choices],
	);
	const onUserChange = useUserChange(path, config, options?.onChange);
	if (!config) return status;

	const id = config.id || generatedId;
	const disabled = Boolean(config.disabled);
	const readOnly = config.readOnly === true;
	const descriptionProps = config.description ? { id: `${id}-description` } : null;
	const errorProps = status.error ? { id: `${id}-error`, role: 'alert' as const } : null;
	const describedBy = [descriptionProps?.id, errorProps?.id].filter(Boolean).join(' ');
	const control = mergeControlProps(
		{
			id,
			name: path,
			required,
			disabled,
			readOnly: config.readOnly,
			...(readOnly ? { 'aria-readonly': true as const } : {}),
			ref,
			'aria-invalid': status.invalid,
			'aria-describedby': describedBy || undefined,
		},
		config.htmlAttributes,
	);
	const element = {
		...status,
		focusProps,
		required,
		disabled,
		labelProps: { htmlFor: id },
		descriptionProps,
		errorProps,
		containerStyles: { ...getGridItemVariables(config.grid), ...config.style } satisfies CSSProperties,
	};
	if (controlled) {
		return { ...element, value, onChange: onUserChange, fieldProps: control };
	}
	return { ...element, defaultValue, fieldProps: { ...control, onChange: onNativeChange } };
}
