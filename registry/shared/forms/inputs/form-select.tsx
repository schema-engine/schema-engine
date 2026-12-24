import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import { findChoiceOption, hasSettledOptions, isSameChoice, pickChoiceValues } from '@schema-engine/forms';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
	MultipleSelect,
	MultipleSelectContent,
	MultipleSelectItem,
} from '@/components/ui/schema-engine/components/multiple-select';
import type { SelectFieldProps, SelectOption } from './form-select.types';

function optionKey(option: SelectOption) {
	return String(option.value);
}

export function FormSelect({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: SelectFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});
	const isMultiple = Boolean(config.multiple);
	/** Disabled or read-only: the list closes and a chip's Remove button says it is disabled. */
	const locked = Boolean(fieldProps.disabled || fieldProps.readOnly);
	const [open, setOpen] = useState(false);
	const [wasLocked, setWasLocked] = useState(locked);
	if (locked !== wasLocked) {
		setWasLocked(locked);
		if (locked) setOpen(false);
	}
	/**
	 * Base UI writes a value of its own when the held one leaves its mounted list. A list that changes while closed is
	 * mounted anew, so it has nothing to compare; one that changes while open stays, or it would lose the focus and
	 * close, and `pick` refuses the write.
	 */
	const offered = JSON.stringify(config.options.map((option) => option.value));
	const [list, setList] = useState({ offered, key: 0 });
	if (list.offered !== offered) setList({ offered, key: open ? list.key : list.key + 1 });
	const held: Array<string | number> = isMultiple && Array.isArray(value) ? value : [];
	const isHeld = (option: SelectOption) => held.some((item) => isSameChoice(item, option.value));
	const selectedOptions = config.options.filter(isHeld);
	/** A value shows the option spelled like it as chosen, as a native select does, whatever type each is. */
	const selected = findChoiceOption(config.options, value);
	const selectValue = selected ? String(value) : '';
	const selectedLabel = selected?.label;
	const fieldLabelId = `${fieldProps.id}-label`;
	const Item = isMultiple ? MultipleSelectItem : SelectItem;

	const settled = hasSettledOptions(config);
	const commitMultiple = (keys: Array<string | number>) =>
		onChange(pickChoiceValues(config.options, held, keys, settled));
	/** Base UI gives a `reason` with a value, and no user causes `none` while the list is open. Radix gives no details. */
	const pick = (key: string | null, details?: { reason: string }) => {
		if (open && details?.reason === 'none') return;
		onChange(findChoiceOption(config.options, key)?.value ?? String(key));
	};
	/** A chip stays put in a locked field, and while a list that is not settled disables its option. */
	const isKept = (option: SelectOption) => locked || (!settled && Boolean(option.disabled));

	const trigger = (
		<SelectTrigger
			data-se-control={isMultiple ? undefined : ''}
			{...fieldProps}
			className={isMultiple ? 'h-auto min-h-8 w-full' : undefined}
		>
			{isMultiple ? (
				selectedOptions.length > 0 ? (
					<span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
						{selectedOptions.map((option) => (
							<span
								key={optionKey(option)}
								className="bg-muted inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs"
							>
								{option.label}
								<span
									role="button"
									tabIndex={-1}
									aria-label={`Remove ${option.label}`}
									aria-disabled={isKept(option) || undefined}
									className="text-muted-foreground hover:text-foreground aria-disabled:opacity-50"
									onPointerDown={(event) => {
										event.preventDefault();
										event.stopPropagation();
									}}
									onClick={(event) => {
										event.preventDefault();
										event.stopPropagation();
										if (isKept(option)) return;
										commitMultiple(held.filter((item) => !isSameChoice(item, option.value)));
									}}
								>
									<X className="size-3" />
								</span>
							</span>
						))}
					</span>
				) : (
					<span className="text-muted-foreground">{config.placeholder || 'Select options'}</span>
				)
			) : (
				<SelectValue placeholder={config.placeholder}>{selectedLabel}</SelectValue>
			)}
		</SelectTrigger>
	);
	const items = config.options.map((option, index) => {
		const key = optionKey(option);
		const isSelected = isHeld(option);
		const labelId = option.description ? `${fieldProps.id}-option-${index}-label` : undefined;
		const descriptionId = option.description ? `${fieldProps.id}-option-${index}-description` : undefined;
		const text = (
			<span className="grid">
				<span id={labelId}>{option.label}</span>
				{descriptionId ? (
					<span id={descriptionId} className="text-muted-foreground text-xs">
						{option.description}
					</span>
				) : null}
			</span>
		);
		return (
			<Item
				key={key}
				value={key}
				disabled={option.disabled}
				aria-labelledby={labelId}
				aria-describedby={descriptionId}
				className={isMultiple ? 'pr-2 [&_.absolute]:hidden' : undefined}
			>
				{isMultiple ? (
					<span className="flex items-center gap-2">
						<span
							className={`flex size-3.5 items-center justify-center rounded-sm border ${
								isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-input'
							}`}
							aria-hidden
						>
							{isSelected ? <Check className="size-2.5" /> : null}
						</span>
						{text}
					</span>
				) : (
					text
				)}
			</Item>
		);
	});

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={fieldProps.id}
			labelId={fieldLabelId}
			hiddenLabel={!config.label}
			required={required}
			description={config.description}
			descriptionProps={descriptionProps}
			error={error}
			errorProps={errorProps}
			style={containerStyles}
		>
			{isMultiple ? (
				<MultipleSelect
					value={held.map(String)}
					onValueChange={commitMultiple}
					open={open}
					onOpenChange={setOpen}
					disabled={fieldProps.disabled}
				>
					{trigger}
					<MultipleSelectContent labelId={fieldLabelId}>{items}</MultipleSelectContent>
				</MultipleSelect>
			) : (
				<Select
					value={selectValue}
					onValueChange={pick}
					open={open}
					onOpenChange={setOpen}
					disabled={fieldProps.disabled}
				>
					{trigger}
					<SelectContent key={list.key}>{items}</SelectContent>
				</Select>
			)}
		</FieldGroup>
	);
}
