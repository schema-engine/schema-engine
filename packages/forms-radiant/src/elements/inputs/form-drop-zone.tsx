import './form-drop-zone.css';
import { customElement, onUpdated, prop, state, ref } from '@ecopages/radiant';
import { announceControlConnect } from '@ecopages/radiant-ui/form';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAria, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { registerHostControl } from '../../lib/control-host.js';
import { ServerPrintedHost } from '../../lib/server-printed-host.js';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { emitControlChange } from '../../lib/field-control.js';
import { fillMessage } from '../../lib/fill-message.js';
import { DROP_ZONE_TAG } from './form-drop-zone.view.js';
import { formEngineContext, type FormMessages } from '../../components/provider.js';

type AcceptMap = Record<string, string[]>;

/** The units a file size is written in, smallest first, each 1024 of the one before. */
const SIZE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

function formatBytes(bytes: number, messages: FormMessages | undefined): string {
	let size = bytes;
	let unit = 0;
	while (size >= 1024 && unit < SIZE_UNITS.length - 1) {
		size /= 1024;
		unit += 1;
	}
	return new Intl.NumberFormat(messages?.locale ?? 'en', {
		style: 'unit',
		unit: SIZE_UNITS[unit],
		unitDisplay: 'narrow',
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
		useGrouping: false,
	}).format(size);
}

function formatList(items: readonly string[], messages: FormMessages | undefined): string {
	return new Intl.ListFormat(messages?.locale ?? 'en').format(items);
}

function acceptAttribute(accept?: AcceptMap) {
	if (!accept) {
		return undefined;
	}

	return Object.entries(accept)
		.flatMap(([mime, extensions]) => [mime, ...extensions])
		.join(',');
}

function fileMatchesAccept(file: File, accept?: AcceptMap) {
	if (!accept || Object.keys(accept).length === 0) {
		return true;
	}

	const name = file.name.toLowerCase();
	const type = file.type;

	for (const [mime, extensions] of Object.entries(accept)) {
		if (mime.endsWith('/*') && type.startsWith(mime.slice(0, -1))) {
			return true;
		}
		if (type === mime) {
			return true;
		}
		if (extensions.some((extension) => name.endsWith(extension.toLowerCase()))) {
			return true;
		}
	}

	return false;
}

function formatFileNames(files: File[], messages: FormMessages | undefined): string {
	const maxLabelItems = 3;
	const names = formatList(
		files.slice(0, maxLabelItems).map((file) => file.name),
		messages,
	);
	if (files.length <= maxLabelItems) return names;
	return fillMessage(messages?.dropZoneMoreFiles ?? '{files} and {count} more', {
		files: names,
		count: files.length - maxLabelItems,
	});
}

/**
 * @remarks
 * The file input inside the host is the one control the field names: the host declares it as its ARIA target and
 * carries no control id of its own, so the label's `for` resolves to a labelable element.
 */
@customElement(DROP_ZONE_TAG, {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': '[data-ref="input"]' },
})
export class SeDropZone extends ServerPrintedHost {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeDropZone, 'name' | 'maxFiles' | 'maxSize' | 'minSize' | 'disabled' | 'accept'>
	>;

	@prop({ type: String }) name = '';

	@contextSelector({ context: fieldContext })
	@state
	protected field?: FieldContextValue = undefined;

	protected override takeEarlierChange(): (() => void) | undefined {
		const files = Array.from(this.querySelector<HTMLInputElement>('input[type="file"]')?.files ?? []);
		return files.length > 0 ? () => this.applyFiles(files) : undefined;
	}

	protected override onConnected(): void {
		super.onConnected();
		announceControlConnect(this);
	}

	@prop({ type: Number, defaultValue: 1 }) maxFiles = 1;
	@prop({ type: Number, defaultValue: 0 }) maxSize = 0;
	@prop({ type: Number, defaultValue: 0 }) minSize = 0;
	@prop({ type: Boolean, defaultValue: false }) disabled = false;
	@prop({ type: Object }) accept?: AcceptMap;

	/** The renderer's `messages`, for the text of the surface. */
	@contextSelector({ context: formEngineContext, select: (context) => context?.messages })
	@state
	protected messages?: FormMessages = undefined;

	@state protected dragging = false;
	@state protected files: File[] = [];

	@ref('input') fileInput!: HTMLInputElement | null;

	private readonly onDragOver = (event: Event) => {
		event.preventDefault();
		if (!this.disabled) {
			this.dragging = true;
		}
	};

	private readonly onDragLeave = () => {
		this.dragging = false;
	};

