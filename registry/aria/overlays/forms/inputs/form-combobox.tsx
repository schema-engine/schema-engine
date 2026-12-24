import type * as React from 'react';
import { Text } from 'react-aria-components';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import { findChoiceOption, hasSettledOptions, pickChoiceValues } from '@schema-engine/forms';
import {
	Combobox,
	ComboboxChips,
	ComboboxChip,
	ComboboxChipList,
	ComboboxChipsInput,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
	useComboboxAnchor,
} from '@/components/ui/schema-engine/components/combobox';
import type { ComboboxFieldProps, ComboboxOption } from '@/components/schema-engine/forms/inputs/form-combobox.types';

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
	/** A value shows the option spelled like it as chosen, as a native select does, whatever type each is. */
	const selectedKeys = values.filter((item) => findChoiceOption(config.options, item) !== undefined).map(String);
	const settled = hasSettledOptions(config);
	const anchor = useComboboxAnchor();

	const handleChange = (next: React.Key | null | React.Key[]) => {
		const keys = (next == null ? [] : Array.isArray(next) ? next : [next]).map(String);
		if (isMultiple) {
			onChange(pickChoiceValues(config.options, values, keys, settled));
			return;
		}
		onChange(keys[0] === undefined ? '' : (findChoiceOption(config.options, keys[0])?.value ?? keys[0]));
	};

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={fieldProps.id}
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
				selectionMode={isMultiple ? 'multiple' : 'single'}
				value={isMultiple ? selectedKeys : (selectedKeys[0] ?? null)}
				onChange={handleChange}
				isDisabled={fieldProps.disabled}
				isReadOnly={fieldProps.readOnly}
				isInvalid={fieldProps['aria-invalid']}
				allowsEmptyCollection
				items={config.options}
			>
				{isMultiple ? (
					<div ref={anchor}>
						<ComboboxChips>
							<ComboboxChipList<ComboboxOption> dependencies={[settled]}>
								{(item) => (
									<ComboboxChip id={String(item.value)} removeDisabled={item.disabled && !settled}>
										{item.label}
									</ComboboxChip>
								)}
							</ComboboxChipList>
							<ComboboxChipsInput placeholder={config.placeholder} />
						</ComboboxChips>
					</div>
				) : (
					<ComboboxInput placeholder={config.placeholder || 'Select an option...'} />
				)}
				<ComboboxContent anchor={anchor}>
					<ComboboxList items={config.options}>
						{(item: ComboboxOption) => (
							<ComboboxItem key={String(item.value)} id={String(item.value)} textValue={item.label}>
								<span className="grid">
									<Text slot="label">{item.label}</Text>
									{item.description ? (
										<Text slot="description" className="text-muted-foreground text-xs">
											{item.description}
										</Text>
									) : null}
								</span>
							</ComboboxItem>
						)}
					</ComboboxList>
					<ComboboxEmpty>No options found.</ComboboxEmpty>
				</ComboboxContent>
			</Combobox>
		</FieldGroup>
	);
}
