import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { combineHandlers, useFormField } from '@schema-engine/forms-react/hooks';
import type { BoundProps } from '@schema-engine/forms';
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
			onFocus: propsOnFocus,
			onBlur: propsOnBlur,
		});
	const isMultiple = Boolean(config.multiple);
	const values = isMultiple ? (Array.isArray(value) ? value : []) : value == null || value === '' ? [] : [value];
	/** The option a value shows as chosen: the one spelled like it, as a native select picks it. */
	const optionOf = (item: unknown) => config.options.find((option) => String(option.value) === String(item));
	const selected = values.map(optionOf).filter((item): item is ComboboxOption => item !== undefined);
	const anchor = useComboboxAnchor();
	const fieldLabelId = `${config.id}-label`;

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

	const handleValueChange = (nextValue: ComboboxOption | ComboboxOption[] | null) => {
		if (isMultiple) {
			const items = Array.isArray(nextValue) ? nextValue : nextValue ? [nextValue] : [];
			const unlisted = values.filter((item) => !optionOf(item));
			combineHandlers(onChange, propsOnChange)(written([...unlisted, ...items.map(optionValue)]));
			return;
		}
		combineHandlers(onChange, propsOnChange)(optionValue(Array.isArray(nextValue) ? nextValue[0] : nextValue));
	};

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
								<ComboboxChip key={String(item.value)} value={item}>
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
							const labelId = item.description ? `${config.id}-option-${index}-label` : undefined;
							const descriptionId = item.description
								? `${config.id}-option-${index}-description`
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
