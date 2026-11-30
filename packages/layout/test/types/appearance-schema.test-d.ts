import { expectTypeOf } from 'vitest';
import * as z from 'zod/mini';
import {
	builtInAxes,
	createAppearanceSchema,
	createLayoutTheme,
	defineAxis,
	type AppearanceInput,
	type BuiltInAppearanceAxes,
} from '@/index';

const tone = defineAxis({
	$type: 'tone',
	metadata: { name: 'Tone' },
	default: 'neutral',
	values: { neutral: {}, brand: {} },
});

const builtIn = createLayoutTheme();
const toned = createLayoutTheme({ appearance: [...builtInAxes, tone] });

const DocumentSchema = z.strictObject({ appearance: z.optional(createAppearanceSchema(builtIn)) });

expectTypeOf<z.output<typeof DocumentSchema>['appearance']>().toEqualTypeOf<
	AppearanceInput<BuiltInAppearanceAxes> | undefined
>();

const tonedPick = z.parse(createAppearanceSchema(toned, ['tone']), { tone: 'brand' });
expectTypeOf(tonedPick.tone).toEqualTypeOf<'neutral' | 'brand' | undefined>();
expectTypeOf(tonedPick.size).toEqualTypeOf<'compact' | 'default' | 'comfortable' | undefined>();

const registryPick = z.parse(createAppearanceSchema(builtIn.appearance), {});
expectTypeOf(registryPick).toEqualTypeOf<AppearanceInput<Record<string, string>>>();
