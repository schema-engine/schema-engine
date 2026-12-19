'use client';

import * as React from 'react';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ComboboxContextValue = {
	id?: string;
	multiple?: boolean;
	value: unknown;
	onValueChange: (value: unknown) => void;
	items: unknown[];
	itemToStringValue?: (item: unknown) => string;
	itemToStringLabel?: (item: unknown) => string;
	open: boolean;
	setOpen: (open: boolean) => void;
	disabled?: boolean;
	readOnly?: boolean;
};

const ComboboxContext = React.createContext<ComboboxContextValue | null>(null);

function useComboboxContext() {
	const context = React.useContext(ComboboxContext);
	if (!context) {
		throw new Error('Combobox components must be used within Combobox');
	}
	return context;
}

/** What a part that renders the button of the list takes to name it. */
type TriggerLabelProps = {
	/** The id of the field's label, which names the button that opens the list in the app's own language. */
	labelId?: string;
};

/**
 * @remarks `Value` and `Item` are what the caller's own callbacks take, `unknown` when they are not annotated: nothing
 * checks them against `value` or `items`, so a caller that narrows what it gets keeps compiling.
 */
type ComboboxRootProps<Value, Item> = {
	/** The id of the control the field's label points at: the trigger, or the input of the chips. */
	id?: string;
	children?: React.ReactNode;
	multiple?: boolean;
	value?: unknown;
	onValueChange?: (value: Value) => void;
	items?: unknown[];
	itemToStringValue?: (item: Item) => string;
	itemToStringLabel?: (item: Item) => string;
	disabled?: boolean;
	/** Keeps the popup closed, so the user cannot pick, clear or remove an option, while the trigger stays focusable. */
	readOnly?: boolean;
};

function Combobox<Value = unknown, Item = unknown>({
	id,
	children,
	multiple = false,
	value,
	onValueChange,
	items = [],
	itemToStringValue,
	itemToStringLabel,
	disabled,
	readOnly,
}: ComboboxRootProps<Value, Item>) {
	const [isOpen, setIsOpen] = React.useState(false);
	const locked = Boolean(disabled || readOnly);
	if (locked && isOpen) setIsOpen(false);
	const open = isOpen && !locked;
	const setOpen = (next: boolean) => setIsOpen(next && !locked);

	return (
		<ComboboxContext.Provider
			value={{
				id,
				multiple,
				value,
				onValueChange: (onValueChange as ComboboxContextValue['onValueChange']) ?? (() => undefined),
				items,
				itemToStringValue: itemToStringValue as ComboboxContextValue['itemToStringValue'],
				itemToStringLabel: itemToStringLabel as ComboboxContextValue['itemToStringLabel'],
				open,
				setOpen,
				disabled,
				readOnly,
			}}
		>
			<Popover open={open} onOpenChange={setOpen} modal>
				{children}
			</Popover>
		</ComboboxContext.Provider>
	);
}

function ComboboxInput({
	className,
	placeholder,
	onBlur,
	onFocus,
	'aria-describedby': describedBy,
	'aria-invalid': invalid,
	labelId,
}: TriggerLabelProps & {
	className?: string;
	placeholder?: string;
	'aria-describedby'?: string;
	'aria-invalid'?: boolean;
	onBlur?: React.FocusEventHandler<HTMLButtonElement>;
	onFocus?: React.FocusEventHandler<HTMLButtonElement>;
}) {
	const { id, multiple, value, itemToStringLabel, open, disabled, readOnly } = useComboboxContext();

	if (multiple) {
		return null;
	}

	const selected = value as { label?: string } | null;
	const display = selected && itemToStringLabel ? itemToStringLabel(selected) : '';

	return (
		<PopoverTrigger
			type="button"
			role="combobox"
			id={id}
			data-se-control
			aria-expanded={open}
			aria-readonly={readOnly || undefined}
			aria-labelledby={labelId}
			aria-describedby={describedBy}
			aria-invalid={invalid}
			disabled={disabled}
			className={cn(
				'border-input bg-background flex h-8 w-full items-center justify-between rounded-lg border px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
				className,
			)}
			onFocus={onFocus}
			onBlur={onBlur}
		>
			<span className={cn(!display && 'text-muted-foreground')}>{display || placeholder || 'Select...'}</span>
			<ChevronDown className="size-4 text-muted-foreground" />
		</PopoverTrigger>
	);
}

/**
 * The button that opens and closes the list.
 *
 * @remarks It is the popover's trigger, so the popover gives focus back to it on closing. It is no `combobox`: the
 * popup's search is the one, and this button holds no value.
 */
