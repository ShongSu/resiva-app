# Reverse Engineering Timestamp

## Run Record

- Date: 2026-12-27
- Commit: a34e0db9fa9dfaf04126ddfde78b47ff9c5c300d
- Depth: Standard
- Run type: full rescan，九个文件整体替换；上一次扫描只当线索，事实都已对照当前源码核对。
- 没有运行测试、构建或程序。

## Scope of Analysis

```yaml
scope_version: 1
kind: full
intent: application-timeline
fingerprint: 47136281ad141272d4ae0c15568f1c319d1d8aeb
analyzed:
  paths:
    - ./
  components:
    - resiva-app
    - "@resiva/domain"
    - "@resiva/persistence"
    - "@resiva/i18n"
    - "@resiva/ui"
    - "@resiva/test-fixtures"
    - "@resiva/web"
    - scripts
shallow:
  paths:
    - packages/persistence/test/
    - packages/domain/test/
    - packages/i18n/
    - packages/ui/src/
    - packages/domain/src/calendar/
    - packages/domain/src/import/
    - apps/web/src/features/backup/
    - apps/web/src/features/calendar/
    - apps/web/src/features/import/
    - apps/web/src/features/onboarding/
    - apps/web/src/features/planner/
    - apps/web/src/features/privacy/
    - apps/web/src/features/reports/
    - apps/web/src/features/settings/
    - apps/web/src/features/trips/
    - apps/web/src/features/people/
    - apps/web/src/lib/
    - apps/web/src/components/
    - apps/web/src/test/
    - apps/web/e2e/
    - apps/web/perf/
    - scripts/
    - docs/
```
