'use client';

import * as React from 'react';
import {
	Button as ButtonPrimitive,
	ComboBox as ComboBoxPrimitive,
	ComboBoxStateContext,
	ComboBoxValue as ComboBoxValuePrimitive,
	Group,
	Input as InputPrimitive,
	ListBoxItem as ListBoxItemPrimitive,
	ListBox as ListBoxPrimitive,
	Popover as PopoverPrimitive,
	Tag as TagPrimitive,
	TagGroup as TagGroupPrimitive,
	TagList as TagListPrimitive,
	composeRenderProps,
	InputContext,
	useSlottedContext,
	type ButtonProps,
	type ComboBoxValueProps,
	type GroupProps,
	type InputProps,
	type ListBoxItemProps,
	type ListBoxProps,
	type TagListProps,
	type TagProps,
} from 'react-aria-components';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * React Aria's `ComboBox`, which tells its caller of no selection while disabled or read-only.
 *
 * @remarks
 * A popup that locking closed stays on screen while it leaves, and React Aria keeps the options it had, so one can
 * still be pressed. An uncontrolled combobox keeps such a pick itself: pass `value` where that matters.
 */
const Combobox = (({ onChange, onSelectionChange, ...props }: React.ComponentProps<typeof ComboBoxPrimitive>) => {
	const locked = Boolean(props.isDisabled || props.isReadOnly);

	return (
		<ComboBoxPrimitive
			{...props}
			onChange={locked ? undefined : onChange}
			onSelectionChange={locked ? undefined : onSelectionChange}
		/>
	);
}) as typeof ComboBoxPrimitive;

function ComboboxValue({ ...props }: ComboBoxValueProps<object>) {
	return <ComboBoxValuePrimitive {...props} />;
}

/** Whether the combobox around the caller is disabled or read-only, as it tells its input. */
function useComboboxLock() {
	const input = useSlottedContext(InputContext);
	return { disabled: Boolean(input?.disabled), readOnly: Boolean(input?.readOnly) };
}

/** A React Aria `Button`, which the combobox around it wires to its list and names. */
function ComboboxTrigger({
	className,
	children,
	disabled,
	isDisabled,
	...props
}: Omit<ButtonProps, 'className' | 'children'> & {
	className?: string;
	children?: React.ReactNode;
	/** The same as `isDisabled`, as a `button` spells it. */
	disabled?: boolean;
}) {
	return (
		<ButtonPrimitive
			isDisabled={disabled || isDisabled || undefined}
			className={cn('text-muted-foreground inline-flex size-7 items-center justify-center rounded', className)}
			{...props}
		>
			{children}
			<ChevronDown className="size-4" />
		</ButtonPrimitive>
	);
}

/** Clears the value. It has no name of its own: the caller gives it one in the app's language, as `aria-label`. */
function ComboboxClear({ className, ...props }: React.ComponentProps<'button'>) {
	const state = React.useContext(ComboBoxStateContext);
	const { disabled, readOnly } = useComboboxLock();
	if (state?.inputValue === '') {
		return null;
	}

	return (
		<button
			type="button"
			className={cn('text-muted-foreground inline-flex size-7 items-center justify-center', className)}
			disabled={disabled}
			onClick={() => {
				if (!readOnly) state?.setValue(null);
			}}
			{...props}
		>
			<X className="size-4" />
		</button>
	);
}

function ComboboxInput({
	className,
	children,
	disabled = false,
	showTrigger = true,
	showClear = false,
	...props
}: React.ComponentProps<'input'> & {
	showTrigger?: boolean;
	showClear?: boolean;
}) {
	return (
		<div className="relative flex items-center">
			<InputPrimitive
				data-se-control
				className={cn(
					'border-input bg-background h-8 w-full rounded-lg border px-2.5 pr-9 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
					className,
				)}
				disabled={disabled}
				{...props}
			/>
			{showTrigger ? <ComboboxTrigger className="absolute right-1" /> : null}
			{showClear ? <ComboboxClear className="absolute right-8" /> : null}
			{children}
		</div>
	);
}

/**
 * The popup of the list, as wide as its combobox where the viewport has room for it.
 *
 * @remarks
 * React Aria keeps a popup 12px inside the viewport (`containerPadding`), so one held to the width of a full-bleed
 * combobox overflows the page. Focusing an option from the keyboard then scrolls the page sideways, and React Aria
 * closes a list on any scroll; hence the minimum width stops at the room left.
 *
 * React Aria leaves an open list on screen until the next key or blur when its combobox is disabled or turns read-only,
 * so this closes it.
 */
