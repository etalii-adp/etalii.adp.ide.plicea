// The map as the design system's Storybook shows it: with outages, for one region, and without data.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { OutageMap } from '../src';

const meta = {
  title: 'Portal/Outage map',
  component: OutageMap,
  args: { source: '/fixtures/outages.json', refreshSeconds: 60 },
  argTypes: { region: { control: 'select', options: [undefined, 'North', 'South', 'Harbour'] } },
} satisfies Meta<typeof OutageMap>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithOutages: Story = {};
export const OneRegion: Story = { args: { region: 'North' } };
export const WithoutData: Story = { args: { source: undefined } };