function ComboboxTrigger({ className, ...props }: React.ComponentProps<'button'>) {
	const { disabled } = useComboboxContext();

	return (
		<PopoverTrigger
			type="button"
			disabled={disabled}
			className={cn('text-muted-foreground inline-flex size-7 items-center justify-center rounded', className)}
			{...props}
		>
			<ChevronDown className="size-4" />
		</PopoverTrigger>
	);
}

/** Clears the value. It has no name of its own: the caller gives it one in the app's language, as `aria-label`. */
function ComboboxClear({ className, ...props }: React.ComponentProps<'button'>) {
	const { onValueChange, multiple, disabled, readOnly } = useComboboxContext();
	return (
		<button
			type="button"
			className={cn('text-muted-foreground inline-flex size-7 items-center justify-center', className)}
			onClick={() => {
				if (!readOnly && !disabled) onValueChange(multiple ? [] : null);
			}}
			disabled={disabled}
			{...props}
		>
			<X className="size-4" />
		</button>
	);
}

/** What names the popup and its list. */
type PopupLabelProps = {
	/** The id of the field's label, which names the popup and its list in the app's own language. */
	labelId?: string;
};

/**
 * The popup, with the search, around what the caller puts in it: its empty state and its list, as in the Base UI port.
 *
 * @remarks cmdk names its list "Suggestions" unless it is given a `label`, so a `labelId` empties that name too.
 */
function ComboboxContent({
	className,
	children,
	anchor: _anchor,
	labelId,
	...props
}: React.ComponentProps<'div'> & PopupLabelProps & { anchor?: React.RefObject<HTMLDivElement | null> }) {
	return (
		<PopoverContent
			aria-labelledby={labelId}
			className={cn('w-[var(--radix-popover-trigger-width)] p-0', className)}
			align="start"
			{...props}
		>
			<Command shouldFilter>
				<CommandInput placeholder="Search..." />
				<CommandList aria-labelledby={labelId} label={labelId ? '' : undefined}>
					{children}
				</CommandList>
			</Command>
		</PopoverContent>
	);
}

/** Lists the combobox's items, each as `children` renders it, or as a {@link ComboboxItem} with its label. */
function ComboboxList<T = unknown>({
	className,
	children,
}: {
	className?: string;
	/** `T` is what the caller annotates its item with, `unknown` when it does not: the items are the root's. */
	children?: (item: T, index: number) => React.ReactNode;
}) {
	const { items, itemToStringValue, itemToStringLabel } = useComboboxContext();

	return (
		<CommandGroup className={cn('max-h-60 overflow-y-auto', className)}>
			{items.map((item, index) => {
				if (children) return children(item as T, index);
				const itemKey = itemToStringValue ? itemToStringValue(item) : String(item);
				return (
					<ComboboxItem key={itemKey} value={item}>
						{itemToStringLabel?.(item) ?? itemKey}
					</ComboboxItem>
				);
			})}
		</CommandGroup>
	);
}

/**
 * The option of the item `value`, which selects it and marks it selected.
 *
 * @remarks Its props, such as `aria-labelledby` and `aria-describedby`, go on the element with the `option` role. The search matches the item's label, whatever else the option shows. A locked combobox's option selects nothing: it stays mounted while the popup that locking closed leaves the screen. cmdk's `aria-selected` marks the highlighted option and cmdk reads it back to move and pick by keyboard, so it cannot mean chosen: in a multiple combobox `aria-checked` does, and the list is not `aria-multiselectable`, which would have the highlighted option announced as chosen and the chosen ones as not.
 */
function ComboboxItem({
	className,
	children,
	value: item,
	...props
}: Omit<React.ComponentProps<typeof CommandItem>, 'value' | 'onSelect' | 'keywords'> & { value: unknown }) {
	const { multiple, value, onValueChange, itemToStringValue, itemToStringLabel, setOpen, disabled, readOnly } =
		useComboboxContext();
	const keyOf = (entry: unknown) => (itemToStringValue ? itemToStringValue(entry) : String(entry));
	const itemKey = keyOf(item);
	const label = itemToStringLabel?.(item);
	const isSelected = multiple
		? ((value as unknown[]) ?? []).some((entry) => keyOf(entry) === itemKey)
		: value != null && keyOf(value) === itemKey;

	return (
		<CommandItem
			className={className}
			aria-checked={multiple ? isSelected : undefined}
			{...props}
			value={itemKey}
			keywords={label === undefined ? undefined : [label]}
			onSelect={() => {
				if (disabled || readOnly) return;
				if (multiple) {
					const current = (value as unknown[]) ?? [];
					onValueChange(
						isSelected ? current.filter((entry) => keyOf(entry) !== itemKey) : [...current, item],
					);
				} else {
					onValueChange(item);
					setOpen(false);
				}
			}}
		>
			{children}
			{isSelected ? <Check className="ml-auto size-4" /> : null}
		</CommandItem>
	);
}

