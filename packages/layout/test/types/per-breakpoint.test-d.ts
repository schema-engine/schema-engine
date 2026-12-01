import { expectTypeOf } from 'vitest';
import * as z from 'zod';
import * as zm from 'zod/mini';
import { perBreakpoint } from '@/index';

const Entry = z.object({ columns: z.number(), label: z.string().optional() });
const Responsive = zm.optional(perBreakpoint(Entry));

type Breakpoint = 'default' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

expectTypeOf<keyof zm.output<ReturnType<typeof perBreakpoint<typeof Entry>>>>().toEqualTypeOf<Breakpoint>();
expectTypeOf<NonNullable<zm.output<typeof Responsive>>['md']>().toEqualTypeOf<
	{ columns: number; label?: string | undefined } | undefined
>();

const Mini = perBreakpoint(zm.string());
expectTypeOf<zm.output<typeof Mini>['2xl']>().toEqualTypeOf<string | undefined>();
