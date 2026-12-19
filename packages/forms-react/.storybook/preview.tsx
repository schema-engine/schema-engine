import type { Preview } from '@storybook/react-vite';
import { initialize, mswLoader } from 'msw-storybook-addon';
import { submitFormHandler } from '../src/stories/msw/submit-form';
import { StoryWrapper } from '../src/stories/shared/story-wrapper';
import '../src/styles/global.css';
import './recipes.css';

initialize({
	onUnhandledRequest: 'bypass',
});

const preview: Preview = {
	decorators: [
		(Story) => (
			<StoryWrapper>
				<Story />
			</StoryWrapper>
		),
	],
	parameters: {
		controls: {
			matchers: {
				color: /(background|color)$/i,
				date: /Date$/i,
			},
		},
		a11y: {
			test: 'error',
		},
		msw: {
			handlers: [submitFormHandler],
		},
	},
	loaders: [mswLoader],
};

export default preview;