function ComboboxEmpty({ className, children, ...props }: React.ComponentProps<'div'>) {
	return (
		<CommandEmpty className={cn('text-muted-foreground px-2 py-1.5 text-sm', className)} {...props}>
			{children ?? 'No options found.'}
		</CommandEmpty>
	);
}

function ComboboxValue({ ...props }: React.ComponentProps<'span'>) {
	return <span {...props} />;
}

/**
 * The box of the chips, their input and the button of the list.
 *
 * @remarks It anchors the popup: with the input in the chips there is no trigger around them to position it by, and an
 * unanchored popup is drawn off the screen.
 */
function ComboboxChips({ className, children, labelId, ...props }: React.ComponentProps<'div'> & TriggerLabelProps) {
	const { disabled, setOpen } = useComboboxContext();
	return (
		<PopoverAnchor asChild>
			<div className="relative flex items-center">
				<div
					className={cn(
						'border-input bg-background flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border px-2 py-1 pr-9 transition-colors outline-none focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
						disabled && 'opacity-50',
						className,
					)}
					onClick={() => setOpen(true)}
					data-slot="combobox-chips"
					{...props}
					data-combobox-chips=""
				>
					{children}
				</div>
				<ComboboxTrigger className="absolute right-1" aria-labelledby={labelId} />
			</div>
		</PopoverAnchor>
	);
}

/**
 * The chip of one chosen value, with its remove button.
 *
 * @remarks
 * A chip given its `value` removes that entry of the combobox's value. Without one it removes the entry at its own
 * place among the chips, which holds while they render in the order of the value. Its text is no part of either: a
 * label differs from its value, and two options may share one.
 */
function ComboboxChip({
	className,
	children,
	value: chipValue,
	onRemove,
	removeDisabled,
	...props
}: React.ComponentProps<'span'> & {
	/** The entry of the combobox's value this chip stands for. */
	value?: unknown;
	/** Called when the chip's button has removed its entry. */
	onRemove?: () => void;
	removeDisabled?: boolean;
}) {
	const { onValueChange, value, multiple, disabled, readOnly, itemToStringValue } = useComboboxContext();

	const isOwn = (entry: unknown) =>
		Object.is(entry, chipValue) ||
		(itemToStringValue !== undefined && itemToStringValue(entry) === itemToStringValue(chipValue));

	const remove = (chip: Element | null) => {
		if (!multiple) return;
		const chips = chip?.closest('[data-combobox-chips]')?.querySelectorAll('[data-combobox-chip]');
		const place = Array.from(chips ?? []).indexOf(chip as Element);
		const current = (value as unknown[]) ?? [];
		const next = current.filter((entry, position) =>
			chipValue === undefined ? position !== place : !isOwn(entry),
		);
		if (next.length === current.length) return;
		onValueChange(next);
		onRemove?.();
	};

	return (
		<span
			className={cn('bg-muted inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs', className)}
			data-slot="combobox-chip"
			{...props}
			data-combobox-chip=""
		>
			{children}
			<button
				type="button"
				aria-label="Remove"
				className="text-muted-foreground hover:text-foreground"
				disabled={disabled || readOnly || removeDisabled}
				onClick={(event) => {
					event.stopPropagation();
					remove(event.currentTarget.closest('[data-combobox-chip]'));
				}}
			>
				<X className="size-3" />
			</button>
		</span>
	);
}

function ComboboxChipsInput({ className, placeholder, onBlur, onFocus, ...props }: React.ComponentProps<'input'>) {
	const { id, setOpen, disabled, readOnly } = useComboboxContext();

	return (
		<input
			id={id}
			className={cn(
				'min-w-16 flex-1 border-0 bg-transparent p-0 text-sm shadow-none outline-none focus:ring-0',
				className,
			)}
			placeholder={placeholder}
			disabled={disabled}
			readOnly={readOnly}
			onFocus={(event) => {
				setOpen(true);
				onFocus?.(event);
			}}
			onBlur={onBlur}
			{...props}
		/>
	);
}

function useComboboxAnchor() {
	return React.useRef<HTMLDivElement | null>(null);
}

export {
	Combobox,
	ComboboxInput,
	ComboboxTrigger,
	ComboboxClear,
	ComboboxContent,
	ComboboxList,
	ComboboxItem,
	ComboboxEmpty,
	ComboboxValue,
	ComboboxChips,
	ComboboxChip,
	ComboboxChipsInput,
	useComboboxAnchor,
};
