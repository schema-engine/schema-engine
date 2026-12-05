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

/** The value a drop zone writes: the accepted files, at most `maxFiles`. */
export const dropZoneFieldValue = (config: Pick<DropZoneFieldConfig, 'maxFiles'>) =>
	z.array(z.custom<File>(isFile)).check(z.maxLength(config.maxFiles));

/** The contract of the `drop-zone` element: what every renderer of it agrees on. */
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
