import { getAppearanceAttributes, type AppearanceSelection, type ElementGridConfig } from '@schema-engine/layout';
import { RuiFieldElement, type RuiFieldProps } from '@ecopages/radiant-ui/field';
import { createEventListenerController } from '@ecopages/radiant-ui/controllers';
import {
	findFieldControl,
	formContext,
	readControlName,
	readControlValue,
	RUI_CONTROL_CONNECT_EVENT,
	writeControlValue,
} from '@ecopages/radiant-ui/form';
import type { JSX_PROPS, JsxCustomElementAttributes } from '@ecopages/jsx';
import { mergeFieldGridHost } from '../hooks/grid-styles.js';
import { bindTo, customElement, onEvent, onUpdated, prop, RadiantElement, state } from '@ecopages/radiant';
import { onContextUpdate } from '@ecopages/radiant/context';
import { selectFieldState, selectValue, type FormStateContainer } from '@schema-engine/forms/state-container';
import { formInstanceContext, type FormInstanceContextValue } from '../contexts/form-instance-context.js';
import { peekRenderScope } from '../contexts/form-engine-owner.js';
import { formEngineContext } from '../components/provider.js';
import { isOwnInput, ownInputs } from '../lib/own-inputs.js';
import { followWhileConnected } from '../lib/follow-while-connected.js';

/** The roles `aria-readonly` applies to, of the parts a read-only field marks. */
const READ_ONLY_ROLES = new Set(['checkbox', 'combobox', 'listbox', 'radiogroup', 'slider', 'spinbutton', 'switch']);

const RADIO_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** A native input whose press changes what it holds: a checkbox or a switch toggles, a radio checks, a file input opens its chooser. */
function isPressToChange(target: Element): boolean {
	return target instanceof HTMLInputElement && ['checkbox', 'radio', 'file'].includes(target.type);
}

/**
 * The parts of a control that say it is read-only: its declared ARIA target, when its role takes `aria-readonly`, and every checkbox of its own.
 *
 * @remarks A built-in text control carries its native `readonly`, so it is not looked for; a host whose declared target is an input has it marked. A checkbox group's own target is a `group`, which `aria-readonly` does not apply to, so its checkboxes say it.
 */
function readOnlyTargets(control: HTMLElement): HTMLElement[] {
	const selector = control.getAttribute('data-rui-aria-target');
	const declared = selector ? control.querySelector<HTMLElement>(selector) : null;
	const boxes = ownInputs(control).filter((input) => input.type === 'checkbox');
	return [declared, ...boxes].filter(
		(part): part is HTMLElement =>
			part !== null && (part.localName === 'input' || READ_ONLY_ROLES.has(part.getAttribute('role') ?? '')),
	);
}

/** RuiField's registration and presentation, restoring the required state and defaults. */
@customElement('se-field')
export class FormFieldElement extends RuiFieldElement {
	declare readonly [JSX_PROPS]?: RuiFieldProps & { authoredRequiredText?: string };

	private container?: FormStateContainer;

	private readonly followContainer = followWhileConnected<FormStateContainer>(this, (container) => {
		this.releaseServerError();
		const stop = container.subscribe(() => this.applyConstraint());
		this.applyConstraint();
		return stop;
	});

	/** Whether each control carries a `disabled` of its own, which the form's state does not hold. */
	private readonly ownDisabled = new WeakMap<HTMLElement, boolean>();

	/** The parts this field marked `aria-readonly`, so turning `readOnly` off clears only its own marks. */
	private readonly paintedReadOnly = new WeakSet<Element>();

	private sawControl = false;

	/** Whether the renderer disables the field whatever the form says: the config's `ownDisabled`. */
	@prop({ type: Boolean, attribute: 'data-se-own-disabled' }) declaredDisabled = false;

	/**
	 * Whether the config authors the field required. `required` follows it and the constraints around the field,
	 * so this keeps what the config said.
	 */
	@prop({ type: Boolean, attribute: 'data-se-required' }) authoredRequired = false;

	/**
	 * The `requiredText` given to {@link FormField}. `requiredText` follows it and the renderer's `messages.required`,
	 * so this keeps what the author said.
	 *
	 * @remarks Its attribute is outside the `data-se-*` names, which appearance axes write, so it reserves no axis name.
	 */
	@prop({ type: String, attribute: 'data-authored-required-text', defaultValue: undefined })
	authoredRequiredText?: string;

	/** The `required` of the renderer's `messages`. */
	private requiredMessage?: string;

	/**
	 * Whether the user cannot change the field's value: the config's `readOnly`.
	 *
	 * @remarks
	 * Every control of the field keeps its value while it stays focusable, submitted and validated, which `disabled`
	 * would not do. The field ignores what would change it, in the capture phase so it runs before the control's own
	 * handlers ({@link guardReadOnly}), and marks the control `aria-readonly` ({@link readOnlyTargets}). A text control
	 * also takes its native `readonly` from its element. Code still writes the value (a default, `setValue`, a reset).
	 */
	@prop({ type: Boolean, attribute: 'data-se-read-only' }) readOnly = false;

