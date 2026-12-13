import './form-drop-zone.css';
import { customElement, onUpdated, prop, RadiantElement, state, ref } from '@ecopages/radiant';
import { announceControlConnect } from '@ecopages/radiant-ui/form';
import { contextSelector } from '@ecopages/radiant/context';
import { fieldAria, fieldContext, type FieldContextValue } from '@ecopages/radiant-ui/field';
import { registerHostControl } from '../../lib/control-host.js';
import type { JSX_PROPS, JsxRenderable } from '@ecopages/jsx';
import { emitControlChange } from '../../lib/field-control.js';
import { FieldGroup } from '../field-group.js';
import type { DropZoneFieldProps } from './form-drop-zone.types.js';

type AcceptMap = Record<string, string[]>;

function formatBytes(bytes: number) {
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	let size = bytes;
	let unitIndex = 0;
	while (size >= 1024 && unitIndex < units.length - 1) {
		size /= 1024;
		unitIndex += 1;
	}
	return `${size.toFixed(2)}${units[unitIndex]}`;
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

function formatFileNames(files: File[]) {
	const maxLabelItems = 3;
	if (files.length > maxLabelItems) {
		return `${new Intl.ListFormat('en').format(files.slice(0, maxLabelItems).map((file) => file.name))} and ${files.length - maxLabelItems} more`;
	}
	return new Intl.ListFormat('en').format(files.map((file) => file.name));
}

/**
 * @remarks
 * The file input inside the host is the one control the field names: the host declares it as its ARIA target and
 * carries no control id of its own, so the label's `for` resolves to a labelable element.
 */
@customElement('se-drop-zone', {
	hostAttributes: { 'data-rui-control': '', 'data-rui-aria-target': '[data-ref="input"]' },
})
export class SeDropZone extends RadiantElement {
	declare readonly [JSX_PROPS]?: Partial<
		Pick<SeDropZone, 'name' | 'maxFiles' | 'maxSize' | 'minSize' | 'disabled' | 'accept'>
	>;

	@prop({ type: String }) name = '';

	@contextSelector({ context: fieldContext })
	@state
	protected field?: FieldContextValue = undefined;

	protected override onConnected(): void {
		super.onConnected();
		announceControlConnect(this);
	}

	@prop({ type: Number, defaultValue: 1 }) maxFiles = 1;
	@prop({ type: Number, defaultValue: 0 }) maxSize = 0;
	@prop({ type: Number, defaultValue: 0 }) minSize = 0;
	@prop({ type: Boolean, defaultValue: false }) disabled = false;
	@prop({ type: Object }) accept?: AcceptMap;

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

	private caption() {
		const parts: string[] = [];
		if (this.accept) {
			parts.push(`Accepts ${new Intl.ListFormat('en').format(Object.keys(this.accept))}`);
		}
		if (this.minSize > 0 && this.maxSize > 0) {
			parts.push(`between ${formatBytes(this.minSize)} and ${formatBytes(this.maxSize)}`);
		} else if (this.minSize > 0) {
			parts.push(`at least ${formatBytes(this.minSize)}`);
		} else if (this.maxSize > 0) {
			parts.push(`less than ${formatBytes(this.maxSize)}`);
		}
		return parts.join(' ');
	}

	override render(): JsxRenderable {
		const hasFiles = this.files.length > 0;
		const caption = this.caption();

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
				<p class="se-dropzone__title">
					{hasFiles ? formatFileNames(this.files) : `Upload ${this.maxFiles === 1 ? 'a file' : 'files'}`}
				</p>
				<p class="se-dropzone__caption">
					{hasFiles ? 'Drag and drop or click to replace' : 'Drag and drop or click to upload'}
				</p>
				{caption ? <p class="se-dropzone__caption">{caption}.</p> : null}
			</div>
		);
	}
}

/** @remarks The file input inside the host is the submitted control, so the field names that input and the host only carries the files the store reads and writes. */
registerHostControl('se-drop-zone', { mode: 'owns', held: 'files' });

export function FormDropZone(config: DropZoneFieldProps) {
	return (
		<FieldGroup config={config} defaultValue={config.defaultValue ?? []}>
			<SeDropZone
				name={config.name}
				maxFiles={config.maxFiles ?? 1}
				maxSize={config.maxSize ?? 0}
				minSize={config.minSize ?? 0}
				accept={config.accept}
				disabled={config.disabled}
			/>
		</FieldGroup>
	);
}
