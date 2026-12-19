/**
 * Callers of the combobox primitive as 0.9.1 typed it, which still have to type-check.
 *
 * @remarks Compiled by the registry's `check-types`, never run and never installed. 0.9.1 typed every item and value as `unknown`, so a caller narrows them itself.
 */
import { useState } from 'react';
import { Combobox, ComboboxChip, ComboboxChips, ComboboxItem, ComboboxList } from '../primitives/combobox';

type Fruit = { id: string; name: string };

const fruits: Fruit[] = [{ id: 'a', name: 'Apple' }];

const isFruit = (item: unknown): item is Fruit => typeof item === 'object' && item !== null && 'name' in item;

export function NarrowingCaller() {
	const [name, setName] = useState<string | null>(null);

	return (
		<Combobox
			items={fruits}
			value={name}
			onValueChange={(next) =>
				setName(isFruit(next) ? next.name : typeof next === 'string' ? next.toUpperCase() : null)
			}
			itemToStringValue={(item) => (isFruit(item) ? item.id : String(item))}
			itemToStringLabel={(item) => (item as Fruit).name}
		>
			<ComboboxList>
				{(item, index) =>
					isFruit(item) ? (
						<ComboboxItem key={item.id} value={item}>
							{`${index} ${item.name}`}
						</ComboboxItem>
					) : null
				}
			</ComboboxList>
		</Combobox>
	);
}

export function UnknownAnnotatedCaller() {
	return (
		<Combobox
			multiple
			value={fruits}
			onValueChange={(next: unknown) => next}
			itemToStringLabel={(item: unknown) => String(item)}
		>
			<ComboboxChips>
				<ComboboxChip data-slot="fruit" onRemove={() => undefined}>
					Apple
				</ComboboxChip>
			</ComboboxChips>
			<ComboboxList>{(item: unknown) => <ComboboxItem key={String(item)} value={item} />}</ComboboxList>
		</Combobox>
	);
}
