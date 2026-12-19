import { announceControlConnect } from '@ecopages/radiant-ui/form';
import './form-input-otp.css';
import { customElement, onUpdated, prop, state, refAll } from '@ecopages/radiant';
import { FormAssociatedElement, type FormValue } from '@ecopages/radiant/form-associated-element';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { emitControlChange, emitControlCommit } from '../../lib/field-control.js';
import { registerHostControl } from '../../lib/control-host.js';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAria, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { INPUT_OTP_TAG } from './form-input-otp.view.js';
import { formEngineContext } from '../../components/provider.js';
import { fillMessage } from '../../lib/fill-message.js';

function sanitizeChar(value: string, allowedCharacters: 'numeric' | 'alphanumeric') {
	const char = value.slice(-1);
	if (allowedCharacters === 'numeric') {
		return /^\d$/.test(char) ? char : '';
	}
	return /^[a-zA-Z0-9]$/.test(char) ? char : '';
}

/**
 * @remarks
 * The characters live in `slots`, one entry per slot, so filling or clearing a
 * slot never moves another. `value` is the slots joined, so an incomplete code
 * is a shorter string that a length rule rejects. Writing a value that equals
 * the current one is a no-op, which keeps a store echo from re-spreading a code
 * with gaps from the first slot.
 *
 * The field's label names the group (`aria-labelledby` on the fieldset, which a screen reader announces before the
 * slot it enters) and binds the first slot with `for`, so pressing the label focuses the first slot with no script.
 * A fieldset is not labelable, so a `for` on it would do nothing; each slot keeps its own name, `Character 1 of 4`,
 * which wins over the label for the slot itself. A group role takes neither `aria-required` nor `aria-invalid`, so
 * each slot carries both.
 */
@customElement(INPUT_OTP_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': '[data-ref="group"]' },
})
export class SeInputOtp extends FormAssociatedElement {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeInputOtp, 'name' | 'disabled' | 'readOnly' | 'length' | 'allowedCharacters' | 'defaultValue'>
	>;

	@prop({ type: Number, defaultValue: 6 }) length = 6;
	@prop({ type: String, defaultValue: 'numeric' }) allowedCharacters: 'numeric' | 'alphanumeric' = 'numeric';
	@prop({ type: Boolean, defaultValue: false, attribute: 'readonly' }) readOnly = false;

	/**
	 * The code the host starts with, as the `value` attribute of the host.
	 *
	 * @remarks
	 * The attribute is the start value `FormInputOTP` prints, and it is not the live {@link value}, which holds the
	 * code of the slots. `se-input-otp` is an internal host of the renderer, so the package README, which lists
	 * no host attributes, does not document it.
	 */
	@prop({ type: String, attribute: 'value' }) defaultValue = '';

	@state protected slots: string[] = [];
	@contextSelector({ context: fieldContext })
	@state
	protected field?: FieldContextValue = undefined;

	/** The name of each slot, with `{index}` and `{count}`: the renderer's `messages.otpCharacter`. */
	@contextSelector({ context: formEngineContext, select: (context) => context?.messages?.otpCharacter })
	@state
	protected slotName?: string = undefined;

	@refAll('slot') slotInputs!: HTMLInputElement[];

	/** The characters each slot's `value` attribute prints: the start value, so a native reset returns to it. */
	private startSlots: readonly string[] = [];

	/**
	 * Whether a code was written to the slots, by the visitor, the form or the start value.
	 *
	 * @remarks
	 * Set before the write is compared with the code held, so writing an empty code to an untouched host counts: a
	 * later value attribute never starts over what was written.
	 */
	private written = false;

	/** True while the user has typed since `change` last fired, so leaving the group commits once. */
	private uncommitted = false;

	protected override onConnected(): void {
		super.onConnected();
		announceControlConnect(this);
	}

	get value(): string {
		return this.slots.join('');
	}

	set value(next: string) {
		this.written = true;
		if (next === this.value) {
			return;
		}
		this.fill(next);
	}

	protected override formValue(): FormValue {
		return this.value;
	}

