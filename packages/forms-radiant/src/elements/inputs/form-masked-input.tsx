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

	/** What the visitor typed before this host upgraded, read through the mask, until the form's container holds it. */
	private pendingEdit?: string;

	/** The pending edit a seed just replaced, which {@link onValueUpdated} publishes once the write has settled. */
	private republish?: string;

	private readonly form = new FormController(this);

	protected override formValue(): FormValue {
		return this.value;
	}

	protected override restoreFormState(state: FormValue): void {
		this.value = typeof state === 'string' ? state : '';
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
		this.publishPendingEdit();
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
	 * and becomes `value`, instead of the server's `value` being written over it. It stays the {@link pendingEdit}
	 * until a field seeds the host. Without an edit the input shows the host's `value`.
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
		this.pendingEdit = this.unmask ? extractUnmaskedValue(shown, this.tokens()) : shown;
		this.value = this.pendingEdit;
		this.fromInput = this.value;
		this.showValue();
	}

	/**
	 * Writes the form's value into the host, the way a field seeds it, and keeps the text a visitor typed before
	 * the upgrade until the form's container holds it.
	 *
	 * @remarks
	 * Radiant UI's adoption of text typed before hydration cannot see this edit: it reads whether a control was
	 * edited from the input's `value` against its `defaultValue`, and the host's own render rewrites the input's
	 * `value` attribute with the text, so the two agree by the time a field registers. So the host keeps the
	 * pending edit itself, and publishes it as the visitor's change whenever a field seeds it with another
	 * value ({@link publishPendingEdit}). A seed is the one place every order of upgrade and engine meets: the
	 * engine bound before the upgrade seeds when the host announces itself, one bound after it seeds when the form
	 * connects the engine's container, and the form's own store before that takes the edit without the container
	 * ever seeing it. So the edit is kept until the container holds it, not until the first publish, and the
	 * visitor typing again supersedes it.
	 */
	seed(value: string): void {
		const edit = this.pendingEdit;
		if (edit !== undefined) {
			if (edit !== value) this.republish = edit;
			else this.settle();
		}
		this.value = value;
	}

	/**
	 * Publishes the edit a seed replaced as a change of the visitor.
	 *
	 * @remarks
	 * It runs in the update after the seed, not inside it: the form takes a control's value as its baseline when
	 * the seed returns, and ignores a change event while it is writing, so only an edit made after the seed
	 * reads as the visitor's.
	 */
	private publishPendingEdit(): void {
		const edit = this.republish;
		if (edit === undefined) return;
		this.republish = undefined;
		this.value = edit;
		emitControlChange(this);
		this.settle();
	}

	/** Drops the pending edit once the form's container holds it. */
	private settle(): void {
		if (this.form.container?.getValue(this.name) === this.pendingEdit) this.pendingEdit = undefined;
	}

	private showValue(): void {
		const { input } = this;
		const shown = this.display(this.value);
		if (input && input.value !== shown) input.value = shown;
	}

	private readonly onTextInput = (event: Event) => {
		const shown = (event.target as HTMLInputElement).value;
		const next = this.unmask ? extractUnmaskedValue(shown, this.tokens()) : shown;
		this.pendingEdit = undefined;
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
					spellcheck={false}
				/>
			</div>
		);
	}
}

registerHostControl('se-masked-input', {
	mode: 'owns',
	seed: (host, text) => (host instanceof SeMaskedInput ? host.seed(text) : Reflect.set(host, 'value', text)),
});

export function FormMaskedInput(config: MaskedInputFieldProps) {
	return (
		<FieldGroup config={config}>
			<SeMaskedInput
				name={config.name}
				placeholder={config.placeholder}
				disabled={config.disabled}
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
