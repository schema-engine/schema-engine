import type { ComponentProps, ReactNode } from 'react';
import { createContext, useContext } from 'react';
import { splitExtras, type StubExtras } from './props';

type SelectValueHeld = string | string[];

const SelectContext = createContext<{
	value?: SelectValueHeld;
	onValueChange?: (value: SelectValueHeld) => void;
}>({});

type SelectProps = {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	disabled?: boolean;
	children?: ReactNode;
} & (
	| { multiple?: false; value?: string; defaultValue?: string; onValueChange?: (value: string) => void }
	| { multiple: true; value?: string[]; defaultValue?: string[]; onValueChange?: (value: string[]) => void }
);

export function Select({ value, onValueChange, children }: SelectProps) {
	return (
		<SelectContext.Provider
			value={{ value, onValueChange: onValueChange as ((value: SelectValueHeld) => void) | undefined }}
		>
			{children}
		</SelectContext.Provider>
	);
}

export function SelectTrigger({ children, ...props }: ComponentProps<'button'> & StubExtras) {
	const { extras, rest } = splitExtras(props);
	if (extras.render) return <>{extras.render(rest)}</>;
	return (
		<button type="button" {...rest}>
			{children}
		</button>
	);
}

export function SelectValue({ placeholder, children }: { placeholder?: ReactNode; children?: ReactNode }) {
	const { value } = useContext(SelectContext);
	return <span>{children ?? value ?? placeholder}</span>;
}

export function SelectContent({
	children,
	alignItemWithTrigger: _alignItemWithTrigger,
	position: _position,
	...props
}: ComponentProps<'div'> & StubExtras & { alignItemWithTrigger?: boolean; position?: 'item-aligned' | 'popper' }) {
	const { rest } = splitExtras(props);
	return (
		<div role="listbox" {...rest}>
			{children}
		</div>
	);
}

export function SelectItem({
	value,
	disabled,
	children,
	...props
}: ComponentProps<'div'> & StubExtras & { value: string; disabled?: boolean }) {
	const context = useContext(SelectContext);
	const { rest } = splitExtras(props);

	return (
		<div
			role="option"
			aria-selected={Array.isArray(context.value) ? context.value.includes(value) : context.value === value}
			aria-disabled={disabled}
			{...rest}
			onClick={() => {
				const held = context.value;
				if (!Array.isArray(held)) return context.onValueChange?.(value);
				context.onValueChange?.(
					held.includes(value) ? held.filter((item) => item !== value) : [...held, value],
				);
			}}
		>
			{children}
		</div>
	);
}
