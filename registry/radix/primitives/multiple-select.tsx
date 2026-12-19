'use client';

import * as React from 'react';
import { Select, SelectContent, SelectItem } from '@/components/ui/select';

/** The keys of the chosen options, which each item reads to say whether it is one. */
const ChosenKeysContext = React.createContext<readonly string[]>([]);

type MultipleSelectProps = {
	/** The keys of the chosen options. */
	value: string[];
	/** Called with the keys chosen after a pick. */
	onValueChange: (value: string[]) => void;
	/** Whether the list is open. */
	open: boolean;
	onOpenChange: (open: boolean) => void;
	disabled?: boolean;
	children?: React.ReactNode;
};

/**
 * A select of several options over your `ui/select`: the trigger goes in it as in a `Select`.
 *
 * @remarks
 * Radix's select chooses one option, so its own value stays empty and each pick toggles a key of `value`. A pick also
 * asks the list to close, which is refused. A key typed on the closed trigger, which would choose an option unseen,
 * does nothing.
 */
function MultipleSelect({ value, onValueChange, open, onOpenChange, disabled, children }: MultipleSelectProps) {
	const pickingRef = React.useRef(false);

	return (
		<ChosenKeysContext.Provider value={value}>
			<Select
				value=""
				open={open}
				onOpenChange={(next) => {
					if (next || !pickingRef.current) onOpenChange(next);
				}}
				onValueChange={(key) => {
					if (!open) return;
					pickingRef.current = true;
					queueMicrotask(() => {
						pickingRef.current = false;
					});
					onValueChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key]);
				}}
				disabled={disabled}
			>
				{children}
			</Select>
		</ChosenKeysContext.Provider>
	);
}

/**
 * The list of the options.
 *
 * @remarks
 * It drops below the trigger (`position="popper"`): Radix's default lays the chosen option over the trigger's value,
 * and with chips there is neither, so it never places the list nor moves the focus into it.
 */
function MultipleSelectContent({
	labelId,
	children,
}: {
	/** The id of the field's label, which names the list. */
	labelId?: string;
	children?: React.ReactNode;
}) {
	return (
		<SelectContent position="popper" aria-multiselectable aria-labelledby={labelId}>
			{children}
		</SelectContent>
	);
}

/**
 * One option.
 *
 * @remarks Radix marks `aria-selected` only on the chosen option of its one value while it has the focus.
 */
function MultipleSelectItem({ value, ...props }: React.ComponentProps<typeof SelectItem>) {
	const chosen = React.useContext(ChosenKeysContext);

	return <SelectItem {...props} value={value} aria-selected={chosen.includes(value)} />;
}

export { MultipleSelect, MultipleSelectContent, MultipleSelectItem };
