import { announceControlConnect } from '@ecopages/radiant-ui/form';
import './form-masked-input.css';
import { customElement, onUpdated, prop, ref, state } from '@ecopages/radiant';
import { FormAssociatedElement, type FormValue } from '@ecopages/radiant/form-associated-element';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAria, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import {
	applyInputMask,
	extractUnmaskedValue,
	formatUnmaskedValue,
	parseMaskPattern,
} from '@ecopages/radiant-ui/helpers';
import { RuiInput } from '@ecopages/radiant-ui/input';
import { emitControlChange, emitControlCommit } from '../../lib/field-control.js';
import { registerHostControl } from '../../lib/control-host.js';
import { toMaskDefinitions } from '../../lib/mask-options.js';
import { FormController } from '../../adapters/radiant/controller/index.js';
import { FieldGroup } from '../field-group.js';
import type { MaskedInputFieldProps } from './form-masked-input.types.js';

/**
 * @remarks
 * `value` is what the field submits: the masked text, or with `unmask` the unmasked text. Radiant UI's `RuiInput`
 * owns the visible text and its caret, so a write to `value` from code is formatted into the input and the user's
 * typing is read back from it. The host works from the first keystroke: nothing loads on demand.
 */
@customElement('se-masked-input', {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': '[data-ref="input"]' },
})
export class SeMaskedInput extends FormAssociatedElement {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<
			SeMaskedInput,
			| 'name'
			| 'disabled'
			| 'readOnly'
			| 'value'
			| 'inputId'
			| 'mask'
			| 'unmask'
			| 'placeholder'
			| 'autoComplete'
			| 'inputMode'
			| 'autoFocus'
			| 'definitions'
		>
	>;

	@prop({ type: String }) value = '';
	@prop({ type: String }) inputId = '';
	@prop({ type: String }) mask = '';
	@prop({ type: Boolean, defaultValue: false }) unmask = false;
	@prop({ type: Boolean, defaultValue: false, attribute: 'readonly' }) readOnly = false;
	@prop({ type: String }) placeholder = '';
	@prop({ type: String }) autoComplete = '';
	@prop({ type: String }) inputMode = '';
	@prop({ type: Boolean, defaultValue: false }) autoFocus = false;
	@prop({ type: Object }) definitions?: Record<string, string>;

	@contextSelector({ context: fieldContext })
	@state
	protected field?: FieldContextValue = undefined;

	@ref() input!: HTMLInputElement | null;

	/** What the user's own typing last wrote into `value`, so the write is not formatted back into the input. */
	private fromInput?: string;

	private shownFirst = false;

	private releaseRestored?: () => void;

	protected override formValue(): FormValue {
		return this.value;
	}

	protected override restoreFormState(state: FormValue): void {
		this.value = typeof state === 'string' ? state : '';
	}

	override disconnectedCallback(): void {
		this.releaseRestored?.();
		super.disconnectedCallback();
	}

	protected override onConnected(): void {
		super.onConnected();
		if (this.shownFirst) this.showValue();
		else this.showFirst();
		announceControlConnect(this);
	}

	@onUpdated(['value', 'mask', 'unmask', 'definitions'])
	onValueUpdated(): void {
		if (!this.shownFirst) this.showFirst();
		else if (this.fromInput !== this.value) this.showValue();
		this.fromInput = undefined;
	}

	private tokens() {
		return parseMaskPattern(this.mask, toMaskDefinitions(this.definitions));
	}

	/** The text the input shows for `value`: an unmasked value is formatted, a masked one is read through the mask. */
	private display(value: string): string {
		if (!this.mask) return value;
		return this.unmask
			? formatUnmaskedValue(value, this.tokens())
			: applyInputMask(value, this.mask, toMaskDefinitions(this.definitions));
	}

