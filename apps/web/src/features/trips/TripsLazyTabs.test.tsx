import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/** 计划标签、日历标签和导入对话框按需加载后行为不变（U8 Step 6）。 */
const MOM = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
} as const;

describe('lazy-loaded trips tabs and import dialog', () => {
  it('does not mount the import dialog until the button is clicked, then opens it', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    const { user } = renderApp(services, { path: '/trips' });
    const button = await screen.findByTestId('trips-import-button');
    expect(screen.queryByTestId('import-dialog')).not.toBeInTheDocument();
    await user.click(button);
    expect(await screen.findByTestId('import-dialog')).toBeInTheDocument();
  });

  it('opens the planned tab and the calendar tab after loading them', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    const { user } = renderApp(services, { path: '/trips' });
    await user.click(await screen.findByTestId('trips-tab-planned'));
    expect(await screen.findByTestId('trips-planned-tab')).toBeInTheDocument();
    expect(screen.getByTestId('trips-tab-planned')).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByTestId('trips-tab-calendar'));
    expect(await screen.findByTestId('trips-calendar-tab')).toBeInTheDocument();
    await user.click(screen.getByTestId('trips-tab-actual'));
    expect(await screen.findByTestId('trips-add-button')).toBeInTheDocument();
  });

  it('opens the calendar tab straight from the tab parameter in the address', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    renderApp(services, { path: '/trips?tab=calendar' });
    expect(await screen.findByTestId('trips-calendar-tab')).toBeInTheDocument();
  });
});
