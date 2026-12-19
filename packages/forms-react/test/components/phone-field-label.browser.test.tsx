import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { ComponentProps } from 'react';
import en from 'react-phone-number-input/locale/en';
import { createFormEngine } from '@schema-engine/forms';
import { PhoneInputElementRegistration } from '@/components/schema-engine/forms/inputs/form-phone-input.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

/** The phone input as an app leaves it after passing its own `labels`, with no `country` among them. */
vi.mock('@/components/ui/schema-engine/components/phone-input', async (importOriginal) => {
	const { PhoneInput } = await importOriginal<typeof import('../../../../registry/shared/primitives/phone-input')>();
	const labels = { ...en, country: undefined } as unknown as typeof en;
	return { PhoneInput: (props: ComponentProps<typeof PhoneInput>) => <PhoneInput {...props} labels={labels} /> };
});

const engine = createFormEngine({ elements: [PhoneInputElementRegistration] });

test('the phone field names its country button by its own label when the labels name none', () => {
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'call',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{
								$type: 'phone-input',
								id: 'phone',
								name: 'phone',
								label: 'Telefon',
								defaultCountry: 'DE',
							},
						],
					},
				],
			})}
		/>,
	);

	expect(screen.getByRole('button', { name: `Telefon: ${en.DE}` })).toBeInTheDocument();
});