	/**
	 * Shows the first text of the input, whichever of the first update and the first connect comes first.
	 *
	 * @remarks
	 * The input owns what is typed, as every Radiant UI text control does, so hydration keeps text a visitor typed
	 * into the server-rendered input before this host upgraded: it is read through the mask, as typing reads it,
	 * and becomes `value`, instead of the server's `value` being written over it. Without an edit the input shows
	 * the host's `value`.
	 *
	 * The host is form-associated, so Radiant UI does not read the input inside it to tell whether the visitor
	 * edited it: it reads the `restored` state, which marks a host holding a value the form did not write. The
	 * host takes that state for the text it kept, so the field publishes it as the visitor's change when it
	 * registers, whichever of the upgrade and the engine comes first. A browser without custom states seeds the
	 * host from the form instead.
	 */
	private showFirst(): void {
		this.shownFirst = true;
		const { input } = this;
		if (!input || input.value === this.display(this.value)) {
			this.showValue();
			return;
		}
		const shown = this.mask
			? applyInputMask(input.value, this.mask, toMaskDefinitions(this.definitions))
			: input.value;
		this.value = this.unmask ? extractUnmaskedValue(shown, this.tokens()) : shown;
		this.fromInput = this.value;
		this.markRestored();
		this.showValue();
	}

	/**
	 * Marks the text the host kept as `restored` until a form's container holds it.
	 *
	 * @remarks
	 * Radiant UI keeps a written control from reading as edited, but a field that adopts the edit publishes it
	 * without writing the host, so the state would stay and a later engine would adopt the same text over its own
	 * default. The container is the form that took the value, so the state ends when one holds it (a reset
	 * ends it too).
	 */
	private markRestored(): void {
		const { internals } = this;
		if (!internals || !CSS.supports('selector(:state(restored))')) return;
		internals.states.add('restored');
		let unsubscribe: (() => void) | undefined;
		let settled = false;
		let stop: (() => void) | undefined;
		const release = () => {
			settled = true;
			unsubscribe?.();
			stop?.();
			this.releaseRestored = undefined;
		};
		stop = new FormController(this).watchRuntime((runtime) => {
			unsubscribe?.();
			const container = runtime?.container;
			if (!container || settled) return;
			const settle = () => {
				if (container.getValue(this.name) !== this.value) return;
				internals.states.delete('restored');
				release();
			};
			unsubscribe = container.subscribe(settle);
			settle();
		});
		if (settled) stop();
		else this.releaseRestored = release;
	}

	private showValue(): void {
		const { input } = this;
		const shown = this.display(this.value);
		if (input && input.value !== shown) input.value = shown;
	}

	private readonly onTextInput = (event: Event) => {
		const shown = (event.target as HTMLInputElement).value;
		const next = this.unmask ? extractUnmaskedValue(shown, this.tokens()) : shown;
		if (next === this.value) return;
		this.fromInput = next;
		this.value = next;
		emitControlChange(this);
	};

	private readonly onCommit = (event: Event) => {
		event.stopPropagation();
		emitControlCommit(this);
	};

	override render(): JsxRenderable {
		return (
			<div class="se-masked">
				<RuiInput
					id={this.inputId || undefined}
					{...fieldAria(this.field)}
					data-ref="input"
					class="se-masked__input"
					type="text"
					mask={this.mask || undefined}
					definitions={toMaskDefinitions(this.definitions)}
					value={this.display(this.value)}
					on:input={this.onTextInput}
					on:change={this.onCommit}
					placeholder={this.placeholder.trim() ? this.placeholder : undefined}
					autocomplete={this.autoComplete || undefined}
					inputmode={this.inputMode || undefined}
					autofocus={this.autoFocus}
					disabled={this.effectiveDisabled}
					readonly={this.readOnly}
					spellcheck={false}
				/>
			</div>
		);
	}
}

registerHostControl('se-masked-input', { mode: 'owns' });

export function FormMaskedInput(config: MaskedInputFieldProps) {
	return (
		<FieldGroup config={config}>
			<SeMaskedInput
				name={config.name}
				placeholder={config.placeholder}
				disabled={config.disabled}
				readOnly={Boolean(config.readOnly)}
				inputId={config.id ?? ''}
				mask={config.mask}
				unmask={Boolean(config.unmask)}
				definitions={config.definitions}
				autoComplete={config.autoComplete ?? ''}
				inputMode={config.inputMode ?? ''}
				autoFocus={Boolean(config.autoFocus)}
				value={typeof config.defaultValue === 'string' ? config.defaultValue : ''}
			/>
		</FieldGroup>
	);
}
