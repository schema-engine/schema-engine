import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { combineHandlers, useFormField } from '@schema-engine/forms-react/hooks';
import type { BoundProps } from '@schema-engine/forms';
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

/** The value of the option a key stands for, as the option declares it: a number stays a number. */
function optionValueOf(options: readonly SelectOption[], key: string) {
	return options.find((option) => optionKey(option) === key)?.value ?? key;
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
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});
	const isMultiple = Boolean(config.multiple);
	/** Disabled or read-only: the list closes, and a pick or a chip's remove calls nothing. */
	const locked = Boolean(fieldProps.disabled || fieldProps.readOnly);
	const [open, setOpen] = useState(false);
	const [wasLocked, setWasLocked] = useState(locked);
	if (locked !== wasLocked) {
		setWasLocked(locked);
		if (locked) setOpen(false);
	}
	/** A value shows the option spelled like it as chosen, as a native select does, whatever type each is. */
	const isOption = (item: unknown) => config.options.some((option) => optionKey(option) === String(item));
	const held: Array<string | number> = isMultiple && Array.isArray(value) ? value : [];
	const isHeld = (key: string) => held.some((item) => String(item) === key);
	const selectedOptions = config.options.filter((option) => isHeld(optionKey(option)));
	const selectValue = isOption(value) ? String(value) : '';
	const selectedLabel = config.options.find((option) => optionKey(option) === selectValue)?.label;
	const fieldLabelId = `${config.id}-label`;
	const Item = isMultiple ? MultipleSelectItem : SelectItem;

	/**
	 * What a pick writes for the choices it holds: the value each one's option declares. Once the list is the one the
	 * form checks against, a choice no enabled option is spelled like is left out, since it cannot be unchosen; until
	 * then the list that follows may offer it.
	 */
	const current = ((config as Partial<BoundProps<'options'>>).derived?.options?.status ?? 'ready') === 'ready';
	const written = (items: Array<string | number>) =>
		items.flatMap((item) => {
			const picked = config.options.find((option) => !option.disabled && String(option.value) === String(item));
			return picked ? [picked.value] : current ? [] : [item];
		});

	/** Writes a choice and tells the element's own `onChange`, or does neither while the field is locked. */
	const commit = (next: string | number | Array<string | number>) => {
		if (!locked) combineHandlers(onChange, propsOnChange)(next);
	};
	const commitMultiple = (next: Array<string | number>) => commit(written(next));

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
									aria-disabled={locked || undefined}
									className="text-muted-foreground hover:text-foreground aria-disabled:opacity-50"
									onPointerDown={(event) => {
										event.preventDefault();
										event.stopPropagation();
									}}
									onClick={(event) => {
										event.preventDefault();
										event.stopPropagation();
										commitMultiple(held.filter((item) => String(item) !== optionKey(option)));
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
		const isSelected = isHeld(key);
		const labelId = option.description ? `${config.id}-option-${index}-label` : undefined;
		const descriptionId = option.description ? `${config.id}-option-${index}-description` : undefined;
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
			htmlFor={config.id}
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
					onValueChange={(keys) =>
						commitMultiple(keys.map((key) => held.find((item) => String(item) === key) ?? key))
					}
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
					onValueChange={(nextValue) => commit(optionValueOf(config.options, String(nextValue)))}
					open={open}
					onOpenChange={setOpen}
					disabled={fieldProps.disabled}
				>
					{trigger}
					<SelectContent>{items}</SelectContent>
				</Select>
			)}
		</FieldGroup>
	);
}
