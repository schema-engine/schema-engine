import { Button } from '@/components/ui/button';
import { Trash2, Plus } from 'lucide-react';
import { FieldContent, FieldGroupRoot, FieldHint, FieldLabel } from '@/components/ui/schema-engine/components/field';
import { useMemo } from 'react';
import { useFormEngine, useFormField, useFieldArray } from '@schema-engine/forms-react/hooks';
import { ChildGrid, FormElements } from '@schema-engine/forms-react/primitives';
import {
	arrayItemScope,
	createArrayRowDefault,
	isNormalizedElementConfig,
	usesScalarArrayItem,
} from '@schema-engine/forms';
import type { ArrayElementsProps } from '@/components/schema-engine/forms/inputs/form-array-elements.types';
import { cn } from '@/components/schema-engine/forms/lib/utils';

interface ArrayItemProps {
	index: number;
	instanceId: string;
	config: ArrayElementsProps;
	scalar: boolean;
	canRemove: boolean;
	disabled: boolean;
	removeButtonText?: string;
	onRemove: (index: number) => void;
}

function ArrayItem({
	index,
	instanceId,
	config,
	scalar,
	canRemove,
	disabled,
	removeButtonText,
	onRemove,
}: ArrayItemProps) {
	const scope = arrayItemScope(config.name, index, instanceId, {
		scalar,
		parentInstanceId: config.instanceId,
	});

	return (
		<div className={cn('space-y-3 p-4 border border-border rounded-lg')}>
			<div className="flex items-start justify-between gap-3">
				<div className="flex-1">
					<ChildGrid elements={config.elements}>
						<FormElements
							elements={config.elements}
							namePrefix={scope.namePrefix}
							nameStrategy={scope.nameStrategy}
							instanceId={scope.instanceId}
						/>
					</ChildGrid>
				</div>

				{canRemove && (
					<Button
						variant="outline"
						size="icon-sm"
						isDisabled={disabled}
						onPress={() => onRemove(index)}
						aria-label={`${removeButtonText || 'Remove item'} ${index + 1}`}
					>
						<Trash2 />
					</Button>
				)}
			</div>
		</div>
	);
}

interface ArrayItemsListProps {
	fields: Array<{ id: string }>;
	config: ArrayElementsProps;
	scalar: boolean;
	canRemove: boolean;
	disabled: boolean;
	removeButtonText?: string;
	emptyStateMessage: string;
	onRemove: (index: number) => void;
}

function ArrayItemsList({
	fields,
	config,
	scalar,
	canRemove,
	disabled,
	removeButtonText,
	emptyStateMessage,
	onRemove,
}: ArrayItemsListProps) {
	if (fields.length === 0) {
		return <div className="text-center py-8 text-muted-foreground text-sm">{emptyStateMessage}</div>;
	}

	return (
		<div className="space-y-3">
			{fields.map((field, index) => (
				<ArrayItem
					key={field.id}
					index={index}
					instanceId={field.id}
					config={config}
					scalar={scalar}
					canRemove={canRemove}
					disabled={disabled}
					removeButtonText={removeButtonText}
					onRemove={onRemove}
				/>
			))}
		</div>
	);
}

interface ArrayActionsProps {
	canAdd: boolean;
	disabled: boolean;
	addButtonText?: string;
	onAdd: () => void;
}

function ArrayActions({ canAdd, disabled, addButtonText, onAdd }: ArrayActionsProps) {
	if (!canAdd) {
		return null;
	}

	return (
		<Button variant="outline" isDisabled={disabled} onPress={onAdd} className="w-full">
			<Plus />
			{addButtonText || 'Add item'}
		</Button>
	);
}

/**
 * The array's children as the engine knows them.
 *
 * @remarks
 * A custom render that copies the children loses what the engine marked on them, which decides the shape of a row and
 * without which an element is not rendered. Such a child is validated again on its own, so it keeps what the render
 * gave it. One the engine refuses is kept as given, and the failure is logged.
 */
function useEngineChildren(elements: ArrayElementsProps['elements']): ArrayElementsProps['elements'] {
	const { engine } = useFormEngine();
	return useMemo(() => {
		if (!elements.some((element) => !isNormalizedElementConfig(element))) return elements;
		return elements.map((element) => {
			if (isNormalizedElementConfig(element)) return element;
			try {
				return engine.validateElement(element);
			} catch (error) {
				console.error('An array child is not valid for its engine, so it renders as given', error);
				return element;
			}
		});
	}, [elements, engine]);
}

/**
 * Array field that manages dynamic lists of form fields.
 * Field paths and instance ids are composed at render time.
 *
 * @remarks The add and remove buttons take the React Aria `Button` props (`isDisabled`, `onPress`). A disabled array disables its add and remove buttons; its rows are disabled by the renderer. Its label
 * names the group of rows through `aria-labelledby` and has no `for`, since no one control stands for the array. The
 * group's `aria-describedby` names the array's description and error. The group carries no `aria-invalid`: its role
 * takes none, and its rows are fields of their own, valid while the array's count is not.
 */
export function FormArrayElements(given: ArrayElementsProps) {
	const config = { ...given, elements: useEngineChildren(given.elements) };
	const { fields, append, remove } = useFieldArray(config.name);

	const { error, errorProps, descriptionProps, fieldProps, containerStyles } = useFormField(config);

	const scalar = usesScalarArrayItem(config, config.elements);

	const disabled = Boolean(config.disabled);

	/** @remarks `append` takes one row or a list of them, so a row that is itself a list has to be passed in one. */
	const handleAdd = () => {
		append([createArrayRowDefault(config, scalar)]);
	};

	const handleRemove = (index: number) => {
		remove(index);
	};

	const canAdd = !config.maxItems || fields.length < config.maxItems;
	const canRemove = !config.minItems || fields.length > config.minItems;

	const emptyStateMessage = config.emptyStateMessage || 'No items added yet';
	const addButtonText = config.addButtonText || 'Add item';
	const removeButtonText = config.removeButtonText || 'Remove item';

	const labelId = `${fieldProps.id}-label`;

	return (
		<FieldGroupRoot style={containerStyles} hasError={Boolean(error)}>
			<FieldLabel id={labelId} hiddenLabel={!config.label} error={error}>
				{config.label || config.name}
			</FieldLabel>
			<FieldContent>
				<div
					role="group"
					aria-labelledby={labelId}
					aria-describedby={fieldProps['aria-describedby']}
					className="space-y-4"
				>
					<ArrayItemsList
						fields={fields}
						config={config}
						scalar={scalar}
						canRemove={canRemove}
						disabled={disabled}
						removeButtonText={removeButtonText}
						emptyStateMessage={emptyStateMessage}
						onRemove={handleRemove}
					/>

					<ArrayActions canAdd={canAdd} disabled={disabled} addButtonText={addButtonText} onAdd={handleAdd} />
				</div>
				<FieldHint
					error={error}
					errorProps={errorProps}
					description={config.description}
					descriptionProps={descriptionProps}
				/>
			</FieldContent>
		</FieldGroupRoot>
	);
}
