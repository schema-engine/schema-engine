import type { Meta, StoryObj } from '@ecopages/storybook-radiant-vite';
import { ActionTriggersDemo } from './action-triggers.demo.js';
import { realtimeDashboardPlay } from './action-triggers.play.js';
import { DirtyPathsDemo, DirtyPathsPairDemo, DirtyPathsSameNameDemo } from './action-dirty.demo.js';
import { dirtyPathsPairPlay, dirtyPathsPlay, dirtyPathsSameNamePlay } from './action-dirty.play.js';

const meta = {
	title: 'Capabilities/Actions',
	component: ActionTriggersDemo,
	parameters: {
		layout: 'padded',
		radiant: { cssImports: ['./action-triggers.demo.css'] },
	},
} satisfies Meta<typeof ActionTriggersDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RealtimeDashboard: Story = {
	play: realtimeDashboardPlay,
};

export const DirtyPaths: Story = {
	render: DirtyPathsDemo,
	play: dirtyPathsPlay,
};

export const DirtyPathsTwoForms: Story = {
	render: DirtyPathsPairDemo,
	play: dirtyPathsPairPlay,
};

export const DirtyPathsSameName: Story = {
	render: DirtyPathsSameNameDemo,
	play: dirtyPathsSameNamePlay,
};
