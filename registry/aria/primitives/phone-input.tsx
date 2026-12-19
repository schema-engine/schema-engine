import { CheckIcon, ChevronsUpDown } from 'lucide-react';
import * as BasePhoneInput from 'react-phone-number-input';
import flags from 'react-phone-number-input/flags';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ListBox, ListBoxItem } from 'react-aria-components';

import { cn } from '@/lib/utils';
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ComponentProps,
	type KeyboardEvent,
} from 'react';
import { detectCountryFromInput, formatPhoneInputValue } from '@/components/ui/schema-engine/components/phone-country';

type PhoneInputProps = Omit<ComponentProps<'input'>, 'onChange' | 'value' | 'ref'> &
	Omit<BasePhoneInput.Props<typeof BasePhoneInput.default>, 'onChange'> & {
		onChange?: (value: BasePhoneInput.Value) => void;
		/** The field's label, which names the country button and list when `labels` names no `country`. */
		fieldLabel?: string;
	};

type PhoneInputApi = {
	country: BasePhoneInput.Country | undefined;
	international: boolean;
	selectCountry: (country: BasePhoneInput.Country) => void;
	registerCountrySelector: (selector: (country: BasePhoneInput.Country) => void) => void;
	fieldLabel: string | undefined;
};

const PhoneInputApiContext = createContext<PhoneInputApi | null>(null);

function PhoneInput({
	className,
	onChange,
	onCountryChange,
	value,
	defaultCountry,
	international,
	fieldLabel,
	...props
}: PhoneInputProps) {
	const [country, setCountry] = useState<BasePhoneInput.Country | undefined>(defaultCountry);
	const [selectCountry, setCountrySelector] = useState<(country: BasePhoneInput.Country) => void>(() => () => {});
	const registerCountrySelector = useCallback(
		(selector: (country: BasePhoneInput.Country) => void) => setCountrySelector(() => selector),
		[],
	);
	const useInternationalFormat = international === true;
	const api = useMemo(
		() => ({
			country,
			international: useInternationalFormat,
			selectCountry,
			registerCountrySelector,
			fieldLabel,
		}),
		[country, useInternationalFormat, selectCountry, registerCountrySelector, fieldLabel],
	);

	return (
		<PhoneInputApiContext.Provider value={api}>
			<BasePhoneInput.default
				{...props}
				className={cn(
					'flex',
					props['aria-invalid'] &&
						'[&_*[data-slot=popover-trigger]]:border-destructive [&_*[data-slot=popover-trigger]]:ring-destructive/50',
					className,
				)}
				flagComponent={FlagComponent}
				countrySelectComponent={CountrySelect}
				inputComponent={PhoneNumberInput}
				smartCaret={false}
				{...(useInternationalFormat ? { international: true } : { initialValueFormat: 'national' as const })}
				addInternationalOption={false}
				focusInputOnCountrySelection={false}
				defaultCountry={defaultCountry}
				value={value || undefined}
				onCountryChange={(nextCountry) => {
					setCountry(nextCountry);
					onCountryChange?.(nextCountry);
				}}
				onChange={(next) => onChange?.(next || ('' as BasePhoneInput.Value))}
			/>
		</PhoneInputApiContext.Provider>
	);
}

function PhoneNumberInput({ className, onChange, value, ...props }: ComponentProps<typeof Input>) {
	const api = useContext(PhoneInputApiContext);
	const country = api?.country ?? 'US';
	const displayValue =
		api?.international || value == null ? value : formatPhoneInputValue(String(value), country, false);

	return (
		<Input
			data-se-control
			{...props}
			value={displayValue}
			className={cn('rounded-s-none', className)}
			onChange={(event) => {
				onChange?.(event);
				const detected = detectCountryFromInput(event.currentTarget.value, country);
				if (detected !== country) {
					queueMicrotask(() => api?.selectCountry(detected));
				}
			}}
		/>
	);
}

type CountryEntry = { label: string; value: BasePhoneInput.Country | undefined };

type CountrySelectProps = {
	disabled?: boolean;
	/** Keeps the country list closed, as the phone input's `readOnly` asks. */
	readOnly?: boolean;
	value: BasePhoneInput.Country;
	/** The library's own name for this control, from its `labels`: `labels.country`, which custom labels may omit. */
	'aria-label'?: string;
	options: CountryEntry[];
	onChange: (country: BasePhoneInput.Country) => void;
};

