import { useState } from 'react';
import { Dropzone, DropzoneContent, DropzoneEmptyState } from '@/components/ui/schema-engine/components/drop-zone';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import type { DropZoneFieldProps } from './form-drop-zone.types';

/**
 * A file input whose zone explains a file it did not take.
 *
 * @remarks
 * A refused file leaves the value as it was, so the form holds nothing to validate and no error of its own. The zone's
 * reason is kept here and shown as the field's error until the next selection that takes a file. It speaks for the last
 * selection only, so it is not a validation error and never blocks a submit.
 */
export function FormDropZone({ onChange: propsOnChange, onDropChange, ...config }: DropZoneFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
		});
	const [refusal, setRefusal] = useState<string>();

	const { accept, maxSize, minSize, maxFiles, disabled } = config;

	const normalizedValue = Array.isArray(value) ? value : undefined;

	const handleDrop = (acceptedFiles: File[]) => {
		setRefusal(undefined);
		onChange(acceptedFiles);
		onDropChange?.(acceptedFiles);
	};

	const shownError = refusal ?? error;
	const shownErrorProps = refusal ? { id: `${config.id}-error`, role: 'alert' as const } : errorProps;
	const describedBy = [fieldProps['aria-describedby'], refusal && !errorProps ? shownErrorProps?.id : undefined]
		.filter(Boolean)
		.join(' ');

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={config.id}
			hiddenLabel={!config.label}
			required={required}
			description={config.description}
			descriptionProps={descriptionProps}
			error={shownError}
			errorProps={shownErrorProps}
			style={containerStyles}
		>
			<Dropzone
				{...fieldProps}
				aria-invalid={refusal ? true : fieldProps['aria-invalid']}
				aria-describedby={describedBy || undefined}
				accept={accept}
				maxSize={maxSize}
				minSize={minSize}
				maxFiles={maxFiles}
				disabled={disabled}
				src={normalizedValue}
				onDrop={handleDrop}
				onError={(reason) => setRefusal(reason.message)}
			>
				<DropzoneEmptyState />
				<DropzoneContent />
			</Dropzone>
		</FieldGroup>
	);
}
