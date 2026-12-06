import { expect, test } from 'vitest';
import * as entry from '@schema-engine/forms';

test('the root entry exposes value validation and participation', () => {
	expect(entry).toHaveProperty('validateFormValues');
	expect(entry).toHaveProperty('resolveParticipation');
	expect(entry).toHaveProperty('foldFieldParticipation');
	expect(entry).not.toHaveProperty('collectStepFieldPaths');
});

test('the default-elements entry exposes fitsMask beside maskedInputConfigCheck', async () => {
	const { fitsMask, maskedInputConfigCheck } = await import('@schema-engine/forms/default-elements');

	expect(maskedInputConfigCheck).toBeDefined();
	expect(fitsMask('12-34', { mask: '00-00' })).toBe(true);
	expect(fitsMask('12-3', { mask: '00-00' })).toBe(false);
	expect(fitsMask('1234', { mask: '00-00', unmask: true })).toBe(true);
});
