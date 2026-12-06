import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { OutageMap } from '../src';
import type { Outage, Region } from '../src';

const regions: Region[] = [{ name: 'North', outline: [{ longitude: 4.8, latitude: 52.3 }, { longitude: 5.1, latitude: 52.5 }] }];
const outage: Outage = { id: 'o-1', area: 'North, Elm Park', kind: 'outage', status: 'Crew on site', homesAffected: 236, since: '09:12', position: { longitude: 4.9, latitude: 52.4 } };

const answers = (outages: Outage[]) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ outages, regions })));

test('a marker for every outage, which says where it is and how many homes it affects', async () => {
  answers([outage]);
  render(<OutageMap source="/api/outages" />);
  expect(await screen.findByRole('button', { name: /North, Elm Park: 236 homes/ })).toBeInTheDocument();
  expect(screen.getByText('1 open outage')).toBeInTheDocument();
});

test('a marker that is chosen is handed to the page', async () => {
  answers([outage]);
  const chosen = vi.fn();
  render(<OutageMap source="/api/outages" onSelect={chosen} />);
  (await screen.findByRole('button', { name: /Elm Park/ })).dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(chosen).toHaveBeenCalledWith(outage);
});

test('without a source the map says that it has no data, and asks for nothing', () => {
  const asked = answers([]);
  render(<OutageMap />);
  expect(screen.getByText(/No data binding/)).toBeInTheDocument();
  expect(asked).not.toHaveBeenCalled();
});

test('the outages are read again when the time between two readings has passed', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const asked = answers([outage]);
  render(<OutageMap source="/api/outages" refreshSeconds={30} />);
  await screen.findByRole('button', { name: /Elm Park/ });
  await vi.advanceTimersByTimeAsync(30_000);
  expect(asked).toHaveBeenCalledTimes(2);
});
