'use client';

import { CalendarDate, type DateValue } from '@internationalized/date';
import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { useState, type ComponentProps } from 'react';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { parseISODate, toISODate } from '@/components/ui/schema-engine/components/date-utils';

/**
 * The destructive border and ring a trigger takes while its field is invalid.
 *
 * @remarks React Aria's `Button` drops `aria-invalid` (it keeps `id`, `data-*` and the labelling attributes), so the pickers read it themselves and set `data-invalid`, which these classes match, as the `aria-invalid:` ones of the Base UI and Radix buttons do.
 */
const INVALID_CLASSES =
	'data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20 dark:data-invalid:border-destructive/50 dark:data-invalid:ring-destructive/40';

/** Whether an `aria-invalid` value says the control is invalid. */
function isInvalid(ariaInvalid: ComponentProps<'button'>['aria-invalid']): boolean {
	return Boolean(ariaInvalid) && ariaInvalid !== 'false';
}

type DatePickerProps = Omit<ComponentProps<typeof Button>, 'onChange' | 'value' | 'isDisabled'> & {
	value?: string;
	onChange?: (value: string) => void;
	placeholder?: string;
	dateFormat?: string;
	min?: string;
	max?: string;
	disabled?: boolean;
	/** Whether the field is required: an optional one offers Clear in its popover. */
	required?: boolean;
	'aria-readonly'?: ComponentProps<'button'>['aria-readonly'];
	'aria-invalid'?: ComponentProps<'button'>['aria-invalid'];
	/**
	 * Keeps the calendar closed, while the trigger stays focusable.
	 *
	 * @remarks The `aria-readonly` a field passes is dropped: the trigger is a `button`, a role it does not apply to.
	 */
	readOnly?: boolean;
};

/** The calendar date of a local `Date`. */
function toCalendarDate(date: Date): CalendarDate {
	return new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** The calendar date of a `yyyy-MM-dd` string, or `undefined` when it holds none. */
function isoToCalendarDate(value: string | undefined): CalendarDate | undefined {
	const date = parseISODate(value);
	return date ? toCalendarDate(date) : undefined;
}

/** The local `Date` of a calendar date the picker reports. */
function fromCalendarDate(value: DateValue): Date {
	return new Date(value.year, value.month - 1, value.day);
}

/**
 * A button that opens a calendar in a popover.
 *
 * @remarks
 * Written against the shadcn React Aria `popover` (a `DialogTrigger` around the trigger and the popover) and its
 * `calendar`, which takes calendar dates. React Aria names the popover by its trigger, so by the field's label, which the
 * config already holds in the app's language.
 * React Aria's `Button` does not follow every change of its `id`, so `render` writes the current one and the popover is
 * named by it: an `id` that changes while the picker is on the page still is the one the label's `for` names.
 */
function DatePicker({
	id,
	className,
	value,
	onChange,
	placeholder = 'Pick a date',
	dateFormat = 'PPP',
	disabled,
	required,
	'aria-invalid': ariaInvalid,
	min,
	max,
	readOnly,
	'aria-readonly': _ariaReadOnly,
	...props
}: DatePickerProps) {
	const [open, setOpen] = useState(false);
	const selected = parseISODate(value);

	return (
		<PopoverTrigger isOpen={open} onOpenChange={(next: boolean) => setOpen(next && !readOnly)}>
			<Button
				data-se-control
				{...props}
				id={id}
				render={(buttonProps) => <button {...buttonProps} id={id ?? buttonProps.id} />}
				variant="outline"
				isDisabled={disabled}
				data-empty={!selected}
				data-invalid={isInvalid(ariaInvalid) ? '' : undefined}
				className={cn(
					'w-full justify-start gap-2 px-2.5 text-left font-normal data-[empty=true]:text-muted-foreground',
					INVALID_CLASSES,
					className,
				)}
			>
				<CalendarIcon />
				{selected ? format(selected, dateFormat) : <span>{placeholder}</span>}
			</Button>
			<Popover aria-labelledby={id} className="w-auto p-0" placement="bottom start">
				<Calendar
					value={isoToCalendarDate(value) ?? null}
					minValue={isoToCalendarDate(min)}
					maxValue={isoToCalendarDate(max)}
					onChange={(date: DateValue | null) => {
						onChange?.(date ? toISODate(fromCalendarDate(date)) : '');
						setOpen(false);
					}}
				/>
				{!required && selected ? (
					<div className="flex justify-end border-t border-border p-2">
						<Button
							variant="ghost"
							onPress={() => {
								onChange?.('');
								setOpen(false);
							}}
						>
							Clear
						</Button>
					</div>
				) : null}
			</Popover>
		</PopoverTrigger>
	);
}

export { DatePicker, fromCalendarDate, INVALID_CLASSES, isInvalid, isoToCalendarDate, toCalendarDate };
