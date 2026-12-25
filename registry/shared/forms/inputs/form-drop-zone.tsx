import { useEffect, useRef, useState } from 'react';
import { Dropzone, DropzoneContent, DropzoneEmptyState } from '@/components/ui/schema-engine/components/drop-zone';
import { FieldGroup } from '@/components/ui/schema-engine/components/field';
import { useFormField } from '@schema-engine/forms-react/hooks';
import type { DropZoneFieldProps } from './form-drop-zone.types';

/** Whether two values are the same file list, or the same value otherwise. */
function sameValue(a: unknown, b: unknown): boolean {
	return (
		a === b ||
		(Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => item === b[i]))
	);
}

/**
 * A file input whose zone explains a file it did not take.
 *
 * @remarks
 * A refused file leaves the value as it was, so the form holds nothing to validate and no error of its own. The zone's
 * reason is kept here with the value it was refused against and shown as the field's error only while the field still
 * holds that value, so a later selection, a reset to another value or a value set from code ends it. A reset of an
 * empty field to empty changes nothing, so it keeps the message. A form error of the field (a required file after a
 * failed submit) shows instead of the reason, which alone is no validation error and never blocks a submit.
 *
 * A selection can take some files and refuse others in one event, `onDrop` and then `onError`. The refusal is then
 * made against the files just taken, which `taken` holds until the render that follows, since `value` is still the
 * earlier one when `onError` runs.
 */
export function FormDropZone({ onChange: propsOnChange, onDropChange, ...config }: DropZoneFieldProps) {
	const { focusProps, value, error, errorProps, descriptionProps, onChange, fieldProps, required, containerStyles } =
		useFormField(config, {
			controlled: true,
			onChange: propsOnChange,
		});
	const [refusal, setRefusal] = useState<{ message: string; value: unknown }>();
	const taken = useRef<File[]>(undefined);
	useEffect(() => {
		taken.current = undefined;
	});

	const { accept, maxSize, minSize, maxFiles, disabled } = config;

	const normalizedValue = Array.isArray(value) ? value : undefined;

	const handleDrop = (acceptedFiles: File[]) => {
		taken.current = acceptedFiles;
		onChange(acceptedFiles);
		onDropChange?.(acceptedFiles);
	};

	const refused = refusal && sameValue(refusal.value, value) && !error ? refusal.message : undefined;
	const shownErrorProps = refused ? { id: `${fieldProps.id}-error`, role: 'alert' as const } : errorProps;
	const describedBy = [fieldProps['aria-describedby'], refused ? shownErrorProps?.id : undefined]
		.filter(Boolean)
		.join(' ');

	return (
		<FieldGroup
			focusProps={focusProps}
			label={config.label || config.name}
			htmlFor={fieldProps.id}
			hiddenLabel={!config.label}
			required={required}
			description={config.description}
			descriptionProps={descriptionProps}
			error={error ?? refused}
			errorProps={shownErrorProps}
			style={containerStyles}
		>
			<Dropzone
				{...fieldProps}
				aria-invalid={refused ? true : fieldProps['aria-invalid']}
				aria-describedby={describedBy || undefined}
				accept={accept}
				maxSize={maxSize}
				minSize={minSize}
				maxFiles={maxFiles}
				disabled={disabled}
				src={normalizedValue}
				onDrop={handleDrop}
				onError={(reason) => setRefusal({ message: reason.message, value: taken.current ?? value })}
			>
				<DropzoneEmptyState />
				<DropzoneContent />
			</Dropzone>
		</FieldGroup>
	);
}
