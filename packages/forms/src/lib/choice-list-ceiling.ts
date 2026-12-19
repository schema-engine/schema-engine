const ceilings = new WeakMap<object, number>();

/** Records the most items the list schema `schema` can hold, which {@link choiceListCeiling} reads back. */
export function setChoiceListCeiling(schema: object, ceiling: number): void {
	ceilings.set(schema, ceiling);
}

/**
 * The most items a list of chosen options can hold (`optionList` of the default elements), or `undefined` for another
 * schema or a list whose options are not known.
 *
 * @remarks
 * A choice is made once and from the enabled options, so a longer list is refused whatever it holds. A caller reads this
 * first to refuse a long list at once, with one issue and without checking its items. It stays out of the schema
 * itself, whose JSON Schema would then say `maxItems`.
 */
export function choiceListCeiling(schema: object): number | undefined {
	return ceilings.get(schema);
}
