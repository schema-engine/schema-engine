/**
 * Callers of the combobox primitive as it was when it was Base UI's own root, which still have to type-check.
 *
 * @remarks Compiled by the registry's `check-types`, never run and never installed.
 */
import { Combobox as ComboboxPrimitive } from '@base-ui/react';
import { Combobox } from '../primitives/combobox';

type Book = { id: string; title: string };

const books = ComboboxPrimitive.createItems([{ id: 'a', title: 'Dune' }] as Book[], {
	getValue: (book) => book.id,
	getLabel: (book) => book.title,
});

export function CollectionCaller() {
	return (
		<Combobox
			items={books}
			value={'a' as string | null}
			onValueChange={(next) => next?.toUpperCase()}
			itemToStringLabel={(id) => id.toUpperCase()}
		/>
	);
}

export function MultipleCollectionCaller() {
	return <Combobox multiple items={books} defaultValue={['a']} onValueChange={(next) => next.join(', ')} />;
}
