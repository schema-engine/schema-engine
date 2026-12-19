import { describe, test } from 'vitest';
import type {
	CheckboxGroupFieldConfig,
	ComboboxFieldConfig,
	RadioFieldConfig,
	SelectFieldConfig,
} from '@/default-elements/index';
import { hasSettledOptions, type BoundProps } from '@/index';

declare const select: SelectFieldConfig;
declare const combobox: ComboboxFieldConfig;
declare const checkboxGroup: CheckboxGroupFieldConfig;
declare const radio: RadioFieldConfig;
declare const bound: SelectFieldConfig & BoundProps<'options'>;

describe('hasSettledOptions', () => {
	test('takes the config of every choice element, bound or written in the document', () => {
		hasSettledOptions(select);
		hasSettledOptions(combobox);
		hasSettledOptions(checkboxGroup);
		hasSettledOptions(radio);
		hasSettledOptions(bound);
	});
});
