import { Dropzone, DropzoneContent, DropzoneEmptyState } from '@/components/ui/schema-engine/components/drop-zone';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import type { DropZoneFieldProps } from './form-drop-zone.types';

export function FormDropZone({ onChange: propsOnChange, onDropChange, ...config }: DropZoneFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
		});

	const { accept, maxSize, minSize, maxFiles, disabled } = config;

	const normalizedValue = Array.isArray(value) ? value : undefined;

	const handleDrop = (acceptedFiles: File[]) => {
		onChange(acceptedFiles);
		onDropChange?.(acceptedFiles);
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
			<Dropzone
				{...fieldProps}
				accept={accept}
				maxSize={maxSize}
				minSize={minSize}
				maxFiles={maxFiles}
				disabled={disabled}
				src={normalizedValue}
				onDrop={handleDrop}
			>
				<DropzoneEmptyState />
				<DropzoneContent />
			</Dropzone>
		</FieldGroup>
	);
}
