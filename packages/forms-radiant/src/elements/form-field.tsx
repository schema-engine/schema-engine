import {
	GRID_ITEM_CLASS,
	getAppearanceAttributes,
	type AppearanceSelection,
	type ElementGridConfig,
} from '@schema-engine/layout';
import { RuiFieldElement, type RuiFieldProps } from '@ecopages/radiant-ui/field';
import { findFieldControl, RUI_CONTROL_CONNECT_EVENT } from '@ecopages/radiant-ui/form';
import type { JsxCustomElementAttributes } from '@ecopages/jsx';
import { mergeFieldGridHost } from '../hooks/grid-styles.js';
import { bindTo, customElement, onEvent, onUpdated, prop, state } from '@ecopages/radiant';
import { onContextUpdate } from '@ecopages/radiant/context';
import { selectFieldState, type FormStateContainer } from '@schema-engine/forms/state-container';
import { formInstanceContext, type FormInstanceContextValue } from '../contexts/form-instance-context.js';

/**
 * The name a control carries, which is its path: its `name` property, then its `name` attribute.
 *
 * @remarks
 * The same rule as Radiant UI's `readControlName`, which the field registers the control under but
 * `@ecopages/radiant-ui/form` does not export yet.
 */
function controlName(control: HTMLElement): string {
	const own = Reflect.get(control, 'name');
	return ((typeof own === 'string' && own) || control.getAttribute('name') || '').trim();
}

/** RuiField's registration and presentation, restoring the required state and defaults. */
@customElement('se-field')
export class FormFieldElement extends RuiFieldElement {
	private container?: FormStateContainer;
	private stopObserving?: () => void;
	private renames?: MutationObserver;
	private watched: HTMLElement | null = null;

	/** The controls this field disabled for a constraint, which is what it takes back and nothing a control authored. */
	private readonly constrainedDisabled = new WeakSet<HTMLElement>();

	/**
	 * Whether the config authors the field required. `required` follows it and the constraints around the field,
	 * so this keeps what the config said.
	 */
	@prop({ type: Boolean, attribute: 'data-se-required' }) authoredRequired = false;

	/**
	 * Whether the required marker is shown.
	 *
	 * @remarks
	 * Paints the marker `FieldGroup` renders, server-rendered or not, so the hydrated markup is reused.
	 */
	@state
	@bindTo({ selector: '[data-se-required-marker]', bool: 'hidden', invert: true })
	private requiredShown = false;

	protected override onConnected(): void {
		this.hydrateDefaultValue();
		this.showRequired(this.authoredRequired);
		super.onConnected();
		this.applyConstraint();
	}

	@onUpdated(['authoredRequired'])
	onAuthoredRequired(): void {
		this.applyConstraint();
	}

	@onContextUpdate({
		context: formInstanceContext,
		select: (instance: FormInstanceContextValue | undefined) => instance?.runtime?.container,
		requestUpdate: false,
	})
	onContainer(container: FormStateContainer | undefined): void {
		if (container === this.container) return;
		this.stopObserving?.();
		this.stopObserving = undefined;
		this.container = container;
		if (container) this.stopObserving = container.subscribe(() => this.applyConstraint());
		this.applyConstraint();
	}

	override disconnectedCallback(): void {
		this.renames?.disconnect();
		this.watched = null;
		this.stopObserving?.();
		this.stopObserving = undefined;
		this.container = undefined;
		super.disconnectedCallback();
	}

	@onEvent({ selector: '*', type: RUI_CONTROL_CONNECT_EVENT })
	onControlAnnounced(): void {
		this.applyConstraint();
	}

	/**
	 * Applies what the form's constraints say about this field: the container's state at its path.
	 *
	 * @remarks
	 * The path is the name its control carries, and `disabled` is written on that control, because Radiant UI's field
	 * names and disables nothing itself. The state already has the authored `disabled` of the field and of the
	 * containers around it, and the `require` and `disable` constraints of those containers, folded in by the engine,
	 * so the field only follows it. A field the state never disabled keeps what render gave it, and one it released
	 * goes back to enabled. The attribute is the channel, so a control that has not upgraded yet reads it when it does.
	 * Validating a field whose requirement changed is the state container's.
	 *
	 * A rename announces nothing, so the field watches the `name` attribute of its control and applies the state of
	 * the new path. What the field disabled is kept per control, so a control that replaces another keeps its own
	 * authored `disabled`.
	 */
	private applyConstraint(): void {
		const { container } = this;
		if (!container) return;
		const control = findFieldControl(this);
		const name = control ? controlName(control) : '';
		this.watchName(control);
		if (!control || !name) return;
		const { disabled, required } = selectFieldState(container.getSnapshot(), name);
		if (disabled || this.constrainedDisabled.has(control)) control.toggleAttribute('disabled', disabled);
		if (disabled) this.constrainedDisabled.add(control);
		else this.constrainedDisabled.delete(control);
		this.showRequired(required || this.authoredRequired);
	}

	private watchName(control: HTMLElement | null): void {
		if (control === this.watched) return;
		this.renames ??= new MutationObserver(() => this.applyConstraint());
		this.renames.disconnect();
		this.watched = control;
		if (control) this.renames.observe(control, { attributes: true, attributeFilter: ['name'] });
	}

	/** What the field announces (`aria-required`) and the label marker shows; neither validates anything. */
	private showRequired(required: boolean): void {
		this.requiredShown = required;
		this.required = required;
	}

	/**
	 * @remarks
	 * RuiField prefers its object prop over the JSON attribute. Radiant exposes an
	 * absent object prop as `null` during hydration, so decode the attribute first
	 * to prevent null from erasing a server-rendered field default.
	 */
	private hydrateDefaultValue(): void {
		if (this.defaultValue !== null) return;

		const raw = this.defaultValueData ?? this.getAttribute('data-default-value');
		if (!raw) {
			this.defaultValue = undefined;
			return;
		}

		try {
			this.defaultValue = JSON.parse(raw) as unknown;
		} catch {
			this.defaultValue = undefined;
		}
	}
}

/**
 * @remarks
 * `required` is the config's own requirement, as a field label shows it. It reaches the field as an
 * attribute and as the field's presentational `required`, so a server-rendered field has `aria-required` and a hydrated one restores it.
 * Validation is not here: the form's state container runs the engine rules.
 */
export function FormField({
	children,
	required,
	defaultValue,
	defaultValueData,
	class: className,
	grid,
	style,
	appearance,
	...props
}: Omit<JsxCustomElementAttributes<FormFieldElement, RuiFieldProps>, 'rules' | 'required'> & {
	appearance?: AppearanceSelection;
	required?: boolean;
	grid?: ElementGridConfig;
	style?: Record<string, string | number | undefined>;
}) {
	const fieldHost = mergeFieldGridHost(grid, style);

	return (
		<FormFieldElement
			{...props}
			classes={['se-form-field', GRID_ITEM_CLASS, className]}
			data-se-theme={fieldHost.themeId}
			style={fieldHost.style}
			{...getAppearanceAttributes(appearance)}
			required={required}
			data-se-required={required ? '' : undefined}
			defaultValue={defaultValue}
			data={{
				defaultValue:
					defaultValueData ?? (defaultValue !== undefined ? JSON.stringify(defaultValue) : undefined),
			}}
		>
			<div class="rui-field" data-ref="field">
				{children}
			</div>
		</FormFieldElement>
	);
}
