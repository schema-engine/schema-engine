import './radiant-phone-input.css';
import { customElement, bindTo, onUpdated, prop, state } from '@ecopages/radiant';
import { contextSelector } from '@ecopages/radiant/context';
import { FormAssociatedElement, type FormValue } from '@ecopages/radiant/form-associated-element';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { MapItems } from '@ecopages/jsx/client';
import { state as createState } from '@ecopages/signals';
import { RuiAutocomplete, RuiAutocompleteCollection, RuiAutocompleteEmpty } from '@ecopages/radiant-ui/autocomplete';
import { fieldAria, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { announceControlConnect, registerFieldControl } from '@ecopages/radiant-ui/form';
import { RuiListbox, RuiListboxOption, RuiListboxOptionIndicator } from '@ecopages/radiant-ui/listbox';
import {
	RuiSelect,
	RuiSelectControl,
	RuiSelectListbox,
	RuiSelectSearch,
	RuiSelectToggle,
	RuiSelectTrigger,
	RuiSelectValue,
	type RuiSelectElement,
} from '@ecopages/radiant-ui/select';
import type { CountryCode } from 'libphonenumber-js';
import {
	PhoneInputElementContract,
	type ElementBinding,
	type PhoneInputFieldOutput,
} from '@schema-engine/forms/default-elements';
import { FieldGroup } from '@schema-engine/forms-radiant/primitives';
import {
	createPhoneValidationRegistration,
	detectCountryFromInput,
	formatPhoneInputValue,
	hydratePhoneValue,
	listPhoneCountries,
	loadLibphonenumber,
	phoneInputToE164,
	resolvePhoneCountry,
	type LibPhoneNumber,
	type PhoneCountryOption,
} from './radiant-phone-number';

/**
 * A phone number field: a country picker and a number input, as a form control of its own.
 *
 * @remarks
 * `value` is the E.164 number the field submits. The visible text is `display` and the country picker is
 * `country`; a write to `value` re-derives both once `libphonenumber-js` has loaded, and `committed` keeps the
 * host's own writes from being re-parsed. The host dispatches the native `input` on every change and `change`
 * when the user commits, and a value set from code dispatches nothing.
 */
@customElement('se-phone-input', {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': '[data-ref="number"]' },
})
export class SePhoneInput extends FormAssociatedElement {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<
			SePhoneInput,
			'name' | 'disabled' | 'value' | 'inputId' | 'placeholder' | 'defaultCountry' | 'international'
		>
	>;

	@prop({ type: String }) value = '';
	@prop({ type: String }) inputId = '';
	@prop({ type: String }) placeholder = '';
	@prop({ type: String }) defaultCountry = 'US';
	@prop({ type: Boolean, defaultValue: false }) international = false;

	@state @bindTo({ attr: 'data-country' }) protected country: CountryCode = 'US';
	@state @bindTo({ bool: 'data-ready' }) protected ready = false;
	@state protected display = '';
	@contextSelector({ context: fieldContext })
	@state
	protected field?: FieldContextValue = undefined;

	private readonly countries = createState<readonly PhoneCountryOption[]>([]);

	private committed = '';
	private lib?: LibPhoneNumber;
	private bootGeneration = 0;

	protected override formValue(): FormValue {
		return this.value;
	}

	protected override restoreFormState(state: FormValue): void {
		this.value = typeof state === 'string' ? state : '';
	}

	protected override onConnected(): void {
		super.onConnected();
		void this.boot();
		this.registerCleanupCallback(() => {
			this.bootGeneration += 1;
			this.lib = undefined;
			this.ready = false;
		});
		announceControlConnect(this);
	}

	@onUpdated(['value'])
	onValueUpdated(): void {
		if (this.lib && this.value !== this.committed) {
			this.hydrateFromValue(this.value);
		}
	}

	@onUpdated(['defaultCountry', 'international'])
	onConfigUpdated(): void {
		if (this.lib) {
			this.hydrateFromValue(this.value);
		}
	}

	private readonly onCountryChange = (event: Event) => {
		event.stopPropagation();
		if (!this.lib) {
			return;
		}
		this.country = resolvePhoneCountry(this.lib, (event.currentTarget as RuiSelectElement).value, this.country);
		this.applyNumber(this.display, true);
	};

	private readonly onNumberInput = (event: Event) => {
		this.applyNumber((event.target as HTMLInputElement).value);
	};

	private readonly onNumberCommit = (event: Event) => {
		event.stopPropagation();
		this.dispatchEvent(new Event('change', { bubbles: true }));
	};

	private async boot() {
		const generation = ++this.bootGeneration;
		const lib = await loadLibphonenumber();
		if (generation !== this.bootGeneration || !this.isConnected) {
			return;
		}

		this.lib = lib;
		this.countries.set(listPhoneCountries(lib));
		this.hydrateFromValue(this.value);
		this.ready = true;
	}

	private hydrateFromValue(value: string) {
		if (!this.lib) {
			return;
		}

		const fallback = resolvePhoneCountry(this.lib, this.defaultCountry);
		const hydrated = hydratePhoneValue(this.lib, value, fallback, this.international);
		this.country = hydrated.country;
		this.display = hydrated.display;
		this.committed = hydrated.e164;
		this.value = hydrated.e164;
	}

	private applyNumber(raw: string, commit = false) {
		let next = raw;
		if (this.lib) {
			this.country = detectCountryFromInput(this.lib, raw, this.country);
			this.display = formatPhoneInputValue(this.lib, raw, this.country, this.international);
			next = phoneInputToE164(this.lib, raw, this.country);
		} else {
			this.display = raw;
		}

		this.committed = next;
		if (next === this.value) {
			return;
		}
		this.value = next;
		this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
		if (commit) {
			this.dispatchEvent(new Event('change', { bubbles: true }));
		}
	}

	override render(): JsxRenderable {
		return (
			<div class="se-phone">
				<RuiSelect
					label="Country"
					on:change={this.onCountryChange}
					value={this.country}
					disabled={this.effectiveDisabled || !this.ready}
				>
					<RuiSelectControl>
						<RuiSelectTrigger disabled={this.effectiveDisabled || !this.ready}>
							<RuiSelectValue>
								<span class="se-phone__country">{this.country}</span>
							</RuiSelectValue>
						</RuiSelectTrigger>
						<RuiSelectToggle disabled={this.effectiveDisabled || !this.ready} />
					</RuiSelectControl>
					<RuiSelectListbox>
						<RuiAutocomplete>
							<RuiSelectSearch placeholder="Search country..." disabled={this.effectiveDisabled} />
							<RuiAutocompleteCollection>
								<RuiListbox embedded selectionMode="single" value={this.country} label="Countries">
									<MapItems each={this.countries}>
										{(option) => (
											<RuiListboxOption
												value={option.code}
												label={`${option.name} ${option.code} +${option.callingCode}`}
											>
												<span class="se-phone__option-iso">{option.code}</span>
												<span class="se-phone__option-name">{option.name}</span>
												<span class="se-phone__option-code">+{option.callingCode}</span>
												<RuiListboxOptionIndicator />
											</RuiListboxOption>
										)}
									</MapItems>
								</RuiListbox>
								<RuiAutocompleteEmpty>No country found.</RuiAutocompleteEmpty>
							</RuiAutocompleteCollection>
						</RuiAutocomplete>
					</RuiSelectListbox>
				</RuiSelect>
				<input
					id={this.inputId || undefined}
					{...fieldAria(this.field)}
					data-ref="number"
					on:input={this.onNumberInput}
					on:change={this.onNumberCommit}
					class="rui-input se-phone__number"
					type="tel"
					autocomplete="tel"
					placeholder={this.placeholder}
					disabled={this.effectiveDisabled}
					prop:value={this.display}
					spellcheck={false}
				/>
			</div>
		);
	}
}

/** The text a store value writes into the host: numbers and booleans as their text, anything else as `''`. */
function toText(value: unknown): string {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value);
	return '';
}

registerFieldControl('se-phone-input', {
	read: (host) => Reflect.get(host, 'value'),
	write: (host, value) => {
		Reflect.set(host, 'value', toText(value));
	},
	submission: 'host',
});

export function FormPhoneInput(config: PhoneInputFieldOutput) {
	return (
		<FieldGroup config={config}>
			<SePhoneInput
				name={config.name}
				placeholder={config.placeholder}
				disabled={config.disabled}
				inputId={config.id ?? ''}
				defaultCountry={config.defaultCountry ?? 'US'}
				international={Boolean(config.international)}
				value={typeof config.defaultValue === 'string' ? config.defaultValue : ''}
			/>
		</FieldGroup>
	);
}

export const PhoneInputElementRegistration = {
	...PhoneInputElementContract,
	render: FormPhoneInput,
	validations: [createPhoneValidationRegistration()],
} as const satisfies ElementBinding<typeof PhoneInputElementContract>;
