import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { ApplicationInput, Id } from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/** 总览的"申请进度"卡片（FR3）。今天写死为 2026-12-22，只用虚构人物。 */
const FORBIDDEN_EN = /eligible|qualified|guarantee/i;
const FORBIDDEN_ZH = /有资格|合格|保证|预测|预计/;

const MOM = { nickname: 'Test Mom', trackingStartDate: '2020-01-01', coverage: true };

async function seedApplication(
  services: StorageServices,
  id: Id,
  input: Partial<ApplicationInput> = {},
) {
  const saved = await services.facts.saveApplication({
    profileId: id,
    kind: 'pr',
    status: 'in-progress',
    endDate: null,
    steps: [],
    ...input,
  });
  if (!saved.ok) throw new Error(`SEED_APPLICATION_FAILED ${saved.error.code}`);
  return saved.value;
}

describe('application progress card', () => {
  it('is not shown without an in-progress application', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await seedApplication(services, id, { status: 'ended', endDate: '2026-05-01' });
    renderApp(services);
    await screen.findByTestId(/^oas-card-/);
    expect(screen.queryByTestId(`application-card-${id}`)).not.toBeInTheDocument();
  });

  it('shows one row per in-progress application with the days and the latest step', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await seedApplication(services, id, {
      kind: 'pr',
      steps: [
        { presetKey: 'submitted', date: '2026-06-01' },
        { presetKey: 'biometrics', date: '2026-07-15' },
      ],
    });
    await seedApplication(services, id, {
      kind: 'citizenship',
      steps: [{ presetKey: 'submitted', date: '2026-12-02' }],
    });
    renderApp(services);
    const card = await screen.findByTestId(`application-card-${id}`);
    const rows = within(card).getAllByTestId('application-card-row');
    expect(rows).toHaveLength(2);
    // 提交日期较新的排在前面。
    expect(rows[0]).toHaveTextContent('Citizenship application');
    expect(within(rows[0]!).getByTestId('application-card-days')).toHaveTextContent(
      'Waiting 20 days',
    );
    expect(rows[1]).toHaveTextContent('PR application');
    expect(within(rows[1]!).getByTestId('application-card-days')).toHaveTextContent(
      'Waiting 204 days',
    );
    expect(within(rows[1]!).getByTestId('application-card-latest')).toHaveTextContent(
      'Latest step: Biometrics, Jul 15, 2026',
    );
    expect(within(card).getByTestId('application-card-note')).toHaveTextContent('for reference');
  });

  it('asks for a submission date for PR and citizenship, but not for the "other" type', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await seedApplication(services, id, { kind: 'pr' });
    await seedApplication(services, id, {
      kind: 'other',
      otherName: 'Test sponsorship',
      steps: [{ customName: 'Form sent', date: '2026-10-01' }],
    });
    renderApp(services);
    const card = await screen.findByTestId(`application-card-${id}`);
    const rows = within(card).getAllByTestId('application-card-row');
    expect(rows).toHaveLength(2);
    const other = rows.find((row) => row.textContent?.includes('Test sponsorship'))!;
    const pr = rows.find((row) => row.textContent?.includes('PR application'))!;
    expect(within(pr).getByTestId('application-card-no-submitted')).toBeInTheDocument();
    expect(within(other).queryByTestId('application-card-no-submitted')).not.toBeInTheDocument();
    expect(within(other).queryByTestId('application-card-days')).not.toBeInTheDocument();
    expect(within(other).getByTestId('application-card-latest')).toHaveTextContent(
      'Latest step: Form sent, Oct 1, 2026',
    );
  });

  it('links to the applications section of the person', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await seedApplication(services, id);
    const { user } = renderApp(services);
    await user.click(await screen.findByTestId('application-card-link'));
    expect(await screen.findByTestId('location-probe')).toHaveTextContent(
      `/family/${id}#section-applications`,
    );
  });

  it('uses Chinese text without the forbidden words', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await seedApplication(services, id, {
      steps: [{ presetKey: 'submitted', date: '2026-06-01' }],
    });
    await services.settings.update({ language: 'zh-Hans' });
    renderApp(services);
    const card = await screen.findByTestId(`application-card-${id}`);
    expect(within(card).getByTestId('application-card-days')).toHaveTextContent('已等待 204 天');
    expect(within(card).getByTestId('application-card-note')).toHaveTextContent('仅供参考');
    expect(card.textContent ?? '').not.toMatch(FORBIDDEN_ZH);
    expect(card.textContent ?? '').not.toMatch(FORBIDDEN_EN);
  });

  it('refreshes after a restore notice', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await seedApplication(services, id);
    renderApp(services);
    await screen.findByTestId(`application-card-${id}`);
    // 存储里的申请没有了（例如恢复了另一份备份），只发 restore 通知，卡片必须自己重读。
    vi.spyOn(services.facts, 'listApplicationsForProfiles').mockResolvedValue({
      applications: [],
      skipped: 0,
    });
    services.bus.publish({ kind: 'restore', profileIds: [id], occurredAt: '2026-12-22T10:00:00Z' });
    await waitFor(() =>
      expect(screen.queryByTestId(`application-card-${id}`)).not.toBeInTheDocument(),
    );
  });
});