	protected override restoreFormState(state: FormValue): void {
		this.value = typeof state === 'string' ? state : '';
	}

	/**
	 * Starts the slots from {@link defaultValue}, before the first render, on the server and in the browser.
	 *
	 * @remarks
	 * Only while no code was written, so a code the visitor or the form wrote, an empty one included, is never
	 * replaced by a later change of the attribute.
	 */
	@onUpdated(['defaultValue'])
	protected startFromDefaultValue(): void {
		if (this.written) return;
		this.fill(this.defaultValue);
		this.startSlots = this.slots;
	}

	private padSlots(chars: readonly string[]) {
		return Array.from({ length: this.length }, (_, index) => chars[index] ?? '');
	}

	private fill(text: string) {
		const chars = text
			.split('')
			.map((char) => sanitizeChar(char, this.allowedCharacters))
			.filter(Boolean);
		this.setSlots(this.padSlots(chars));
	}

	private setSlots(slots: string[]) {
		this.written = true;
		this.slots = slots;
	}

	private readonly onSlotInput = (event: Event) => {
		const input = event.target as HTMLInputElement;
		const index = this.slotInputs.indexOf(input);
		const char = sanitizeChar(input.value, this.allowedCharacters);
		input.value = char;

		const slots = this.padSlots(this.slots);
		slots[index] = char;
		this.setSlots(slots);

		if (char) {
			this.slotInputs[index + 1]?.focus();
		}

		this.uncommitted = true;
		emitControlChange(this);
	};

	private readonly onGroupFocusOut = (event: Event) => {
		const next = (event as FocusEvent).relatedTarget;
		if (!this.uncommitted || (next instanceof Node && this.contains(next))) {
			return;
		}
		this.uncommitted = false;
		emitControlCommit(this);
	};

	private readonly onSlotKeydown = (event: Event) => {
		const keyEvent = event as KeyboardEvent;
		const input = keyEvent.target as HTMLInputElement;
		if (keyEvent.key !== 'Backspace' || input.value) {
			return;
		}

		this.slotInputs[this.slotInputs.indexOf(input) - 1]?.focus();
	};

	private readonly onSlotPaste = (event: Event) => {
		const pasteEvent = event as ClipboardEvent;
		pasteEvent.preventDefault();
		if (this.readOnly) return;
		this.fill(pasteEvent.clipboardData?.getData('text') ?? '');
		this.uncommitted = false;
		emitControlChange(this, { commit: true });
	};

	override render(): JsxRenderable {
		const { length } = this;
		const firstHalf = Math.ceil(length / 2);
		const { id: controlId, ...groupAria } = fieldAria(this.field, 'group');
		const slotName = this.slotName ?? 'Character {index} of {count}';

		return (
			<fieldset class="se-otp" data-ref="group" on:focusout={this.onGroupFocusOut} {...groupAria}>
				{Array.from({ length }, (_, index) => [
					index === firstHalf ? (
						<span class="se-otp__separator" aria-hidden="true">
							-
						</span>
					) : null,
					<input
						id={index === 0 ? controlId : undefined}
						class="rui-input se-otp__slot"
						data-ref="slot"
						aria-label={fillMessage(slotName, { index: index + 1, count: length })}
						aria-required={this.field?.required ? 'true' : undefined}
						aria-invalid={this.field?.invalid ? 'true' : undefined}
						maxlength={1}
						inputmode={this.allowedCharacters === 'numeric' ? 'numeric' : 'text'}
						autocomplete={index === 0 ? 'one-time-code' : 'off'}
						disabled={this.effectiveDisabled}
						readonly={this.readOnly}
						on:input={this.onSlotInput}
						on:keydown={this.onSlotKeydown}
						on:paste={this.onSlotPaste}
						value={this.startSlots[index] || undefined}
						prop:value={this.slots[index] ?? ''}
					/>,
				])}
			</fieldset>
		);
	}
}

registerHostControl(INPUT_OTP_TAG, { mode: 'owns' });

export { FormInputOTP } from './form-input-otp.view.js';

declare global {
	interface HTMLElementTagNameMap {
		[INPUT_OTP_TAG]: SeInputOtp;
	}
}
