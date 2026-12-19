import * as React from 'react';
import { Check, X } from 'lucide-react';
import { Text } from 'react-aria-components';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { combineHandlers, useFormField } from '@schema-engine/forms-react/hooks';
import type { BoundProps } from '@schema-engine/forms';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { SelectFieldProps, SelectOption } from '@/components/schema-engine/forms/inputs/form-select.types';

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
	const [open, setOpen] = React.useState(false);
	const selectingRef = React.useRef(false);

	const isOption = (item: unknown) => config.options.some((option) => option.value === item);
	const held: Array<string | number> = isMultiple && Array.isArray(value) ? value : [];
	const selectedOptions = config.options.filter((option) => held.includes(option.value));
	const selectValue = isOption(value) ? String(value) : '';
	const labelId = `${config.id}-label`;
	const selectedLabel = config.options.find((option) => option.value === value)?.label;

	/**
	 * Whether a pick may hold `item`: once the list is the one the form checks against, only what can be chosen from it,
	 * since a value it lacks or disables cannot be unchosen. Until then the list that follows may offer it.
	 */
	const current = ((config as Partial<BoundProps<'options'>>).derived?.options?.status ?? 'ready') === 'ready';
	const keeps = (item: unknown) =>
		!current || config.options.some((option) => option.value === item && !option.disabled);

	const commitMultiple = (next: Array<string | number>) => {
		combineHandlers(onChange, propsOnChange)(next.filter(keeps));
	};

	const toggleValue = (key: string) => {
		const nextValue = optionValueOf(config.options, key);
		commitMultiple(held.includes(nextValue) ? held.filter((item) => item !== nextValue) : [...held, nextValue]);
	};

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={config.id}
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
							isOpen: open,
							onOpenChange: (nextOpen: boolean) => {
								if (!nextOpen && selectingRef.current) return;
								setOpen(nextOpen);
							},
							selectedKey: null,
						}
					: { selectedKey: selectValue || null })}
				onSelectionChange={(key: string | number | null) => {
					if (isMultiple) {
						selectingRef.current = true;
						toggleValue(String(key ?? ''));
						requestAnimationFrame(() => {
							selectingRef.current = false;
							setOpen(true);
						});
						return;
					}
					combineHandlers(onChange, propsOnChange)(optionValueOf(config.options, String(key ?? '')));
				}}
				isDisabled={fieldProps.disabled}
				isInvalid={fieldProps['aria-invalid']}
			>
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
											className="text-muted-foreground hover:text-foreground"
											onPointerDown={(event) => {
												event.preventDefault();
												event.stopPropagation();
											}}
											onClick={(event) => {
												event.preventDefault();
												event.stopPropagation();
												commitMultiple(held.filter((item) => item !== option.value));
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
						<SelectValue placeholder={config.placeholder}>
							{({ isPlaceholder, defaultChildren }) => (isPlaceholder ? defaultChildren : selectedLabel)}
						</SelectValue>
					)}
				</SelectTrigger>
				<SelectContent>
					{config.options.map((option) => {
						const key = optionKey(option);
						const isSelected = held.includes(option.value);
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
