import { render } from '@testing-library/react';
import { describe } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import type { ConformanceMount } from '../../../../test-utils/renderer-conformance';
import { hostCascadeAcceptance } from '../../../../test-utils/host-cascade-acceptance';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';

const engine = createFormEngine({ elements: [InputElementRegistration, SubmitButtonElementRegistration] });

const mountReact: ConformanceMount = async ({ config }) => {
	const view = render(<FormRenderer config={engine.validateForm(config)} engine={engine} />);
	return { host: view.container, cleanup: view.unmount, update: async () => undefined };
};

describe('React registry fields under host rules', () => {
	hostCascadeAcceptance(mountReact);
});
