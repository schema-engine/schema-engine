import * as z from 'zod/mini';
import { ZodMiniType } from 'zod/mini';
import {
	$constructor,
	$ZodUnknown,
	type $ZodUnknownDef,
	type ParseContextInternal,
	type ParsePayload,
} from 'zod/v4/core';

/** What a schema made by {@link zodParsing} parses with. */
export type ZodParse = (payload: ParsePayload, context: ParseContextInternal) => ParsePayload | Promise<ParsePayload>;

interface ParsingDef extends $ZodUnknownDef {
	readonly parse: ZodParse;
}

const Parsing = $constructor<z.ZodMiniUnknown, ParsingDef>('SchemaEngineParsing', (inst, def) => {
	$ZodUnknown.init(inst, def);
	ZodMiniType.init(inst, def);
	inst._zod.parse = (def as ParsingDef).parse;
});

/**
 * A Zod schema that parses with `parse`, and reads as `unknown` to whatever reads its definition.
 *
 * @remarks
 * For running another schema inside a parse: a schema of Zod's own kind gets the parse context of its caller, which a
 * refinement that parses inside one does not, so the inner schema runs once, synchronously or not as the context says,
 * and its issues are the parse's own.
 */
export const zodParsing = (parse: ZodParse): z.ZodMiniType => new Parsing({ type: 'unknown', parse });
