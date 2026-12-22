'use client';

import * as React from 'react';
import { Select, SelectContent, SelectItem } from '@/components/ui/select';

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
 * It is Base UI's own multiple select, which marks the chosen options in a multiselectable list and keeps the list open
 * over picks. When the list changes, Base UI also drops the keys it no longer holds, with the reason `none`, which no
 * pick has: what the form holds is the caller's to change, so that write is not passed on.
 */
function MultipleSelect({ onValueChange, ...props }: MultipleSelectProps) {
	return (
		<Select
			multiple
			{...props}
			onValueChange={(value: string[], { reason }) => {
				if (reason !== 'none') onValueChange(value);
			}}
		/>
	);
}

/**
 * The list of the options.
 *
 * @remarks The list is not laid over the trigger, which shows chips rather than one value to lay it on. `labelId` names the list in the Radix port; Base UI takes no name for it through `ui/select`.
 */
function MultipleSelectContent({
	labelId: _labelId,
	children,
}: {
	/** The id of the field's label. */
	labelId?: string;
	children?: React.ReactNode;
}) {
	return <SelectContent alignItemWithTrigger={false}>{children}</SelectContent>;
}

const MultipleSelectItem = SelectItem;

export { MultipleSelect, MultipleSelectContent, MultipleSelectItem };
