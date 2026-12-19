import { bindTo, customElement, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAriaBindings, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import {
	RuiNumberField,
	RuiNumberFieldDecrementButton,
	RuiNumberFieldGroup,
	RuiNumberFieldIncrementButton,
	RuiNumberFieldInput,
	RuiNumberFieldSteppers,
} from '@ecopages/radiant-ui/number-field';
import { formEngineContext, type FormMessages } from '../../components/provider.js';
import { ControlHost, registerHostControl } from '../../lib/control-host.js';
import { FieldGroup } from '../field-group.js';
import type { NumberFieldProps } from './form-number.types.js';

const NUMBER_TAG = 'se-number';

/** The selector of the control's own ARIA target: where the field paints its label, description and state. */
const ARIA_TARGET = '[data-number-field-input]';

/**
 * Renders `rui-number-field`, its steppers named by the renderer's `messages`.
 *
 * @remarks
 * The number input owns the number, as in `rui-number-field`, so the host keeps no copy: `value` reads and writes the
 * control, and what the user typed before the host upgraded, a stepper and a native reset all read back with no sync.
 * A value written before the control is rendered is held for its first render.
 *
 * `defaultValue` is the input's own `value` attribute, not only the field's seeded default: the attribute is the
 * input's step base when there is no `min`, so without it a default off the step grid (1.5 with step 1) is a native
 * `stepMismatch` that blocks submitting the untouched field, on the server and after hydration alike.
 */
@customElement(NUMBER_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': ARIA_TARGET },
})
export class SeNumber extends ControlHost<number | undefined> {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeNumber, 'name' | 'min' | 'max' | 'step' | 'disabled' | 'readOnly' | 'placeholder' | 'defaultValue'>
	>;

	/** The field's context, painted onto the `ARIA_TARGET` by `fieldAriaBindings` (see `ControlHost`). */
	@contextSelector({ context: fieldContext })
	@state
	@bindTo(fieldAriaBindings(ARIA_TARGET))
	protected field?: FieldContextValue = undefined;

	@contextSelector({ context: formEngineContext, select: (context) => context?.messages })
	@state
	protected messages?: FormMessages = undefined;

	@prop({ type: Number, defaultValue: undefined }) min: number | undefined = undefined;
	@prop({ type: Number, defaultValue: undefined }) max: number | undefined = undefined;
	@prop({ type: Number, defaultValue: undefined }) step: number | undefined = undefined;
	@prop({ type: Boolean, defaultValue: false, attribute: 'readonly' }) readOnly = false;
	@prop({ type: String, defaultValue: undefined }) placeholder: string | undefined = undefined;
	@prop({ type: Number, defaultValue: undefined }) defaultValue: number | undefined = undefined;

	/** A value written before the control was rendered. */
	private pending?: { readonly value: number | undefined };

	get value(): number | undefined {
		return this.control ? this.fromControl(this.control.value) : this.pending?.value;
	}

	/** @remarks A value the control already holds is not written again, which would clear text that is not a number. */
	set value(value: number | undefined) {
		const { control } = this;
		if (!control) this.pending = { value };
		else if (control.value !== value) control.value = value;
	}

	protected get controlTag(): string {
		return 'rui-number-field';
	}

	protected override get validitySource(): Element | null {
		return this.querySelector(ARIA_TARGET);
	}

	protected override isValueEvent(target: Element): boolean {
		return target.matches(ARIA_TARGET) && this.control?.contains(target) === true;
	}

	protected override toControl(value: number | undefined): number | undefined {
		return value;
	}

	protected override fromControl(held: unknown): number | undefined {
		return typeof held === 'number' ? held : undefined;
	}

	protected override updated(changed: ReadonlySet<string>): void {
		super.updated(changed);
		if (!this.pending || !this.control) return;
		const { value } = this.pending;
		this.pending = undefined;
		this.value = value;
	}

	protected override renderControl(): JsxRenderable {
		const { messages } = this;
		return (
			<RuiNumberField
				name={this.name}
				minValue={this.min}
				maxValue={this.max}
				step={this.step}
				disabled={this.disabled}
				prop:readOnly={this.readOnly}
				incrementAriaLabel={messages?.increment}
				decrementAriaLabel={messages?.decrement}
			>
				<RuiNumberFieldGroup>
					<RuiNumberFieldInput placeholder={this.placeholder} value={this.defaultValue} />
					<RuiNumberFieldSteppers>
						<RuiNumberFieldDecrementButton aria={{ label: messages?.decrement }} />
						<RuiNumberFieldIncrementButton aria={{ label: messages?.increment }} />
					</RuiNumberFieldSteppers>
				</RuiNumberFieldGroup>
			</RuiNumberField>
		);
	}
}

registerHostControl(NUMBER_TAG, { mode: 'wraps' });

export function FormNumber(config: NumberFieldProps) {
	return (
		<FieldGroup config={config}>
			<SeNumber
				name={config.name}
				min={config.min}
				max={config.max}
				step={config.step}
				disabled={config.disabled}
				readOnly={Boolean(config.readOnly)}
				placeholder={config.placeholder}
				defaultValue={typeof config.defaultValue === 'number' ? config.defaultValue : undefined}
			/>
		</FieldGroup>
	);
}

declare global {
	interface HTMLElementTagNameMap {
		[NUMBER_TAG]: SeNumber;
	}
}
