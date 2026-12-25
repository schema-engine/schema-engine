import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import { findChoiceOption, hasSettledOptions, pickChoiceValues } from '@schema-engine/forms';
import {
	Combobox,
	ComboboxChips,
	ComboboxChip,
	ComboboxChipsInput,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
	useComboboxAnchor,
} from '@/components/ui/schema-engine/components/combobox';
import type { ComboboxFieldProps, ComboboxOption } from './form-combobox.types';

/** The value of the chosen option, as the option declares it: a number stays a number. */
function optionValue(item: ComboboxOption | null | undefined) {
	return item == null ? '' : item.value;
}

export function FormCombobox({
	onChange: propsOnChange,
	onBlur: propsOnBlur,
	onFocus: propsOnFocus,
	...config
}: ComboboxFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});
	const isMultiple = Boolean(config.multiple);
	const values = isMultiple ? (Array.isArray(value) ? value : []) : value == null || value === '' ? [] : [value];
	/** A value shows the option spelled like it as chosen, as a native select does. */
	const selected = values
		.map((item) => findChoiceOption(config.options, item))
		.filter((option): option is ComboboxOption => option !== undefined);
	const settled = hasSettledOptions(config);
	const anchor = useComboboxAnchor();
	const fieldLabelId = `${fieldProps.id}-label`;

	const handleValueChange = (nextValue: ComboboxOption | ComboboxOption[] | null) => {
		if (isMultiple) {
			const items = Array.isArray(nextValue) ? nextValue : nextValue ? [nextValue] : [];
			onChange(pickChoiceValues(config.options, values, items.map(optionValue), settled));
			return;
		}
		onChange(optionValue(Array.isArray(nextValue) ? nextValue[0] : nextValue));
	};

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
			<Combobox
				{...fieldProps}
				multiple={isMultiple}
				value={isMultiple ? selected : (selected[0] ?? null)}
				onValueChange={handleValueChange}
				items={config.options}
				itemToStringValue={(item: ComboboxOption) => String(item.value)}
				itemToStringLabel={(item: ComboboxOption) => item.label}
			>
				{isMultiple ? (
					<div ref={anchor}>
						<ComboboxChips labelId={fieldLabelId}>
							{selected.map((item) => (
								<ComboboxChip
									key={String(item.value)}
									value={item}
									removeDisabled={item.disabled && !settled}
								>
									{item.label}
								</ComboboxChip>
							))}
							<ComboboxChipsInput
								aria-labelledby={fieldLabelId}
								aria-describedby={fieldProps['aria-describedby']}
								aria-invalid={fieldProps['aria-invalid']}
								placeholder={config.placeholder}
							/>
						</ComboboxChips>
					</div>
				) : (
					<ComboboxInput
						labelId={fieldLabelId}
						aria-describedby={fieldProps['aria-describedby']}
						aria-invalid={fieldProps['aria-invalid']}
						placeholder={config.placeholder || 'Select an option...'}
					/>
				)}
				<ComboboxContent anchor={anchor} labelId={fieldLabelId}>
					<ComboboxEmpty>No options found.</ComboboxEmpty>
					<ComboboxList>
						{(item: ComboboxOption, index: number) => {
							const labelId = item.description ? `${fieldProps.id}-option-${index}-label` : undefined;
							const descriptionId = item.description
								? `${fieldProps.id}-option-${index}-description`
								: undefined;
							return (
								<ComboboxItem
									key={String(item.value)}
									value={item}
									aria-labelledby={labelId}
									aria-describedby={descriptionId}
								>
									<span className="grid">
										<span id={labelId}>{item.label}</span>
										{descriptionId ? (
											<span id={descriptionId} className="text-muted-foreground text-xs">
												{item.description}
											</span>
										) : null}
									</span>
								</ComboboxItem>
							);
						}}
					</ComboboxList>
				</ComboboxContent>
			</Combobox>
		</FieldGroup>
	);
}