function CountrySelect({
	disabled,
	readOnly,
	value: selectedCountry,
	'aria-label': libraryLabel,
	options: countryList,
	onChange,
}: CountrySelectProps) {
	const api = useContext(PhoneInputApiContext);
	const [searchValue, setSearchValue] = useState('');
	const [isOpen, setIsOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(0);
	const registerCountrySelector = api?.registerCountrySelector;
	const filtered = countryList.filter(
		({ label, value }) =>
			value &&
			(label.toLowerCase().includes(searchValue.toLowerCase()) ||
				value.toLowerCase().includes(searchValue.toLowerCase())),
	);

	const selectedName = countryList.find(({ value }) => value === selectedCountry)?.label;
	const name = libraryLabel ?? api?.fieldLabel;

	useEffect(() => registerCountrySelector?.(onChange), [onChange, registerCountrySelector]);

	const selectAt = (index: number) => {
		const option = filtered[index];
		if (option?.value) {
			onChange(option.value);
			setIsOpen(false);
		}
	};

	const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			setActiveIndex((index) => Math.min(index + 1, Math.max(filtered.length - 1, 0)));
		}
		if (event.key === 'ArrowUp') {
			event.preventDefault();
			setActiveIndex((index) => Math.max(index - 1, 0));
		}
		if (event.key === 'Enter') {
			event.preventDefault();
			selectAt(activeIndex);
		}
	};

	return (
		<Popover
			open={isOpen}
			modal
			onOpenChange={(open) => {
				if (open && readOnly) return;
				setIsOpen(open);
				if (open) {
					setSearchValue('');
					setActiveIndex(0);
				}
			}}
		>
			<PopoverTrigger
				render={(props) => (
					<Button
						data-se-control
						{...props}
						type="button"
						variant="outline"
						className="flex gap-1 rounded-s-md rounded-e-none border-r-0 px-3 focus:z-10"
						disabled={disabled}
						data-country={selectedCountry || undefined}
						aria-label={[name, selectedName].filter(Boolean).join(': ')}
					>
						<FlagComponent country={selectedCountry} countryName={selectedCountry} />
						<ChevronsUpDown className={cn('-mr-1', disabled && 'hidden')} />
					</Button>
				)}
			/>
			<PopoverContent aria-label={name ?? selectedName} className="w-[300px] p-0">
				<div className="border-b border-border p-2">
					<Input
						autoFocus
						value={searchValue}
						onChange={(event) => {
							setSearchValue(event.target.value);
							setActiveIndex(0);
						}}
						onKeyDown={onSearchKeyDown}
						placeholder="Search country..."
					/>
				</div>
				<ListBox
					aria-label={name ?? selectedName}
					selectionMode="single"
					selectedKeys={selectedCountry ? [selectedCountry] : []}
					onSelectionChange={(keys) => {
						const key = Array.from(keys)[0];
						if (key) {
							onChange(key as BasePhoneInput.Country);
							setIsOpen(false);
						}
					}}
					className="max-h-72 overflow-y-auto p-1"
				>
					{filtered.map(({ value, label }) =>
						value ? (
							<ListBoxItem
								key={value}
								id={value}
								textValue={label}
								className="relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-[focused]:bg-accent data-[focused]:text-accent-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground"
							>
								<FlagComponent country={value} countryName={label} />
								<span className="flex-1 text-sm">{label}</span>
								<span className="text-muted-foreground text-sm">{`+${BasePhoneInput.getCountryCallingCode(value)}`}</span>
								<CheckIcon
									className={`ml-auto size-4 shrink-0 ${value === selectedCountry ? 'opacity-100' : 'opacity-0'}`}
								/>
							</ListBoxItem>
						) : null,
					)}
				</ListBox>
			</PopoverContent>
		</Popover>
	);
}

function FlagComponent({ country, countryName }: BasePhoneInput.FlagProps) {
	const Flag = flags[country];

	return (
		<span className="flex h-4 w-6 overflow-hidden rounded-sm [&_svg:not([class*='size-'])]:size-full">
			{Flag && <Flag title={countryName} />}
		</span>
	);
}

export { PhoneInput };
