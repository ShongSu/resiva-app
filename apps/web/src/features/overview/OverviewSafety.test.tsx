import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { ok } from '@resiva/domain';
import { buildFamily } from '@resiva/test-fixtures';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import { addDocument, openPanel } from '../../test/overviewHelpers';

/**
 * 总览的日志、键盘和无障碍检查（NFR4、security-design 7）。
 * axe 在 jsdom 里没有版面，所以颜色对比度（color-contrast）交给端到端测试里的真实浏览器检查。
 */
afterEach(() => {
  vi.restoreAllMocks();
});

const MOM = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
} as const;

async function seriousViolations(root: HTMLElement) {
  const results = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => ({
      id: violation.id,
      targets: violation.nodes.map((node) => node.target.join(' ')),
    }));
}

describe('console output on failure paths', () => {
  it('logs only error codes when a person’s snapshot cannot be read', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await addDocument(services, id, 'passport', '2026-12-01', 'Blue');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.facts, 'getPersonSnapshot').mockRejectedValue(
      new Error('boom Test Mom 2020-01-01 Blue'),
    );
    renderApp(services);
    const card = await screen.findByTestId(`pr-card-${id}`);
    expect(await within(card).findByTestId('card-error')).toHaveTextContent(
      /Can.t show this result \(error code ENGINE_ERROR\)|ENGINE_ERROR/,
    );
    // 其他区域（证件）不受影响。
    expect(await screen.findByTestId('document-reminders')).toBeInTheDocument();
    const lines = spy.mock.calls.map((call) => call.map(String).join(' '));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).toMatch(/^RESIVA_ERROR [A-Z_]+$/);
      expect(line).not.toMatch(/Test Mom|Blue|\d{4}-\d{2}-\d{2}/);
    }
  });

  it('writes nothing to the console on the happy path', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const logs = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    renderApp(services);
    const card = await screen.findByTestId(`pr-card-${id}`);
    await within(card).findByTestId('card-status');
    openPanel(`pr-explanation-${id}`);
    expect(errors).not.toHaveBeenCalled();
    expect(warnings).not.toHaveBeenCalled();
    expect(logs).not.toHaveBeenCalled();
  });
});

describe('keyboard operation of the calculation date bar', () => {
  it('sets a future date, sees the hint and goes back to today without a pointer', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    const { user } = renderApp(services);
    const input = await screen.findByTestId('calculation-date-input');
    input.focus();
    expect(input).toHaveFocus();
    await user.keyboard('{Control>}a{/Control}2027-01-10');
    expect(await screen.findByTestId('calculation-date-future')).toBeInTheDocument();
    expect(screen.getByTestId('calculation-date-summary')).toHaveTextContent(
      'Calculated to Jan 9, 2027',
    );

    for (let step = 0; step < 6; step += 1) {
      if (document.activeElement === screen.queryByTestId('calculation-date-today-button')) break;
      await user.tab();
    }
    expect(screen.getByTestId('calculation-date-today-button')).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.queryByTestId('calculation-date-future')).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('calculation-date-summary')).toHaveTextContent(
      'Calculated to Dec 21, 2026',
    );
  });

  it('shows a field error for an invalid date and keeps the last valid one', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    const { user } = renderApp(services);
    const input = await screen.findByTestId('calculation-date-input');
    input.focus();
    await user.keyboard('{Control>}a{/Control}2026-02-30');
    expect(await screen.findByTestId('calculation-date-error')).toHaveTextContent(
      'Enter a real date as YYYY-MM-DD.',
    );
    expect(screen.getByTestId('calculation-date-summary')).toHaveTextContent(
      'Calculated to Dec 21, 2026',
    );
  });

  it('gives the explanation summary keyboard focus and a full accessible name', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    const { user } = renderApp(services);
    const card = await screen.findByTestId(`pr-card-${id}`);
    await within(card).findByTestId('card-status');
    const summary = screen.getByTestId(`pr-explanation-${id}-summary`);
    summary.focus();
    expect(summary).toHaveFocus();
    // 原生 details 的 Enter 开合由浏览器完成，jsdom 不模拟，端到端测试里检查真实展开。
    await user.tab();
    expect(summary).not.toHaveFocus();
    expect(summary).toHaveAttribute(
      'aria-label',
      'Test Mom, PR residency obligation: how this is calculated',
    );
  });
});

describe('accessibility with axe', () => {
  it('has no serious or critical issues with one person, an open panel and reminders', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await addDocument(services, id, 'passport', '2026-12-01', 'Blue');
    const { container } = renderApp(services);
    const card = await screen.findByTestId(`citizenship-card-${id}`);
    await within(card).findByTestId('card-status');
    await screen.findByTestId('document-reminders');
    openPanel(`citizenship-explanation-${id}`);
    expect(await seriousViolations(container)).toEqual([]);
  });

  it('renders a 20-person overview (buildFamily(20)) without serious axe issues', async () => {
    const services = await createTestServices();
    const family = buildFamily(20);
    const ids: string[] = [];
    for (let index = 0; index < 20; index += 1) {
      ids.push(
        await seedPerson(services, {
          nickname: `Test Person ${index + 1}`,
          trackingStartDate: '2014-01-01',
          prStartDate: '2014-01-01',
          coverage: true,
        }),
      );
    }
    // 真实人员只有名字和 id；每个人的出行、身份和记录取自 buildFamily(20) 的 1,000 次出行规模数据。
    const profiles = new Map((await services.facts.listPeople()).map((p) => [p.id, p]));
    const snapshots = new Map(
      ids.map((id, index) => [id, { ...family.snapshots[index]!, profile: profiles.get(id)! }]),
    );
    vi.spyOn(services.facts, 'getPersonSnapshot').mockImplementation(async (id) =>
      ok(snapshots.get(id)!),
    );
    const { container } = renderApp(services);
    await waitFor(
      () => {
        expect(screen.getAllByTestId(/^pr-card-/)).toHaveLength(20);
        expect(screen.getAllByTestId(/^citizenship-card-/)).toHaveLength(20);
        expect(screen.getAllByTestId(/^oas-card-/)).toHaveLength(20);
        expect(screen.queryAllByTestId('card-status-computing')).toHaveLength(0);
        expect(screen.queryAllByTestId('oas-skeleton')).toHaveLength(0);
      },
      { timeout: 30_000 },
    );
    expect(
      screen.getAllByRole('heading', { level: 2, name: /^Results for Test Person/ }),
    ).toHaveLength(20);
    // 每个人三张卡片（PR、入籍、OAS），每张一个带名字的区域。
    expect(screen.getAllByRole('region', { name: /^Test Person \d+, / })).toHaveLength(60);
    expect(await seriousViolations(container)).toEqual([]);
  }, 90_000);
});
