'use client';

import { UploadIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { createContext, useContext, useId } from 'react';
import { DropZone as DropZonePrimitive, FileTrigger } from 'react-aria-components';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type DropzoneContextType = {
	src?: File[];
	accept?: string;
	maxSize?: number;
	minSize?: number;
	maxFiles?: number;
};

const renderBytes = (bytes: number) => {
	const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
	let size = bytes;
	let unitIndex = 0;
	while (size >= 1024 && unitIndex < units.length - 1) {
		size /= 1024;
		unitIndex++;
	}
	return `${size.toFixed(2)}${units[unitIndex]}`;
};

/**
 * Whether `file` matches an entry of `accept`: a MIME type (`image/png`), a wildcard of one (`image/*`) or an extension
 * (`.pdf`, listed under a type), as `attr-accept` reads them for react-dropzone in the shared zone.
 */
const matchesAccept = (file: File, accept: Record<string, string[]>) => {
	const name = file.name.toLowerCase();
	const type = file.type.toLowerCase();
	return Object.entries(accept)
		.flatMap(([mime, extensions]) => [mime, ...extensions])
		.some((entry) => {
			const pattern = entry.trim().toLowerCase();
			if (pattern.startsWith('.')) return name.endsWith(pattern);
			if (pattern.endsWith('/*')) return type.startsWith(pattern.slice(0, -1));
			return type === pattern;
		});
};

const DropzoneContext = createContext<DropzoneContextType | undefined>(undefined);

/**
 * The field's control props that land on the zone's button, the one element of the zone that takes focus.
 *
 * @remarks
 * The label's `for` binds the button by `id`, the form registers and focuses it by `ref`, and the field's state reaches
 * assistive technology through `aria-describedby`, and shows as `data-invalid`: React Aria's `Button` drops `aria-invalid` (it keeps `id`, `data-*` and the labelling attributes), so the zone reads it and sets the marker its destructive border matches. The label names the button, which hides the text it shows (the instructions or the chosen files), so a button with an `id` (one a label binds) is also described by that text, after the field's own description reference. Without an `id` that text is the button's name and is not repeated as its description. The file input inside takes none of them. React Aria's `Button` keeps the first `id` it was given, so `render` writes the current one: an `id` that changes while the zone is on the page still is the one the label's `for` names.
 */
type DropzoneControlProps = Pick<ComponentProps<'button'>, 'id' | 'ref' | 'aria-invalid' | 'aria-describedby'>;

export type DropzoneProps = DropzoneControlProps & {
	src?: File[];
	className?: string;
	accept?: Record<string, string[]>;
	maxFiles?: number;
	maxSize?: number;
	minSize?: number;
	disabled?: boolean;
	/** Opens no file chooser and takes no drop, while the zone stays focusable. */
	readOnly?: boolean;
	onDrop?: (acceptedFiles: File[]) => void;
	onError?: (error: Error) => void;
	children?: ReactNode;
};

export const Dropzone = ({
	id,
	ref,
	'aria-invalid': ariaInvalid,
	'aria-describedby': ariaDescribedBy,
	accept,
	maxFiles = 1,
	maxSize,
	minSize,
	onDrop,
	onError,
	disabled,
	readOnly,
	src,
	className,
	children,
}: DropzoneProps) => {
	const contentId = useId();
	const acceptString = accept ? Object.keys(accept).join(',') : undefined;
	/**
	 * Hands the files the zone takes to `onDrop` and the reason of the first it refuses to `onError`.
	 *
	 * @remarks
	 * More files than `maxFiles` are all refused. A file outside the `accept` list or the size bounds is refused alone, so the others of the
	 * selection still arrive, and a selection of refused files only reaches `onError`. It serves a drop and the file chooser
	 * alike, which both take the list and the bounds.
	 */
	const take = (files: File[]) => {
		if (files.length > maxFiles) {
			onError?.(new Error(`Maximum ${maxFiles} file(s) allowed`));
			return;
		}
		let reason: string | undefined;
		const accepted = files.filter((file) => {
			const refusal =
				accept && !matchesAccept(file, accept)
					? `File type must be ${Object.entries(accept)
							.flatMap(([mime, extensions]) => [mime, ...extensions])
							.join(', ')}`
					: minSize && file.size < minSize
						? `File must be at least ${renderBytes(minSize)}`
						: maxSize && file.size > maxSize
							? `File must be less than ${renderBytes(maxSize)}`
							: undefined;
			reason ??= refusal;
			return !refusal;
		});
		if (accepted.length > 0 || !reason) onDrop?.(accepted);
		if (reason) onError?.(new Error(reason));
	};
	const surface = (
		<Button
			id={id}
			ref={ref}
			render={(props) => <button {...props} id={id ?? props.id} />}
			data-invalid={ariaInvalid && ariaInvalid !== 'false' ? '' : undefined}
			aria-describedby={[ariaDescribedBy, id ? contentId : undefined].filter(Boolean).join(' ') || undefined}
			data-slot="dropzone"
			className={cn(
				'relative h-auto w-full flex-col overflow-hidden p-8 text-foreground hover:no-underline border-dashed border-2 border-input text-center justify-center transition-colors hover:bg-muted/50',
				'group-data-[drop-target]:outline-none group-data-[drop-target]:ring-1 group-data-[drop-target]:ring-ring',
				'data-invalid:border-destructive data-invalid:ring-destructive/20 dark:data-invalid:border-destructive/50 dark:data-invalid:ring-destructive/40',
				className,
			)}
			isDisabled={disabled}
			variant="link"
		>
			<span id={contentId} className="contents">
				{children}
			</span>
		</Button>
	);

	return (
		<DropzoneContext.Provider
			key={JSON.stringify(src)}
			value={{ src, accept: acceptString, maxSize, minSize, maxFiles }}
		>
			<DropZonePrimitive
				className={cn(
					'group/dropzone relative w-full',
					disabled && 'pointer-events-none opacity-50',
					className,
				)}
				isDisabled={disabled}
				getDropOperation={readOnly ? () => 'cancel' : undefined}
				onDrop={async (event) => {
					const files: File[] = [];
					for (const item of event.items) {
						if (item.kind === 'file') {
							files.push(await item.getFile());
						}
					}
					take(files);
				}}
			>
				{readOnly ? (
					surface
				) : (
					<FileTrigger
						allowsMultiple={maxFiles > 1}
						acceptedFileTypes={acceptString?.split(',')}
						onSelect={(fileList) => {
							if (!fileList) return;
							take(Array.from(fileList));
						}}
					>
						{surface}
					</FileTrigger>
				)}
			</DropZonePrimitive>
		</DropzoneContext.Provider>
	);
};

const useDropzoneContext = () => {
	const context = useContext(DropzoneContext);
	if (!context) {
		throw new Error('useDropzoneContext must be used within a Dropzone');
	}
	return context;
};

export type DropzoneContentProps = {
	children?: ReactNode;
	className?: string;
};

const maxLabelItems = 3;

export const DropzoneContent = ({ children, className }: DropzoneContentProps) => {
	const { src } = useDropzoneContext();

	if (!src) return null;

	if (children) return children;

	return (
		<div className={cn('flex flex-col items-center justify-center', className)}>
			<div className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
				<UploadIcon size={16} />
			</div>
			<p className="my-2 w-full truncate font-medium text-sm">
				{src.length > maxLabelItems
					? `${new Intl.ListFormat('en').format(
							src.slice(0, maxLabelItems).map((file) => file.name),
						)} and ${src.length - maxLabelItems} more`
					: new Intl.ListFormat('en').format(src.map((file) => file.name))}
			</p>
			<p className="w-full text-wrap text-muted-foreground text-xs">Drag and drop or click to replace</p>
		</div>
	);
};

export type DropzoneEmptyStateProps = {
	children?: ReactNode;
	className?: string;
};

export const DropzoneEmptyState = ({ children, className }: DropzoneEmptyStateProps) => {
	const { src, accept, maxSize, minSize, maxFiles } = useDropzoneContext();
	if (src) {
		return null;
	}
	if (children) {
		return children;
	}
	let caption = '';
	if (accept) {
		caption += 'Accepts ';
		caption += accept;
	}
	if (minSize && maxSize) {
		caption += ` between ${renderBytes(minSize)} and ${renderBytes(maxSize)}`;
	} else if (minSize) {
		caption += ` at least ${renderBytes(minSize)}`;
	} else if (maxSize) {
		caption += ` less than ${renderBytes(maxSize)}`;
	}
	return (
		<div className={cn('flex flex-col items-center justify-center', className)}>
			<div className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
				<UploadIcon size={16} />
			</div>
			<p className="my-2 w-full truncate text-wrap font-medium text-sm">
				Upload {maxFiles === 1 ? 'a file' : 'files'}
			</p>
			<p className="w-full truncate text-wrap text-muted-foreground text-xs">Drag and drop or click to upload</p>
			{caption ? <p className="text-wrap text-muted-foreground text-xs">{caption}.</p> : null}
		</div>
	);
};
