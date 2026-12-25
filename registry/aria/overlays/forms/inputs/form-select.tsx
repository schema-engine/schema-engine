import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Text } from 'react-aria-components';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import { findChoiceOption, hasSettledOptions, isSameChoice, pickChoiceValues } from '@schema-engine/forms';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { SelectFieldProps, SelectOption } from '@/components/schema-engine/forms/inputs/form-select.types';

function optionKey(option: SelectOption) {
	return String(option.value);
}

/**
 * A select, or a multiple one with a chip for each choice.
 *
 * @remarks React Aria's `Button` does not follow every change of its `id`, so the trigger's `render` writes the current one, which the label's `for` names.
 */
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
	const held: Array<string | number> = isMultiple && Array.isArray(value) ? value : [];
	const isHeld = (option: SelectOption) => held.some((item) => isSameChoice(item, option.value));
	const selectedOptions = config.options.filter(isHeld);
	/** A value shows the option spelled like it as chosen, as a native select does, whatever type each is. */
	const selected = findChoiceOption(config.options, value);
	const selectValue = selected ? String(value) : '';
	const selectedLabel = selected?.label;
	const labelId = `${fieldProps.id}-label`;

	const settled = hasSettledOptions(config);
	const commitMultiple = (keys: Array<string | number>) =>
		onChange(pickChoiceValues(config.options, held, keys, settled));
	/** A chip stays put in a locked field, and while a list that is not settled disables its option. */
	const isKept = (option: SelectOption) => locked || (!settled && Boolean(option.disabled));

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={fieldProps.id}
			labelId={labelId}
			hiddenLabel={!config.label}
			required={required}
			description={config.description}
			descriptionProps={descriptionProps}
			error={error}
			errorProps={errorProps}
			style={containerStyles}
		>
			<Select
				aria-labelledby={labelId}
				{...(isMultiple
					? {
							selectionMode: 'multiple' as const,
							value: held.map(String),
							onChange: commitMultiple,
						}
					: {
							selectedKey: selectValue || null,
							onSelectionChange: (key: string | number | null) =>
								onChange(findChoiceOption(config.options, key ?? '')?.value ?? String(key ?? '')),
						})}
				isOpen={open}
				onOpenChange={setOpen}
				isDisabled={fieldProps.disabled}
				isInvalid={fieldProps['aria-invalid']}
				placeholder={config.placeholder}
			>
				<SelectTrigger
					data-se-control={isMultiple ? undefined : ''}
					{...fieldProps}
					render={(buttonProps) => <button {...buttonProps} id={fieldProps.id} />}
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
												commitMultiple(
													held.filter((item) => !isSameChoice(item, option.value)),
												);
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
						<SelectValue>
							{({ isPlaceholder, defaultChildren }) => (isPlaceholder ? defaultChildren : selectedLabel)}
						</SelectValue>
					)}
				</SelectTrigger>
				<SelectContent>
					{config.options.map((option) => {
						const key = optionKey(option);
						const isSelected = isHeld(option);
						const text = (
							<span className="grid">
								<Text slot="label">{option.label}</Text>
								{option.description ? (
									<Text slot="description" className="text-muted-foreground text-xs">
										{option.description}
									</Text>
								) : null}
							</span>
						);
						return (
							<SelectItem
								key={key}
								id={key}
								textValue={option.label}
								isDisabled={option.disabled}
								className={isMultiple ? 'pr-2 [&_.absolute]:hidden' : undefined}
							>
								{isMultiple ? (
									<span className="flex items-center gap-2">
										<span
											className={`flex size-3.5 items-center justify-center rounded-sm border ${
												isSelected
													? 'border-primary bg-primary text-primary-foreground'
													: 'border-input'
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
							</SelectItem>
						);
					})}
				</SelectContent>
			</Select>
		</FieldGroup>
	);
}
