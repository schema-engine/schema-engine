import { expectTypeOf } from 'vitest';
import {
	builtInAxes,
	createLayoutTheme,
	defineAxis,
	type AnyAxisRegistration,
	type AppearanceTokenOverrides,
	type AppearanceTokens,
	type AxisRegistration,
} from '@/index';

const tone = defineAxis({
	$type: 'tone',
	metadata: { name: 'Tone' },
	default: 'neutral',
	values: { neutral: {}, brand: { '--se-accent': 'blue', '--se-on-accent': 'white' } },
});

createLayoutTheme({ tokens: { size: { compact: { '--se-space': '1rem' } } } });
createLayoutTheme({ tokens: { surface: { flat: { '--se-shadow': 'none', '--se-border-width': '2px' } } } });
// @ts-expect-error a CSS hook is not a token of size.compact
createLayoutTheme({ tokens: { size: { compact: { '--se-space-compact': '1rem' } } } });
// @ts-expect-error a token of another axis
createLayoutTheme({ tokens: { surface: { flat: { '--se-space': '1rem' } } } });

createLayoutTheme({ appearance: [...builtInAxes, tone], tokens: { tone: { brand: { '--se-accent': '#f60' } } } });
// @ts-expect-error a token only another value of the axis declares
createLayoutTheme({ appearance: [...builtInAxes, tone], tokens: { tone: { neutral: { '--se-accent': '#f60' } } } });
// @ts-expect-error a token the custom value does not declare
createLayoutTheme({ appearance: [...builtInAxes, tone], tokens: { tone: { brand: { '--se-accent-hover': '#f60' } } } });

const size = defineAxis({
	$type: 'size',
	metadata: { name: 'Size' },
	default: 'default',
	values: { compact: { '--se-gutter': '0.5rem' }, default: {} },
});
createLayoutTheme({ appearance: [...builtInAxes, size], tokens: { size: { compact: { '--se-gutter': '1rem' } } } });
// @ts-expect-error the axis that replaces the built-in size declares no --se-space
createLayoutTheme({ appearance: [...builtInAxes, size], tokens: { size: { compact: { '--se-space': '1rem' } } } });

/** An axis typed only by its name and values, as code written before token names were typed, keeps any token. */
declare const plainAxis: AxisRegistration<'plain', 'a' | 'b'>;
expectTypeOf(plainAxis.values.a).toEqualTypeOf<Readonly<Record<`--${string}`, string | number>>>();
createLayoutTheme({ appearance: [plainAxis], tokens: { plain: { a: { '--anything': '1' } } } });
expectTypeOf(tone).toExtend<AnyAxisRegistration>();
expectTypeOf(tone.values.brand).toExtend<AppearanceTokens>();

const wide: AppearanceTokenOverrides = { any: { value: { '--any-token': '1' } } };
expectTypeOf(wide).toExtend<AppearanceTokenOverrides>();
