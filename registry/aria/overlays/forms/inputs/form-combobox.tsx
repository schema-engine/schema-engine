import type * as React from 'react';
import { Text } from 'react-aria-components';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { combineHandlers, useFormField } from '@schema-engine/forms-react/hooks';
import type { BoundProps } from '@schema-engine/forms';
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

/** The value of the option a key stands for, as the option declares it: a number stays a number. */
function optionValueOf(options: readonly { value: string | number }[], key: string) {
	return options.find((option) => String(option.value) === key)?.value ?? key;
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
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});
	const isMultiple = Boolean(config.multiple);
	const values = isMultiple ? (Array.isArray(value) ? value : []) : value == null || value === '' ? [] : [value];
	/** A value shows the option spelled like it as chosen, as a native select does, whatever type each is. */
	const isOption = (item: unknown) => config.options.some((option) => String(option.value) === String(item));
	const selectedKeys = values.filter(isOption).map(String);
	const anchor = useComboboxAnchor();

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

	const handleChange = (next: React.Key | null | React.Key[]) => {
		const keys = next == null ? [] : Array.isArray(next) ? next : [next];
		const nextValues = keys.map((key) => optionValueOf(config.options, String(key)));
		const unlisted = values.filter((item) => !isOption(item));
		combineHandlers(
			onChange,
			propsOnChange,
		)(isMultiple ? written([...unlisted, ...nextValues]) : (nextValues[0] ?? ''));
	};

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={config.id}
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
							<ComboboxChipList<ComboboxOption>>
								{(item) => <ComboboxChip id={String(item.value)}>{item.label}</ComboboxChip>}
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
