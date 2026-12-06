import * as z from 'zod/mini';
import { BaseFieldSchema } from '../schemas/base-field.js';
import { defineInputContract } from './define-contract.js';

export const DropZoneFieldExtensionSchema = z.object({
	accept: z.optional(z.record(z.string(), z.array(z.string()))),
	maxSize: z.optional(z.int().check(z.gte(0), z.describe('Largest file accepted, in bytes'))),
	minSize: z.optional(z.int().check(z.gte(0), z.describe('Smallest file accepted, in bytes'))),
	maxFiles: z._default(z.int().check(z.positive()), 1),
	disabled: z.optional(z.boolean()),
});

export const DropZoneFieldSchema = z.extend(BaseFieldSchema, {
	$type: z.literal('drop-zone'),
	...DropZoneFieldExtensionSchema.shape,
});

export type DropZoneFieldConfig = z.infer<typeof DropZoneFieldSchema>;

export const dropZoneFieldExample: DropZoneFieldConfig = {
	$type: 'drop-zone',
	name: 'fileUpload',
	label: 'Upload File',
	description: 'Drag and drop or click to upload',
	maxFiles: 1,
	accept: {
		'application/pdf': ['.pdf'],
	},
};

/** Whether a value is a file the browser gave the drop zone, without needing `File` where the module loads. */
const isFile = (value: unknown): value is File => typeof Blob !== 'undefined' && value instanceof Blob;

/**
 * The value a drop zone writes: the accepted files, at most `maxFiles`.
 *
 * @remarks
 * `File[]` targets a native multipart post: `formDataEntries`, which the `submit` action and the Forms Radiant
 * native post use, sends each file as a `Blob` entry under the field's name. It does not survive JSON: a `File`
 * serializes to `{}`, so a JSON body loses the files and a hydration from `toHydration` cannot carry them (the
 * values of a snapshot are serializable but for opaque values such as files). The JSON Schema of
 * `submissionSchema` describes each file as `{}` (`items: {}`), so a server cannot validate the files from it.
 * A host that uploads each file first and submits references binds its own `value` and `render` under the
 * `drop-zone` `$type`, since the shipped widgets write `File` (see {@link DropZoneElementContract}).
 */
export const dropZoneFieldValue = (config: Pick<DropZoneFieldConfig, 'maxFiles'>) =>
	z.array(z.custom<File>(isFile)).check(z.maxLength(config.maxFiles));

/**
 * The contract of the `drop-zone` element: what every renderer of it agrees on.
 *
 * @remarks
 * Its value is `File[]`, for a native multipart post (see {@link dropZoneFieldValue}). To upload each file first
 * and submit references instead, spread the contract into `defineInput` with a `value` of your reference shape and a
 * `render` whose widget writes it: the value and the widget change together.
 */
export const DropZoneElementContract = defineInputContract({
	$type: 'drop-zone',
	appearanceAxes: ['size'],
	schema: DropZoneFieldSchema,
	value: dropZoneFieldValue,
	metadata: {
		name: 'Drop Zone',
		description: 'File upload drop-zone with drag-and-drop support and validation rules',
		category: 'input',
	},
});