	/**
	 * Whether the required marker is shown.
	 *
	 * @remarks
	 * Paints the marker `FieldGroup` renders, server-rendered or not, so the hydrated markup is reused.
	 */
	@state
	@bindTo({ selector: '[data-se-required-marker]', bool: 'hidden', invert: true })
	private requiredShown = false;

	constructor() {
		super();
		createEventListenerController(this, {
			getTarget: () => this,
			type: ['click', 'keydown', 'beforeinput', 'input', 'change'],
			options: { capture: true },
			listener: (event) => this.guardReadOnly(event),
		});
	}

	/** A parent connects before its children, so what a server printed is put back before they read it. */
	override connectedCallback(): void {
		if (this.hasAttribute('data-radiant-ssr')) this.restorePrintedChoices();
		super.connectedCallback();
	}

	protected override onConnected(): void {
		this.showRequired(this.authoredRequired);
		super.onConnected();
		this.applyConstraint();
	}

	@onUpdated(['authoredRequired', 'declaredDisabled', 'readOnly'])
	onAuthoredRequired(): void {
		this.applyConstraint();
	}

	@onContextUpdate({
		context: formEngineContext,
		select: (context) => context?.messages?.required,
		requestUpdate: false,
	})
	onRequiredMessage(message: string | undefined): void {
		this.requiredMessage = message;
		this.applyRequiredText();
	}

	/**
	 * Sets the hidden text that says a required group is required: the author's, else the renderer's, else none, which
	 * leaves RuiField's own.
	 */
	@onUpdated('authoredRequiredText')
	applyRequiredText(): void {
		this.requiredText = this.authoredRequiredText ?? this.requiredMessage;
	}

	/**
	 * Keeps a read-only field's value from the user's changes.
	 *
	 * @remarks
	 * A press on a checkbox, radio or file input is cancelled (a label press and a Space reach it as a click), and so
	 * are the arrow keys that move a radio group's choice and every edit of text (`beforeinput`: a typed or pasted
	 * query of a combobox). A control that changes some other way (a pick in a select or combobox, a dropped file)
	 * announces the change from its host: the field stops that event before the form hears it and writes the value the
	 * form holds back into the control. An input the application put in or beside the control is left to it.
	 */
	private guardReadOnly(event: Event): void {
		if (!this.readOnly) return;
		const { target } = event;
		const control = findFieldControl(this);
		if (!(target instanceof Element) || !control || !isOwnInput(control, target)) return;
		if (event.type === 'click') {
			if (isPressToChange(target)) event.preventDefault();
			return;
		}
		if (event instanceof KeyboardEvent) {
			const radio = target instanceof HTMLInputElement && target.type === 'radio';
			if (radio && RADIO_KEYS.has(event.key)) event.preventDefault();
			return;
		}
		if (event.type === 'beforeinput') {
			event.preventDefault();
			return;
		}
		if (target !== control) return;
		event.stopImmediatePropagation();
		const name = readControlName(control);
		if (this.container && name) writeControlValue(control, selectValue(this.container.getSnapshot(), name));
	}

	/**
	 * Puts the checkboxes, radios and file inputs of a server-rendered read-only field back to what the server printed.
	 *
	 * @remarks
	 * HTML has no `readonly` for a checkbox, a radio or a file input, so until the scripts load a press or a drop changes one, and Radiant UI
	 * takes an input that differs from its printed state as the visitor's change. The markup cannot refuse the press
	 * without a worse cost: a disabled input is left out of a native post, and `inert` hides the value from assistive
	 * technology. So the field undoes the press, from `connectedCallback`, before it registers its control and, where
	 * the field upgrades first, before the control reads its inputs. A control that upgraded before the field, as
	 * Radiant UI's do in an application, has taken the press as its value already: it is given the printed one with
	 * `writeControlValue`, which the form does not read as an edit, once its own update is through, as the reflection
	 * that update queued would otherwise put the press back.
	 */
	private restorePrintedChoices(): void {
		if (!this.hasAttribute('data-se-read-only')) return;
		const control = findFieldControl(this);
		if (!control) return;
		const own = ownInputs(control);
		for (const input of own) if (input.type === 'file') input.value = '';
		const inputs = own.filter((input) => input.type === 'checkbox' || input.type === 'radio');
		if (inputs.every((input) => input.checked === input.defaultChecked)) return;
		const printed = inputs.filter((input) => input.defaultChecked).map((input) => input.value);
		for (const input of inputs) input.checked = input.defaultChecked;
		if (!(control instanceof RadiantElement)) return;
		const held = readControlValue(control);
		let value: unknown = printed[0] ?? '';
		if (typeof held === 'boolean') value = printed.length > 0;
		else if (Array.isArray(held)) value = printed;
		void control.updateComplete.then(() => writeControlValue(control, value));
	}

	@onContextUpdate({
		context: formInstanceContext,
		select: (instance: FormInstanceContextValue | undefined) => instance?.runtime?.container,
		requestUpdate: false,
	})
	onContainer(container: FormStateContainer | undefined): void {
		this.container = container;
		this.followContainer(container);
	}

