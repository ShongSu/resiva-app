## Review

**Verdict:** READY
**Reviewer:** aidlc-product-lead-agent
**Date:** 2026-12-27T20:27:21Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261227-application-timeline/inception/refined-mockups/mockups.md > 1. 总览：申请进度卡片（示例第二行"工签延期"）；interaction-spec.md > 7. 识别"提交"步骤 | "其他"类型没有预设步骤，因此永远没有"提交（AOR）"，但卡片和详情里仍显示"还没有记录提交日期"。这句话会让用户以为补一个日期就能消除它，实际做不到；示例第二行正好展示了这个误导。 | 对"其他"类型不显示这句提示（只显示最近一步），或改成不暗示可补录的文字；同步修改示例行、文案表和 FR3.2 的对应说明。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261227-application-timeline/inception/refined-mockups/interaction-spec.md > 3. ApplicationFormDialog（"添加"按钮、保存） | 弹窗里"添加一步"一栏已填了步骤或日期但没点"添加"就点"保存"，会发生什么没有规定（丢弃、自动加入、还是报错）。这是 Q1 B 单弹窗方案最容易出现的操作，开发和测试无法据此判断对错。 | 写明规则，建议：栏位有未添加的内容时，保存先校验并加入该步骤，或提示"有一步还没添加"并把焦点移到"添加"按钮，不能静默丢弃。补一条对应的验收条目。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/refined-mockups/interaction-spec.md > 6. 文案（冲突行） | 英文冲突提示 "This person already has an {{type}} in progress" 的冠词不对："an PR application"、"an Other" 都不通顺，"其他"类型要用名称。 | 改成不依赖冠词的句式（例如 "An in-progress {{type}} already exists for this person"），并为"其他"类型单独写一条带名称的文案。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/refined-mockups/accessibility-checklist.md > A7；interaction-spec.md > 8. 键盘和焦点 | A7 和第 8 节称灰色预设步骤"读出已记录"，但文案表没有这个文字，原生 `select` 的 `option` 上只加 `aria-disabled` 也不会读出这句话。时间线里的"[改][删]"也没有说明无障碍名称，屏幕阅读器会读出多个相同的"改""删"。 | 把"已记录"写进选项的显示文字（如"体检（已记录）"）并加入中英文案；规定"改""删"按钮的无障碍名称包含步骤名称和日期。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/refined-mockups/interaction-spec.md > 8. 键盘和焦点；2. ApplicationsSection | 规定"弹窗关闭后焦点回到打开它的按钮"，但"标记为已结束""改回进行中"会让卡片换到另一个小标题下，原按钮已不存在，焦点去向没有规定；删除后同理。 | 规定这些情况的焦点落点（例如移到分组状态行，或新位置卡片的标题），并加入 A4 的验证。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/refined-mockups/interaction-spec.md > 3. ApplicationFormDialog（保存）；mockups.md > 7. 备份界面 | 保存、结束、删除写入失败时的错误状态没有定义（只写了成功读出）。另外恢复预览不显示申请数，用户恢复备份时看不到申请会被替换或丢失。 | 补一句写入失败时沿用现有保存失败的提示和重试方式；确认恢复预览是否需要至少一行提示"含申请记录"，或写明为什么不需要。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/refined-mockups/mockups.md > 全文（没有需求到界面的对应表） | 本计划没有用户故事，需求到界面的对应只能靠阅读。FR3.1 的"选中某一个人时只显示这个人的卡片"、FR4.3、FR5.3 在界面稿里没有明确的落点，评审和后续测试设计要自己对照。 | 在 mockups.md 末尾加一张简表，把 FR1–FR6 每条对应到界面稿的章节或写明"无界面"，并补上选中单个人时的卡片行为。 | New |

### Summary

界面稿沿用了现有的"证件"分组、`FormDialog`、`DeleteRecordDialog` 和总览卡片结构，与需求 FR1–FR6 基本一致，Q3 与 FR3.2 的冲突已由 F1 选 C 解决，示例天数（209 天、402 天）经核算正确。没有 Critical 问题，两项 Major 都有明确的补写办法，工程可以开始，但建议在批准时一并处理或记录这两项。
