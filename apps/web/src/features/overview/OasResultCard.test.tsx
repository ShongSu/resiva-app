import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import { useOasResidence } from '../../app/CalculationProvider';

// 包一层间谍，只有"计算失败"那个测试替换返回值，其余测试走真实实现。
vi.mock('../../app/CalculationProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/CalculationProvider')>();
  return { ...actual, useOasResidence: vi.fn(actual.useOasResidence) };
});
const realUseOasResidence = vi.mocked(useOasResidence).getMockImplementation()!;

afterEach(() => {
  vi.mocked(useOasResidence).mockImplementation(realUseOasResidence);
});

/**
 * OAS 参考卡片的各种状态（frontend-components 第 2 节，BR4.5 至 BR4.7）。
 * 今天写死为 2026-12-22，已确认记录到 2026-12-21。
 */
const FORBIDDEN_EN = /eligible|qualified|guarantee/i;
const FORBIDDEN_ZH = /有资格|合格|保证/;

const oasCard = () => screen.findByTestId(/^oas-card-/);

describe('OAS card', () => {
  it('asks for a birth date and links to the profile section when it is missing', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Mom',
      trackingStartDate: '2020-01-01',
      coverage: true,
    });
    const { user } = renderApp(services);
    const card = await oasCard();
    expect(await within(card).findByTestId('oas-missing-birth')).toHaveTextContent(
      'Add a birth date to see this calculation.',
    );
    expect(within(card).queryByTestId('oas-computed')).not.toBeInTheDocument();
    // 固定说明在缺出生日期时也显示。
    expect(within(card).getByTestId('oas-reference')).toBeVisible();
    await user.click(within(card).getByTestId('oas-edit-birth-link'));
    expect(await screen.findByTestId('location-probe')).toHaveTextContent(
      `/family/${id}#section-profile`,
    );
  });

  it('shows the 18th birthday when the person is under 18', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Kid',
      trackingStartDate: '2020-01-01',
      birthDate: '2012-03-04',
      coverage: true,
    });
    renderApp(services);
    const card = await oasCard();
    expect(await within(card).findByTestId('oas-under-eighteen')).toHaveTextContent(
      'The calculation starts at age 18, on Mar 4, 2030.',
    );
    expect(within(card).queryByTestId('oas-computed')).not.toBeInTheDocument();
  });

  it('shows counted years, the three gaps, the n/40 ratio and the current-year days', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2010-01-01',
      birthDate: '2000-06-15',
      coverage: true,
    });
    renderApp(services);
    const card = await oasCard();
    // 18 岁生日 2018-06-15：第 1 至 8 个生日年完整计入，第 9 个生日年进行中。
    expect(await within(card).findByTestId('oas-counted-years')).toHaveTextContent(
      '8 years counted',
    );
    expect(within(card).getByTestId('oas-gap-10')).toHaveTextContent('2 years short of 10 years');
    expect(within(card).getByTestId('oas-gap-20')).toHaveTextContent('12 years short of 20 years');
    expect(within(card).getByTestId('oas-gap-40')).toHaveTextContent('32 years short of 40 years');
    expect(within(card).getByTestId('oas-fortieths')).toHaveTextContent('8/40');
    // 2026-06-15 至 2026-12-21 共 190 天。
    expect(within(card).getByTestId('oas-current-year')).toHaveTextContent(
      'Confirmed in Canada this birthday year: 190 days',
    );
    expect(within(card).queryByTestId('oas-incomplete-years')).not.toBeInTheDocument();
    expect(within(card).queryByTestId('oas-long-absence-years')).not.toBeInTheDocument();
  });

  it('shows "reached" for a threshold that is already met', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Mom',
      trackingStartDate: '2008-01-01',
      birthDate: '1990-01-01',
      coverage: true,
    });
    renderApp(services);
    const card = await oasCard();
    // 2008-01-01 满 18 岁，到 2025-12-31 共 18 个完整生日年。
    expect(await within(card).findByTestId('oas-counted-years')).toHaveTextContent(
      '18 years counted',
    );
    expect(within(card).getByTestId('oas-gap-10')).toHaveTextContent('10 years: reached');
    expect(within(card).getByTestId('oas-gap-20')).toHaveTextContent('2 years short of 20 years');
    expect(within(card).getByTestId('oas-gap-40')).toHaveTextContent('22 years short of 40 years');
  });

  it('shows the two not-counted lines only when they are above zero', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2020-01-01',
      birthDate: '2000-06-15',
      coverage: true,
      // 整天在外 365 天，其中 199 天在第 7 个生日年里，超过该年一半。
      trips: [['2024-01-01', '2024-12-31']],
    });
    renderApp(services);
    const card = await oasCard();
    // 记录从 2020-01-01 开始：第 1、2 个生日年记录不全。
    expect(await within(card).findByTestId('oas-incomplete-years')).toHaveTextContent(
      '2 birthday years are not counted because the records are incomplete',
    );
    expect(within(card).getByTestId('oas-long-absence-years')).toHaveTextContent(
      '1 birthday year is not counted because of a long absence',
    );
    expect(within(card).getByTestId('oas-counted-years')).toHaveTextContent('5 years counted');
  });

  it('always shows the reference note, the residence note and the official links', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2010-01-01',
      birthDate: '2000-06-15',
      coverage: true,
    });
    renderApp(services);
    const card = await oasCard();
    await within(card).findByTestId('oas-computed');
    const notes = within(card).getByTestId('oas-notes');
    expect(notes).toHaveProperty('open', true);
    expect(notes).toHaveTextContent('not an official decision');
    expect(notes).toHaveTextContent('not the same as days present in Canada');
    expect(notes).toHaveTextContent('Social security agreements');
    expect(within(card).getByTestId('oas-link-service')).toHaveAttribute(
      'href',
      expect.stringContaining('canada.ca'),
    );
    expect(within(card).getByTestId('oas-link-regulation')).toBeInTheDocument();
    expect(card.textContent ?? '').not.toMatch(FORBIDDEN_EN);
  });

  it('uses Chinese text without the forbidden words', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2010-01-01',
      birthDate: '2000-06-15',
      coverage: true,
    });
    await services.settings.update({ language: 'zh-Hans' });
    renderApp(services);
    const card = await oasCard();
    expect(await within(card).findByTestId('oas-counted-years')).toHaveTextContent('已计入 8 年');
    expect(within(card).getByTestId('oas-gap-10')).toHaveTextContent('距 10 年还差 2 年');
    expect(within(card).getByTestId('oas-notes')).toHaveTextContent('不是官方结论');
    expect(card.textContent ?? '').not.toMatch(FORBIDDEN_ZH);
  });

  it('says it cannot calculate when the calculation fails, and still shows the notes', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2010-01-01',
      birthDate: '2000-06-15',
      coverage: true,
    });
    vi.mocked(useOasResidence).mockReturnValue({ result: null, computing: false, failed: true });
    renderApp(services);
    const card = await oasCard();
    expect(await within(card).findByTestId('oas-error')).toHaveTextContent('Can’t calculate');
    expect(within(card).queryByTestId('oas-computed')).not.toBeInTheDocument();
    expect(within(card).getByTestId('oas-reference')).toBeVisible();
  });
});