	/**
	 * Hands a server-printed error over to the form, once the field has a container.
	 *
	 * @remarks
	 * A server render of a refused submission prints the error with RuiField's own `error` and `invalid`, which win over
	 * the form's state, so the field would stay invalid after an edit. The container holds the same error as a server
	 * error, which the form paints from now on and an edit clears. Only an error the server render printed
	 * (`data-se-server-error`) is released: an `error` an author set stays.
	 */
	private releaseServerError(): void {
		if (!this.hasAttribute('data-se-server-error')) return;
		this.removeAttribute('data-se-server-error');
		this.error = '';
		this.invalid = false;
	}

	/** Follows a rename: the form publishes when RuiField moves the registration to the control's new name. */
	@onContextUpdate({ context: formContext, requestUpdate: false })
	onFormPublished(): void {
		this.applyConstraint();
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
	 * so the field follows it: the control is disabled when the state says so, when the control carries a
	 * `disabled` of its own ({@link ownDisabled}), or when the renderer declares one ({@link declaredDisabled}), which
	 * is the only way to tell its `disabled` from that of a constraint active when the field renders. Validating a field whose requirement changed is the state container's.
	 *
	 * RuiField watches the `name` attribute of its control and moves the registration, and the form publishes when it
	 * does, which applies the state of the new path. A control that loses its name is released from the state of its old
	 * path: it keeps only its own `disabled`, and the field shows only its authored requirement.
	 *
	 * A control is left as it is until it has a name, since only then is there a state to compare its `disabled` with:
	 * one that is being rendered can hold its `disabled` before its `name`.
	 *
	 * The render writes `disabled` for a constraint that is active when it renders, so the first control of a field
	 * carries its own `disabled` only when the state does not hold it. Any control that replaces it later was not
	 * rendered by the field, so a `disabled` it carries when the field first sees it is its own.
	 */
	private applyConstraint(): void {
		const { container } = this;
		if (!container) return;
		const control = findFieldControl(this);
		if (!control) return;
		const name = readControlName(control);
		const state = name ? selectFieldState(container.getSnapshot(), name) : undefined;
		const disabled = state?.disabled ?? false;
		if (name && !this.ownDisabled.has(control)) {
			const rendered = this.sawControl ? false : disabled || this.declaredDisabled;
			this.ownDisabled.set(control, control.hasAttribute('disabled') && !rendered);
			this.sawControl = true;
		}
		if (this.ownDisabled.has(control)) {
			control.toggleAttribute(
				'disabled',
				disabled || this.declaredDisabled || this.ownDisabled.get(control) === true,
			);
		}
		this.showRequired((state?.required ?? false) || this.authoredRequired);
		for (const part of readOnlyTargets(control)) {
			if (this.readOnly) {
				part.setAttribute('aria-readonly', 'true');
				this.paintedReadOnly.add(part);
			} else if (this.paintedReadOnly.delete(part)) {
				part.removeAttribute('aria-readonly');
			}
		}
	}

	/** What the field announces (`aria-required`) and the label marker shows; neither validates anything. */
	private showRequired(required: boolean): void {
		this.requiredShown = required;
		this.required = required;
	}
}

/**
 * @remarks
 * `required` is the config's own requirement, as a field label shows it. It reaches the field as an
 * attribute and as the field's presentational `required`, so a server-rendered field has `aria-required` and a hydrated one restores it.
 * Validation is not here: the form's state container runs the engine rules.
 *
 * A server render of a refused submission (`FormRenderer`'s `serverErrors`) gives the field its error as `rui-field`'s
 * own `error` and `invalid`, which print the message in the error region and mark the control invalid before any script
 * runs, and marks it `data-se-server-error` so the field hands it to the form's container once it has one. A field
 * that supplies its own `error` or `invalid` keeps its own presentation.
 *
 * Give `requiredText` through `FormField`: set directly on the element it is replaced, as `required` is.
 */
export function FormField({
	children,
	required,
	requiredText,
	readOnly,
	ownDisabled,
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
	readOnly?: boolean;
	ownDisabled?: boolean;
	grid?: ElementGridConfig;
	style?: Record<string, string | number | undefined>;
}) {
	const fieldHost = mergeFieldGridHost(grid, style);
	const serverError =
		props.error === undefined && props.invalid === undefined ? peekRenderScope().fieldError : undefined;

	return (
		<FormFieldElement
			{...(serverError === undefined ? {} : { error: serverError, invalid: true, 'data-se-server-error': '' })}
			{...props}
			classes={['se-form-field', fieldHost.className, className]}
			data-se-theme={fieldHost.themeId}
			style={fieldHost.style}
			{...getAppearanceAttributes(appearance)}
			required={required}
			data-se-required={required ? '' : undefined}
			authoredRequiredText={requiredText}
			data-se-read-only={readOnly ? '' : undefined}
			data-se-own-disabled={ownDisabled ? '' : undefined}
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
