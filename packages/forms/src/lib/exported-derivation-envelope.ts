import * as z from 'zod/mini';
import { FormDebounceSchema } from '../actions/triggers.js';
import { DerivationInputsSchema } from '../derivations/reference.js';
import { isZodType } from './is-zod-type.js';

function derivationEnvelopeShape(type: string) {
	return {
		id: z.string().check(z.minLength(1), z.describe('Unique identifier for this derivation within the form.')),
		$type: z.literal(type),
		inputs: DerivationInputsSchema.check(
			z.describe(
				'Where each input of the derivation comes from: a field (a bare name from the root, a dotted path, or $.-anchored) or the result of another derivation, { $from, path? }.',
			),
		),
		debounce: z.optional(FormDebounceSchema),
	};
}

/**
 * The schema the JSON Schema export lists a derivation by: the keys the engine owns (`id`, `$type`, `inputs`,
 * `debounce`) with the keys of the registration's own schema.
 *
 * @remarks
 * A registration's schema lists the entry's own keys only, because `parseDerivations` checks `id`, `$type`, `inputs` and
 * `debounce` itself. An object Zod schema is cloned with the envelope merged in, as an action's is. Any other schema
 * (a union, a schema of another library) is listed by an open object that holds the envelope, since nothing can be
 * composed around it. The result is for export only: parse with the original.
 */
export function exportedDerivationSchema(schema: unknown, type: string): z.ZodMiniType {
	const envelope = derivationEnvelopeShape(type);
	if (isZodType(schema) && schema._zod.def.type === 'object') {
		const object = schema as z.ZodMiniObject;
		return z.clone(
			object,
			{ ...object._zod.def, shape: { ...envelope, ...object._zod.def.shape } },
			{ parent: true },
		);
	}
	return z.looseObject(envelope);
}