function ComboboxContent({
	className,
	anchor: _anchor,
	...props
}: Omit<React.ComponentProps<typeof PopoverPrimitive>, 'className' | 'children'> & {
	className?: string;
	children?: React.ReactNode;
	anchor?: React.RefObject<HTMLDivElement | null>;
}) {
	const state = React.useContext(ComboBoxStateContext);
	const { disabled, readOnly } = useComboboxLock();
	const locked = disabled || readOnly;
	React.useEffect(() => {
		if (locked) state?.close();
	}, [locked, state]);

	return (
		<PopoverPrimitive
			className={cn(
				'bg-popover text-popover-foreground z-50 min-w-[min(var(--trigger-width),calc(100%-24px))] rounded-md border p-1 shadow-md',
				className,
			)}
			{...props}
		>
			{props.children}
		</PopoverPrimitive>
	);
}

function ComboboxList<T extends object>({ className, children, items, ...props }: ListBoxProps<T>) {
	return (
		<ListBoxPrimitive className={cn('max-h-60 overflow-y-auto', className)} items={items} {...props}>
			{children}
		</ListBoxPrimitive>
	);
}

function ComboboxItem({ className, children, ...props }: ListBoxItemProps) {
	return (
		<ListBoxItemPrimitive
			className={cn(
				'data-[focused]:bg-accent data-[focused]:text-accent-foreground relative flex cursor-default items-center rounded px-2 py-1.5 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
				className,
			)}
			{...props}
		>
			{composeRenderProps(children, (childrenContent, { isSelected }) => (
				<>
					{childrenContent}
					{isSelected ? <Check className="ml-auto size-4" /> : null}
				</>
			))}
		</ListBoxItemPrimitive>
	);
}

function ComboboxEmpty({ className, ...props }: React.ComponentProps<'div'>) {
	return <div className={cn('text-muted-foreground px-2 py-1.5 text-sm', className)} {...props} />;
}

function ComboboxChips({ children, className, ...props }: GroupProps) {
	return (
		<div className="relative flex items-center">
			<Group
				className={cn(
					'border-input bg-background flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border px-2 py-1 pr-9 transition-colors outline-none focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
					className,
				)}
				{...props}
			>
				{children}
			</Group>
			<ComboboxTrigger className="absolute right-1" />
		</div>
	);
}

function ComboboxChipList<T extends object>({
	className,
	...props
}: Omit<TagListProps<T>, 'className'> & { className?: string }) {
	const { disabled, readOnly } = useComboboxLock();

	return (
		<ComboBoxValuePrimitive className="contents">
			{({ selectedItems, state }) => (
				<TagGroupPrimitive
					onRemove={
						disabled || readOnly
							? undefined
							: (keys) => {
									if (Array.isArray(state.value)) {
										state.setValue(state.value.filter((key) => !keys.has(key)));
									}
								}
					}
				>
					<TagListPrimitive
						className={cn('flex flex-wrap gap-1', className)}
						items={selectedItems.filter((item): item is T => item != null)}
						{...props}
					/>
				</TagGroupPrimitive>
			)}
		</ComboBoxValuePrimitive>
	);
}

function ComboboxChip({
	className,
	children,
	showRemove = true,
	removeDisabled,
	...props
}: Omit<TagProps, 'children'> & {
	showRemove?: boolean;
	removeDisabled?: boolean;
	children?: React.ReactNode;
}) {
	const { disabled, readOnly } = useComboboxLock();

	return (
		<TagPrimitive
			className={cn('bg-muted inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs', className)}
			{...props}
		>
			{children}
			{showRemove ? (
				<ButtonPrimitive
					slot="remove"
					isDisabled={disabled || readOnly || removeDisabled || undefined}
					className="text-muted-foreground hover:text-foreground"
				>
					<X className="size-3" />
				</ButtonPrimitive>
			) : null}
		</TagPrimitive>
	);
}

function ComboboxChipsInput({ className, ...props }: InputProps) {
	const state = React.useContext(ComboBoxStateContext);
	const { readOnly } = useComboboxLock();
	return (
		<InputPrimitive
			className={cn(
				'min-w-16 flex-1 border-0 bg-transparent p-0 text-sm shadow-none outline-none focus:ring-0',
				className,
			)}
			onKeyDown={(event) => {
				if (
					event.key === 'Backspace' &&
					!readOnly &&
					event.currentTarget.value === '' &&
					Array.isArray(state?.value) &&
					state.value.length > 0
				) {
					event.preventDefault();
					state.setValue(state.value.slice(0, -1));
				}
			}}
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
	ComboboxChipList,
	ComboboxChipsInput,
	useComboboxAnchor,
};
