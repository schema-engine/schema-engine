'use client';
import { UploadIcon } from 'lucide-react';
import type { ComponentProps, ReactNode, Ref } from 'react';
import { createContext, useCallback, useContext, useId } from 'react';
import type { DropEvent, DropzoneOptions, FileRejection } from 'react-dropzone';
import { useDropzone } from 'react-dropzone';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type DropzoneContextType = {
	src?: File[];
	accept?: DropzoneOptions['accept'];
	maxSize?: DropzoneOptions['maxSize'];
	minSize?: DropzoneOptions['minSize'];
	maxFiles?: DropzoneOptions['maxFiles'];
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

const DropzoneContext = createContext<DropzoneContextType | undefined>(undefined);

/**
 * The field's control props that land on the zone's button, the one element of the zone that takes focus.
 *
 * @remarks
 * The label's `for` binds the button by `id`, the form registers and focuses it by `ref`, and the field's state reaches
 * assistive technology through `aria-invalid` and `aria-describedby`. The label names the button, which hides the text it shows (the instructions or the chosen files), so a button with an `id` (one a label binds) is also described by that text, after the field's own description reference. Without an `id` that text is the button's name and is not repeated as its description. The zone's file input takes none of them. `ref`
 * holds the button as react-dropzone types its root.
 */
type DropzoneControlProps = Pick<ComponentProps<'button'>, 'id' | 'aria-invalid' | 'aria-describedby'> & {
	ref?: Ref<HTMLElement>;
};

export type DropzoneProps = Omit<DropzoneOptions, 'onDrop'> &
	DropzoneControlProps & {
		src?: File[];
		className?: string;
		onDrop?: (acceptedFiles: File[], fileRejections: FileRejection[], event: DropEvent) => void;
		/** Opens no file chooser and takes no drop, while the zone stays focusable. */
		readOnly?: boolean;
		children?: ReactNode;
	};

/**
 * A button that opens the file chooser and takes dropped files.
 *
 * @remarks
 * react-dropzone gives its root `role="presentation"` unless `getRootProps` is given a role, which would hide the
 * button from role queries and assistive technology, so the zone passes the role the button has natively.
 *
 * The file input sits beside the button, because a button holds no other control, and is hidden from assistive
 * technology: the button opens the file chooser for it.
 *
 * A selection with a file the zone refuses (too large, too small, not accepted) still hands the others to `onDrop`,
 * and `onError` gets the reason of the first refusal after it. A selection of refused files only reaches `onError`.
 */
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
	...props
}: DropzoneProps) => {
	const contentId = useId();
	const { getRootProps, getInputProps, isDragActive, rootRef } = useDropzone({
		accept,
		maxFiles,
		maxSize,
		minSize,
		onError,
		disabled,
		noClick: readOnly,
		noDrag: readOnly,
		noKeyboard: readOnly,
		onDrop: (acceptedFiles, fileRejections, event) => {
			if (fileRejections.length === 0 || acceptedFiles.length > 0) {
				onDrop?.(acceptedFiles, fileRejections, event);
			}
			if (fileRejections.length > 0) {
				onError?.(new Error(fileRejections[0]?.errors[0]?.message));
			}
		},
		...props,
	});
	/**
	 * Hands the button to react-dropzone's `rootRef` and to the field's ref.
	 *
	 * @remarks react-dropzone reads its `rootRef` to tell a key press on the zone from one inside it, so the field's
	 * ref cannot replace it. The provider's `key` remounts the button when the files change, and a callback ref
	 * follows the new one. Stable across renders, so the field does not register the zone again on every render.
	 */
	const zoneRef = useCallback(
		(element: HTMLElement | null) => {
			if (element) rootRef.current = element;
			if (typeof ref === 'function') return ref(element);
			if (ref) ref.current = element;
		},
		[rootRef, ref],
	);
	return (
		<DropzoneContext.Provider key={JSON.stringify(src)} value={{ src, accept, maxSize, minSize, maxFiles }}>
			<input {...getInputProps()} disabled={disabled} aria-hidden />
			<Button
				id={id}
				aria-invalid={ariaInvalid}
				aria-describedby={[ariaDescribedBy, id ? contentId : undefined].filter(Boolean).join(' ') || undefined}
				data-slot="dropzone"
				className={cn(
					'relative h-auto w-full flex-col overflow-hidden p-8 text-foreground hover:no-underline border-dashed border-2 border-input text-center justify-center transition-colors hover:bg-muted/50',
					isDragActive && 'outline-none ring-1 ring-ring',
					className,
				)}
				disabled={disabled}
				type="button"
				variant="link"
				{...getRootProps({ role: 'button' })}
				ref={zoneRef}
			>
				<span id={contentId} className="contents">
					{children}
				</span>
			</Button>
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
		caption += new Intl.ListFormat('en').format(Object.keys(accept));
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
			{caption && <p className="text-wrap text-muted-foreground text-xs">{caption}.</p>}
		</div>
	);
};
