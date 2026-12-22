import { FormField } from './form-field.js';
import type { JsxRenderable } from '@ecopages/jsx';
import { RuiFieldDescription, RuiFieldError } from '@ecopages/radiant-ui/field';
import { RuiLabel } from '@ecopages/radiant-ui/label';
import { isFieldRequired } from '@schema-engine/forms';
import { type AppearanceSelection, type ElementGridConfig } from '@schema-engine/layout';
import { isRenderedRequired } from '../lib/field-rules.js';
import type { RendererDisabled } from './renderer-disabled.types.js';

/**
 * The part of an element's config that {@link FieldGroup} reads: what every element's render receives.
 *
 * @remarks
 * `required` is the render overlay: a `require` constraint, a fieldset or the element's own rule marks the
 * config required without adding a rule. A config with other keys satisfies it as it is.
 */
export interface FieldGroupConfig extends RendererDisabled {
	name: string;
	id?: string;
	label?: string;
	description?: string;
	rules?: ReadonlyArray<{ readonly $type: string }>;
	required?: boolean;
	grid?: ElementGridConfig;
	appearance?: AppearanceSelection;
	className?: string;
	style?: Record<string, string | number | undefined>;
	defaultValue?: unknown;
	disabled?: boolean;
	readOnly?: boolean;
}

export interface FieldGroupProps {
	/** The element config its render receives: name, id, label, description, rules, the required overlay, grid, appearance, className, style, defaultValue, disabled, ownDisabled, readOnly. */
	config: FieldGroupConfig;
	/** `before` (default), `after` (a switch) or `none` (a control that renders its own label, the checkbox). */
	labelPlacement?: 'before' | 'after' | 'none';
	/**
	 * Whether the label points at `config.id` (default `true`); `false` for a control that is not one labelable element: a
	 * group (the radio and checkbox groups) or the select, whose trigger is a `div`. `rui-field` names those with
	 * `aria-labelledby` and focuses them on a label press.
	 */
	labelFor?: boolean;
	/**
	 * The default the field seeds, when it is not `config.defaultValue` as it is (the drop zone's `[]`).
	 *
	 * @remarks
	 * It overrides `config.defaultValue` by key presence, not by value: passing `defaultValue: undefined` means the
	 * field has no default, even when the config has one. Leave the key out to use the config's.
	 */
	defaultValue?: unknown;
	children: JsxRenderable;
}

/**
 * Whether an element's label shows the required marker: the config's own `required` rule or the render overlay.
 *
 * @remarks
 * The one place the requirement is decided, so {@link FieldGroup} and a control that prints its own marker
 * (the checkbox) cannot drift. A constraint can add a requirement through the overlay but never lift an authored
 * rule, which is what `se-field` applies live.
 */
export function fieldRequired(config: Pick<FieldGroupConfig, 'rules' | 'required'>): boolean {
	return isFieldRequired(config.rules) || isRenderedRequired(config);
}

/**
 * The required marker every field label carries.
 *
 * @remarks
 * `se-field` shows and hides it through `data-se-required-marker`, so every
 * element prints it with this component, hidden until the field is required.
 */
export function RequiredMarker({ required = false }: { required?: boolean }) {
	return (
		<span data-se-required-marker hidden={!required}>
			{' *'}
		</span>
	);
}

/**
 * Label, required marker, description and error around one control, inside the field host.
 *
 * @remarks
 * Defaults use the JSON string channel because Radiant UI's Object-typed
 * defaultValue prop rejects serialized scalars during attribute adoption.
 *
 * The label falls back to `config.name`, hidden visually while it stays the control's accessible name, when
 * the config has none. The marker follows {@link fieldRequired}, and the field announces `aria-required` for the
 * authored rule on a control whose role takes it, which a constraint can still change live.
 */
export function FieldGroup(props: FieldGroupProps) {
	const { config, labelPlacement = 'before', labelFor = true, children } = props;
	const defaultValue = 'defaultValue' in props ? props.defaultValue : config.defaultValue;
	const authoredRequired = isFieldRequired(config.rules);

	const labelElement =
		labelPlacement === 'none' ? null : (
			<RuiLabel
				htmlFor={labelFor ? config.id : undefined}
				class={config.label ? undefined : 'se-visually-hidden'}
			>
				{config.label || config.name}
				<RequiredMarker required={fieldRequired(config)} />
			</RuiLabel>
		);

	return (
		<FormField
			required={authoredRequired}
			readOnly={config.readOnly}
			ownDisabled={config.ownDisabled}
			defaultValueData={defaultValue !== undefined ? JSON.stringify(defaultValue) : undefined}
			class={config.className}
			grid={config.grid}
			style={config.style}
			appearance={config.appearance}
		>
			{labelPlacement === 'after' ? null : labelElement}
			{children}
			{labelPlacement === 'after' ? labelElement : null}
			{config.description ? <RuiFieldDescription>{config.description}</RuiFieldDescription> : null}
			<RuiFieldError />
		</FormField>
	);
}
