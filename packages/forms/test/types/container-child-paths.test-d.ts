import { expectTypeOf } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { elementChildrenSchema } from '@/schemas/element-children';
import { defineInputContract } from '@/default-elements/define-contract';
import { defineInput, defineStatic } from '@/types';
import { anyValue } from '../lib/any-value';

const groupSchema = z.looseObject({ $type: z.literal('group'), name: z.string(), elements: elementChildrenSchema });

const group = defineInput({
	$type: 'group',
	schema: groupSchema,
	childPaths: [{ keys: ['elements'], list: true }],
	metadata: { name: 'Group', category: 'input' },
	render: () => null,
});

const tabs = defineInput({
	$type: 'tabs',
	schema: z.looseObject({ $type: z.literal('tabs'), elements: elementChildrenSchema }),
	childPaths: [{ keys: ['elements'], list: true, accepts: ['tab'] }],
	containerKind: 'array',
	metadata: { name: 'Tabs', category: 'input' },
	render: () => null,
});

expectTypeOf<NonNullable<typeof group.childPaths>>().toEqualTypeOf<
	readonly [{ readonly keys: readonly ['elements']; readonly list: true }]
>();
expectTypeOf(tabs.containerKind).toEqualTypeOf<'array' | undefined>();

// A container whose schema declares elements and whose registration has no childPaths names the fix.
defineInput(
	// @ts-expect-error -- elementsWithoutChildPaths: 'group'
	{
		$type: 'group',
		schema: groupSchema,
		metadata: { name: 'Group', category: 'input' },
		render: () => null,
	},
);

// A container declares its child path with list: true, which the type requires.
defineInput({
	$type: 'group',
	schema: groupSchema,
	// @ts-expect-error -- the child path of a container is { keys: ['elements'], list: true }
	childPaths: [{ keys: ['elements'] }],
	metadata: { name: 'Group', category: 'input' },
	render: () => null,
});

// A container declares no value: its value is its children's.
defineInput({
	$type: 'group',
	schema: groupSchema,
	childPaths: [{ keys: ['elements'], list: true }],
	// @ts-expect-error -- value is required exactly when there is no childPaths
	value: anyValue,
	metadata: { name: 'Group', category: 'input' },
	render: () => null,
});

// A container answers required through its children, so false is never its own answer.
defineInput({
	$type: 'group',
	schema: groupSchema,
	childPaths: [{ keys: ['elements'], list: true }],
	// @ts-expect-error -- falseIsUnanswered sits beside value, which a container does not declare
	falseIsUnanswered: true,
	metadata: { name: 'Group', category: 'input' },
	render: () => null,
});

// containerKind alone is no container.
defineInput({
	$type: 'plain',
	schema: z.looseObject({ $type: z.literal('plain') }),
	value: anyValue,
	// @ts-expect-error -- containerKind needs childPaths beside it
	containerKind: 'object',
	metadata: { name: 'Plain', category: 'input' },
	render: () => null,
});

// Forms fixes the key to elements, and allows one path.
defineInput({
	$type: 'group',
	schema: groupSchema,
	// @ts-expect-error -- forms reads the child path ['elements'] only
	childPaths: [{ keys: ['items'] }],
	metadata: { name: 'Group', category: 'input' },
	render: () => null,
});

// A container whose schema declares no `elements` is the registry's childPathNotInSchema, at the declaration.
defineInput(
	// @ts-expect-error -- childPathNotInSchema: { $type: 'bare'; keys: readonly ['elements'] }
	{
		$type: 'bare',
		schema: z.object({ $type: z.literal('bare') }),
		childPaths: [{ keys: ['elements'], list: true }],
		metadata: { name: 'Bare', category: 'input' },
		render: () => null,
	},
);

// A container whose schema types `elements` as no array is the registry's listPathNotAnArray.
defineInput(
	// @ts-expect-error -- listPathNotAnArray: { $type: 'single'; keys: readonly ['elements'] }
	{
		$type: 'single',
		schema: z.object({ $type: z.literal('single'), elements: z.string() }),
		childPaths: [{ keys: ['elements'], list: true }],
		metadata: { name: 'Single', category: 'input' },
		render: () => null,
	},
);

// A contract is checked the same way.
defineInputContract(
	// @ts-expect-error -- childPathNotInSchema: { $type: 'bare'; keys: readonly ['elements'] }
	{
		$type: 'bare',
		schema: z.object({ $type: z.literal('bare') }),
		childPaths: [{ keys: ['elements'], list: true }],
		metadata: { name: 'Bare', category: 'input' },
	},
);

// Only an input can be a container.
defineStatic({
	$type: 'frame',
	schema: groupSchema,
	// @ts-expect-error -- a static element declares no childPaths
	childPaths: [{ keys: ['elements'], list: true }],
	metadata: { name: 'Frame', category: 'content' },
	render: () => null,
});

// A static element holds no children, so a schema that declares elements is the same migration error.
defineStatic(
	// @ts-expect-error -- elementsWithoutChildPaths: 'frame'
	{
		$type: 'frame',
		schema: groupSchema,
		metadata: { name: 'Frame', category: 'content' },
		render: () => null,
	},
);

// childPaths: undefined declares nothing, so it is no container and the input still needs a value.
defineInput(
	// @ts-expect-error -- an input declares childPaths or value
	{
		$type: 'plain',
		schema: z.looseObject({ $type: z.literal('plain') }),
		childPaths: undefined,
		metadata: { name: 'Plain', category: 'input' },
		render: () => null,
	},
);

createFormEngine({
	elements: [
		{
			kind: 'input',
			$type: 'hand',
			schema: groupSchema,
			// @ts-expect-error -- a child path is { keys, accepts? }, not { key }
			childPaths: [{ key: ['elements'] }],
			metadata: { name: 'Hand', category: 'input' },
			render: () => null,
		},
	],
});
