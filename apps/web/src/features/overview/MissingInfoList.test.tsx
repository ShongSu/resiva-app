import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import type { MissingInfo, PersonProfile } from '@resiva/domain';
import { createI18n } from '@resiva/i18n';
import { buildProfile, fixtureId } from '@resiva/test-fixtures';
import { createTestServices, LocationProbe, renderApp, seedPerson } from '../../test/appHarness';
import { MissingInfoList } from './MissingInfoList';

/** 缺失信息清单和"去补充"的跳转目标（functional-spec T12，US4.7）。 */
const PERSON: PersonProfile = buildProfile({ id: fixtureId(7), nickname: 'Test Aunt' });
const RANGE = { from: '2025-01-01', to: '2025-02-28' };

function item(
  code: MissingInfo['code'],
  section: MissingInfo['section'],
  range?: MissingInfo['range'],
): MissingInfo {
  return { code, profileId: PERSON.id, section, ...(range ? { range } : {}) };
}

function renderList(items: ReadonlyArray<MissingInfo>) {
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={createI18n('en-CA')}>
      <MemoryRouter>
        <MissingInfoList person={PERSON} items={items} />
        <LocationProbe />
      </MemoryRouter>
    </I18nextProvider>,
  );
  return user;
}

describe('MissingInfoList', () => {
  it('renders nothing for an empty list', () => {
    renderList([]);
    expect(screen.queryByTestId('missing-info')).not.toBeInTheDocument();
  });

  it.each([
    ['COVERAGE_GAP', 'coverage', '#section-coverage'],
    ['STATUS_GAP', 'status', '#section-status'],
    ['PR_START_DATE_MISSING', 'status', '#section-status'],
  ] as const)(
    'T12: %s goes to the right part of the person page with a full accessible name',
    async (code, section, hash) => {
      const user = renderList([item(code, section, RANGE)]);
      const button = screen.getByTestId(`missing-go-${code}`);
      expect(button).toHaveTextContent('Go add it');
      const label = button.getAttribute('aria-label') ?? '';
      expect(label).toMatch(/^Go add it: Test Aunt, /);
      // 名称里带上整句缺失说明，读屏用户不用靠上下文猜是哪一项。
      const sentence = screen.getByTestId(`missing-item-${code}`).firstElementChild?.textContent;
      expect(sentence).toBeTruthy();
      expect(label).toContain(sentence ?? '');
      await user.click(button);
      expect(screen.getByTestId('location-probe')).toHaveTextContent(`/family/${PERSON.id}${hash}`);
    },
  );

  it('T12: a complex case is only a sentence, with no button', () => {
    renderList([item('COMPLEX_CASE', 'special')]);
    expect(screen.getByTestId('missing-item-COMPLEX_CASE')).toHaveTextContent(
      'A special situation needs manual review.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('has no button for an unresolved trip (the trips page is not a U4 target)', () => {
    renderList([item('ONGOING_TRIP_UNRESOLVED', 'trips')]);
    expect(screen.getByTestId('missing-item-ONGOING_TRIP_UNRESOLVED')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('writes the missing range into the sentence', () => {
    renderList([item('COVERAGE_GAP', 'coverage', RANGE)]);
    expect(screen.getByTestId('missing-item-COVERAGE_GAP')).toHaveTextContent(
      /Location is unknown for .*Jan 1, 2025.*Feb 28, 2025.*Add trips or confirm/,
    );
  });
});

describe('MissingInfoList on the overview', () => {
  it('T12: a person without coverage gets a button that opens the coverage part of the person page', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Aunt',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
    });
    const { user } = renderApp(services);
    const card = await screen.findByTestId(`pr-card-${id}`);
    const button = await within(card).findByTestId('missing-go-COVERAGE_GAP');
    expect(button.getAttribute('aria-label')).toMatch(/^Go add it: Test Aunt, Location is unknown/);
    await user.click(button);
    expect(await screen.findByTestId('person-detail')).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      `/family/${id}#section-coverage`,
    );
  });
});
