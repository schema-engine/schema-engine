import { createContext, useContext, type ReactNode } from 'react';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { RecipeSlot, ViewModel, ViewNavigation } from '@schema-engine/forms/recipes';
import { getSlotConfig } from '@schema-engine/forms/recipes';

const ViewContext = createContext<ViewModel | null>(null);

export function ViewProvider({ children, value }: { children: ReactNode; value: ViewModel }) {
	return <ViewContext.Provider value={value}>{children}</ViewContext.Provider>;
}

/**
 * The view model of the form's recipe.
 *
 * @throws {Error} Outside a view context: a form has one only when it has a `view`, so in a form without one this
 * throws in every component, a child of `FormRenderer` included. `useFormWizard().current` reads the active step
 * there, and {@link useOptionalViewContext} returns `null`.
 */
export function useViewContext(): ViewModel {
	const context = useContext(ViewContext);
	if (!context) {
		throw new Error('useViewContext must be used within a ViewProvider');
	}
	return context;
}

export function useOptionalViewContext(): ViewModel | null {
	return useContext(ViewContext);
}

/** @throws {Error} Outside a view context, as {@link useViewContext} does. */
export function useActiveStep() {
	return useViewContext().activeStep;
}

/** @throws {Error} Outside a view context, as {@link useViewContext} does. */
export function useFormNavigation(): ViewNavigation {
	return useViewContext().navigation;
}

/**
 * Reads the complete config of one slot, typed by the slot schema's output.
 *
 * @throws {Error} Outside a view context, as {@link useViewContext} does.
 */
export function useViewConfig<TSchema extends StandardSchemaV1>(
	slot: RecipeSlot,
	schema: TSchema,
): StandardSchemaV1.InferOutput<TSchema> {
	return getSlotConfig(useViewContext().viewConfig, slot, schema);
}
