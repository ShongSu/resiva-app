import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import { openPanel } from '../../test/overviewHelpers';

/** 统一的免责整句出现的位置（FR21.1，US8.4 AC8.4.1）：引导、结果说明面板、报告预览。 */
const DISCLAIMER =
  'Resiva is an independent planning tool. It is not a government service and does not give legal advice. Results are for reference only.';

describe('common.disclaimer placement', () => {
  it('appears in the onboarding privacy step', async () => {
    const services = await createTestServices();
    const { user } = renderApp(services);
    await user.click(await screen.findByTestId('onboarding-language-en-CA-button'));
    const step = await screen.findByTestId('onboarding-privacy-step');
    expect(within(step).getByText(DISCLAIMER)).toBeInTheDocument();
  });

  it('appears at the bottom of the "how this is calculated" panel', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Mom',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
      coverage: true,
    });
    renderApp(services);
    const card = await screen.findByTestId(`pr-card-${id}`);
    await within(card).findByTestId('card-status');
    openPanel(`pr-explanation-${id}`);
    const disclaimer = await screen.findByTestId('panel-disclaimer');
    expect(disclaimer).toHaveTextContent(DISCLAIMER);
    const body = screen.getByTestId('explanation-body');
    expect(body.contains(disclaimer)).toBe(true);
    expect(body.lastElementChild).toBe(disclaimer);
  });

  it('appears in the report print head and foot, before the report disclaimer', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Mom',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
      coverage: true,
    });
    renderApp(services, { path: '/reports' });
    await screen.findByTestId('report-preview');
    for (const [id, container] of [
      ['report-disclaimer-page-head', 'thead'],
      ['report-disclaimer-page-foot', 'tfoot'],
    ] as const) {
      const common = screen.getByTestId(`${id}-common`);
      expect(common).toHaveTextContent(DISCLAIMER);
      expect(common.closest(container)).not.toBeNull();
      const report = screen.getByTestId(`${id}-text`);
      expect(
        common.compareDocumentPosition(report) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    // 正文里的两处只放报告免责句。
    expect(screen.queryByTestId('report-disclaimer-start-common')).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-disclaimer-end-common')).not.toBeInTheDocument();
  });
});
