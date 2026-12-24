'use client';

import { format, subMonths } from 'date-fns';
import { CalendarIcon, CheckIcon, ChevronDownIcon, ChevronUpIcon } from 'lucide-react';
import type { DateValue } from '@internationalized/date';
import type { RangeValue } from 'react-aria-components';
import { useRef, useState, useSyncExternalStore, type ComponentProps } from 'react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverTrigger } from '@/components/ui/popover';
import { RangeCalendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { DateInput } from '@/components/ui/schema-engine/components/date-input';
import {
	fromCalendarDate,
	INVALID_CLASSES,
	isInvalid,
	isoToCalendarDate,
	toCalendarDate,
} from '@/components/ui/schema-engine/components/date-picker';
import {
	DATE_RANGE_PRESETS,
	getDateRangePreset,
	matchDateRangePreset,
} from '@/components/ui/schema-engine/components/date-range-presets';
import {
	parseDateRange,
	toDateRangeValue,
	type DateRangeValue,
} from '@/components/ui/schema-engine/components/date-utils';

type DraftRange = {
	from: Date;
	to: Date | undefined;
};

type DateRangePickerProps = Omit<ComponentProps<typeof Button>, 'onChange' | 'value' | 'isDisabled'> & {
	disabled?: boolean;
	/** Whether the field is required: an optional one offers Clear in its popover. */
	required?: boolean;
	'aria-readonly'?: ComponentProps<'button'>['aria-readonly'];
	'aria-invalid'?: ComponentProps<'button'>['aria-invalid'];
	value?: DateRangeValue;
	onChange?: (value: DateRangeValue) => void;
	placeholder?: string;
	dateFormat?: string;
	min?: string;
	max?: string;
	numberOfMonths?: number;
	presets?: boolean;
	/**
	 * Keeps the calendar closed, while the trigger stays focusable.
	 *
	 * @remarks The `aria-readonly` a field passes is dropped: the trigger is a `button`, a role it does not apply to.
	 */
	readOnly?: boolean;
};

function formatRangeLabel(value: DateRangeValue | undefined, dateFormat: string) {
	const { from, to } = parseDateRange(value);
	if (from && to) {
		return `${format(from, dateFormat)} - ${format(to, dateFormat)}`;
	}
	if (from) {
		return format(from, dateFormat);
	}
	return '';
}

function toDraftRange(value: DateRangeValue | undefined): DraftRange | undefined {
	const { from, to } = parseDateRange(value);
	if (!from) {
		return undefined;
	}
	return { from, to };
}

/** Identity of the authored range while the popover is closed; `null` while open. */
function rangeKey(value: DateRangeValue | undefined, open: boolean): string | null {
	return open ? null : `${value?.from ?? ''}|${value?.to ?? ''}`;
}

function rangesEqual(left?: DraftRange, right?: DraftRange) {
	if (!left || !right) {
		return left === right;
	}

	return left.from.getTime() === right.from.getTime() && (left.to?.getTime() ?? 0) === (right.to?.getTime() ?? 0);
}

const COMPACT_QUERY = '(max-width: 959px)';

function subscribeCompact(onStoreChange: () => void) {
	const query = window.matchMedia(COMPACT_QUERY);
	query.addEventListener('change', onStoreChange);
	return () => query.removeEventListener('change', onStoreChange);
}

/**
 * Whether the popover should show a single month.
 *
 * @remarks
 * Read as an external store so the server render and the first client render
 * agree, instead of branching on `typeof window` in a state initializer.
 */
function useCompactLayout(): boolean {
	return useSyncExternalStore(
		subscribeCompact,
		() => window.matchMedia(COMPACT_QUERY).matches,
		() => false,
	);
}

/**
 * Range picker whose popover edits a draft before committing it.
 *
 * @remarks
 * Written against the shadcn React Aria `popover` and `range-calendar`. The calendar reports a range once both ends are
 * picked, so Apply keeps the last complete draft while a first click waits for its second.
 *
 * `value` is re-adopted during render whenever the popover is closed, which
 * matches the previous effect without the extra committed render. While the
 * popover is open {@link rangeKey} returns `null`, so an in-progress draft is
 * never overwritten.
 *
 * React Aria's `Button` does not follow every change of its `id`, so `render` writes the current one and the popover is
 * named by it: an `id` that changes while the picker is on the page still is the one the label's `for` names.
 */
function DateRangePicker({
	id,
	className,
	value,
	onChange,
	placeholder = 'Pick a date range',
	dateFormat = 'LLL dd, y',
	disabled,
	required,
	'aria-invalid': ariaInvalid,
	min,
	max,
	numberOfMonths = 2,
	presets = true,
	readOnly,
	'aria-readonly': _ariaReadOnly,
	...props
}: DateRangePickerProps) {
	const [open, setOpen] = useState(false);
	const [draft, setDraft] = useState<DraftRange | undefined>(() => toDraftRange(value));
	const [syncedValue, setSyncedValue] = useState(() => rangeKey(value, false));
	const openedDraftRef = useRef<DraftRange | undefined>(undefined);
	const [today] = useState(() => new Date());
	const compact = useCompactLayout();
	const label = formatRangeLabel(value, dateFormat);
	const months = compact ? 1 : numberOfMonths;

	const valueKey = rangeKey(value, open);
	if (valueKey !== syncedValue) {
		setSyncedValue(valueKey);
		if (!open) {
			setDraft(toDraftRange(value));
		}
	}

	const selectedPreset =
		draft?.from && draft.to ? matchDateRangePreset({ from: draft.from, to: draft.to }) : undefined;

	const openPopover = (nextOpen: boolean) => {
		if (nextOpen && readOnly) {
			return;
		}
		if (nextOpen) {
			const nextDraft = toDraftRange(value);
			setDraft(nextDraft);
			openedDraftRef.current = nextDraft;
		} else if (!rangesEqual(draft, openedDraftRef.current)) {
			setDraft(openedDraftRef.current);
		}
		setOpen(nextOpen);
	};

	const applyRange = () => {
		if (!draft?.from) {
			return;
		}
		onChange?.(
			toDateRangeValue({
				from: draft.from,
				to: draft.to ?? draft.from,
			}),
		);
		setOpen(false);
	};

	const clearRange = () => {
		onChange?.({});
		setOpen(false);
	};

	const setPreset = (presetName: string) => {
		const next = getDateRangePreset(presetName);
		setDraft({ from: next.from, to: next.to });
	};

	return (
		<PopoverTrigger isOpen={open} onOpenChange={openPopover}>
			<Button
				data-se-control
				{...props}
				id={id}
				render={(buttonProps) => <button {...buttonProps} id={id ?? buttonProps.id} />}
				variant="outline"
				isDisabled={disabled}
				data-empty={!label}
				data-invalid={isInvalid(ariaInvalid) ? '' : undefined}
				className={cn(
					'w-full justify-start gap-2 px-2.5 text-left font-normal data-[empty=true]:text-muted-foreground',
					INVALID_CLASSES,
					className,
				)}
			>
				<CalendarIcon />
				<span className="truncate">{label || placeholder}</span>
				{open ? (
					<ChevronUpIcon className="ml-auto size-4 opacity-60" />
				) : (
					<ChevronDownIcon className="ml-auto size-4 opacity-60" />
				)}
			</Button>
			<Popover aria-labelledby={id} className="w-auto overflow-y-auto p-0" placement="bottom start">
				<div className="flex flex-col gap-3 p-3">
					<div className="flex flex-wrap items-center gap-2">
						<DateInput
							value={draft?.from}
							disabled={disabled}
							onChange={(from) => {
								setDraft((current) => {
									const to = current?.to && from > current.to ? from : (current?.to ?? from);
									return { from, to };
								});
							}}
						/>
						<span className="text-muted-foreground text-sm">–</span>
						<DateInput
							value={draft?.to ?? draft?.from}
							disabled={disabled}
							onChange={(to) => {
								setDraft((current) => {
									if (!current?.from) {
										return { from: to, to };
									}
									const from = to < current.from ? to : current.from;
									return { from, to };
								});
							}}
						/>
					</div>

					{presets && compact ? (
						<div className="flex flex-wrap gap-2">
							{DATE_RANGE_PRESETS.map((preset) => (
								<Button
									key={preset.name}
									size="sm"
									variant={selectedPreset === preset.name ? 'default' : 'outline'}
									onPress={() => setPreset(preset.name)}
								>
									{preset.label}
								</Button>
							))}
						</div>
					) : null}

					<div className="flex gap-3">
						<div className="flex flex-col">
							<RangeCalendar
								numberOfMonths={months}
								value={
									draft?.from
										? {
												start: toCalendarDate(draft.from),
												end: toCalendarDate(draft.to ?? draft.from),
											}
										: null
								}
								defaultFocusedValue={toCalendarDate(
									draft?.from ?? subMonths(today, months > 1 ? 1 : 0),
								)}
								minValue={isoToCalendarDate(min)}
								maxValue={isoToCalendarDate(max)}
								onChange={(range: RangeValue<DateValue> | null) => {
									if (range) {
										setDraft({
											from: fromCalendarDate(range.start),
											to: fromCalendarDate(range.end),
										});
									}
								}}
							/>
						</div>

						{presets && !compact ? (
							<div className="flex w-40 flex-col gap-1 border-l border-border pl-3">
								{DATE_RANGE_PRESETS.map((preset) => (
									<Button
										key={preset.name}
										variant="ghost"
										className={cn(
											'justify-start px-2 font-normal',
											selectedPreset === preset.name && 'bg-accent text-accent-foreground',
										)}
										onPress={() => setPreset(preset.name)}
									>
										<span className="flex-1 text-left">{preset.label}</span>
										{selectedPreset === preset.name ? <CheckIcon className="size-4" /> : null}
									</Button>
								))}
							</div>
						) : null}
					</div>

					<div className="flex justify-end gap-2 border-t border-border pt-3">
						{!required && label ? (
							<Button variant="ghost" className="mr-auto" onPress={clearRange}>
								Clear
							</Button>
						) : null}
						<Button variant="ghost" onPress={() => openPopover(false)}>
							Cancel
						</Button>
						<Button isDisabled={!draft?.from} onPress={applyRange}>
							Apply
						</Button>
					</div>
				</div>
			</Popover>
		</PopoverTrigger>
	);
}

export { DateRangePicker };
export type { DateRangeValue };