	private readonly onDrop = (event: Event) => {
		event.preventDefault();
		this.dragging = false;
		if (this.disabled) {
			return;
		}
		const dataTransfer = (event as DragEvent).dataTransfer;
		this.applyFiles(Array.from(dataTransfer?.files ?? []));
	};

	/**
	 * Opens the file chooser from a press on the surface, and puts focus on the file input first.
	 *
	 * @remarks A press on the surface lands on no focusable element, so without the focus the user would pick a file
	 * without ever entering the field: the form would hear no focus, and the blur validation and `field_commit` that
	 * follow a visit would never run. A click whose target is the file input itself, such as the one a press on the
	 * field's label forwards to it, has already opened the chooser and only bubbles here, so it is not replayed.
	 */
	private readonly onSurfaceClick = (event: Event) => {
		if (event.target === this.fileInput) return;
		if (!this.disabled) {
			this.fileInput?.focus();
			this.fileInput?.click();
		}
	};

	private readonly onInputChange = (event: Event) => {
		const input = event.target as HTMLInputElement;
		this.applyFiles(Array.from(input.files ?? []));
	};

	private applyFiles(nextFiles: File[]) {
		const accepted = nextFiles.filter((file) => {
			if (!fileMatchesAccept(file, this.accept)) {
				return false;
			}
			if (this.minSize > 0 && file.size < this.minSize) {
				return false;
			}
			if (this.maxSize > 0 && file.size > this.maxSize) {
				return false;
			}
			return true;
		});

		this.files = accepted.slice(0, this.maxFiles || accepted.length);
		emitControlChange(this, { commit: true });
	}

	@onUpdated(['files'])
	syncNativeInput(): void {
		if (!this.fileInput || typeof DataTransfer === 'undefined') {
			return;
		}

		const transfer = new DataTransfer();
		for (const file of this.files) {
			transfer.items.add(file);
		}
		this.fileInput.files = transfer.files;
	}

	/** The accepted types and sizes, worded. */
	private caption(): string {
		const { accept, messages, minSize, maxSize } = this;
		const parts: string[] = [];
		if (accept) {
			const types = formatList(Object.keys(accept), messages);
			parts.push(fillMessage(messages?.dropZoneAccepts ?? 'Accepts {types}', { types }));
		}
		const min = formatBytes(minSize, messages);
		const max = formatBytes(maxSize, messages);
		if (minSize > 0 && maxSize > 0) {
			parts.push(fillMessage(messages?.dropZoneSizeBetween ?? 'between {min} and {max}', { min, max }));
		} else if (minSize > 0) {
			parts.push(fillMessage(messages?.dropZoneSizeMin ?? 'at least {min}', { min }));
		} else if (maxSize > 0) {
			parts.push(fillMessage(messages?.dropZoneSizeMax ?? 'less than {max}', { max }));
		}
		return parts.join(' ');
	}

	override render(): JsxRenderable {
		const hasFiles = this.files.length > 0;
		const caption = this.caption();
		const { messages } = this;
		const title =
			this.maxFiles === 1
				? (messages?.dropZoneTitle ?? 'Upload a file')
				: (messages?.dropZoneTitleMultiple ?? 'Upload files');
		const prompt = hasFiles
			? (messages?.dropZoneReplace ?? 'Drag and drop or click to replace')
			: (messages?.dropZoneUpload ?? 'Drag and drop or click to upload');

		return (
			<div
				class="se-dropzone"
				on:dragover={this.onDragOver}
				on:dragleave={this.onDragLeave}
				on:drop={this.onDrop}
				on:click={this.onSurfaceClick}
				data-dragging={this.dragging ? 'true' : 'false'}
				data-disabled={this.disabled ? 'true' : 'false'}
			>
				<input
					{...fieldAria(this.field)}
					data-ref="input"
					on:change={this.onInputChange}
					class="se-dropzone__input"
					type="file"
					name={this.name}
					multiple={this.maxFiles > 1}
					accept={acceptAttribute(this.accept)}
					disabled={this.disabled}
				/>
				<p class="se-dropzone__title">{hasFiles ? formatFileNames(this.files, messages) : title}</p>
				<p class="se-dropzone__caption">{prompt}</p>
				{caption ? <p class="se-dropzone__caption">{caption}.</p> : null}
			</div>
		);
	}
}

/** @remarks The file input inside the host is the submitted control, so the field names that input and the host only carries the files the store reads and writes. */
registerHostControl(DROP_ZONE_TAG, { mode: 'owns', held: 'files' });

export { FormDropZone } from './form-drop-zone.view.js';

declare global {
	interface HTMLElementTagNameMap {
		[DROP_ZONE_TAG]: SeDropZone;
	}
}
