# Contract Design — 澄清问题

输入：`inception/units-generation/unit-of-work.md`（8 个单元）、`inception/units-generation/unit-of-work-dependency.md`（依赖图和集成点）、`inception/domain-design/components.md`（4 个组件及其实体）、`inception/requirements-analysis/requirements.md`。已经定下的：所有单元打包成同一个静态网页应用，单元之间通过代码中的接口调用，不经过网络（unit-of-work-dependency 集成点）；计算规则是纯函数，不能引用界面、存储或浏览器 API（团队实践 Code Style）；没有服务器，也没有对外开放的网络 API。本阶段要定的是：单元和代码包之间的接口长什么样、谁负责、出错时怎么办，以及哪些文件格式算对外的正式约定。

## Q1. [契约] 哪些文件格式要作为对外的正式约定？

背景：应用没有网络 API，但用户会拿到和交回文件：JSON 备份、CSV 出行清单、CSV 导入模板。正式约定意味着有书面格式说明、版本号和兼容规则，以后改格式时不能悄悄破坏用户手里的旧文件。

A. JSON 备份格式和 CSV 出行格式（导出和导入共用一套列）都作为正式约定，各自写明格式说明和版本规则
B. 只有 JSON 备份格式是正式约定；CSV 格式写清列名即可，不做版本管理
C. 都不作为正式约定，按实现为准
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q2. [契约] 代码包之间的接口怎么定义？

背景：`packages/domain`（计算）、`packages/persistence`（存储）和 `apps/web`（界面）之间要传数据。可以只用 TypeScript 类型，也可以在运行时再检查一次数据结构。

A. 包之间只用 TypeScript 类型和接口（编译时检查）；运行时检查只放在信任边界上，即读入用户文件（恢复备份、CSV 导入）和从本地数据库读出旧版本数据时
B. 每个包的公开接口都在运行时检查输入（例如用 zod），包括内部调用
C. 只用 TypeScript 类型，任何地方都不做运行时检查
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q3. [契约] 这些接口的类型放在哪里，谁负责？

背景：例如"人员、出行、身份区间"这些实体类型，计算包和存储包都要用。计算包不能依赖存储包。

A. 实体类型和计算的输入输出类型放在 `packages/domain`；存储接口（仓储接口）也定义在 `packages/domain`，由 `packages/persistence` 实现；谁定义谁负责
B. 新建一个 `packages/contracts`，只放类型和接口，其他包都依赖它
C. 实体类型放在 `packages/domain`，存储接口放在 `packages/persistence` 自己定义
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [契约] 接口改动的规则是什么？

背景：一个人开发，所有包一起构建、一起发布，内部接口改了，编译器会立刻指出所有受影响的地方。真正需要兼容旧版本的，是用户设备上已有的本地数据和用户手里的备份文件。

A. 内部接口不设版本号，改动随代码一起改；本地数据和备份文件带格式版本号，旧版本按迁移步骤逐级升级，来自更新版本的文件拒绝读取
B. 内部接口也按语义化版本管理，每个包单独标版本号
C. 都不设版本号
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q5. [契约] 接口出错时怎么告诉调用方？

背景：常见的错误有：校验不通过（例如出行重叠、日期顺序不对）、记录不存在、本地数据库写入失败、文件格式不对。界面需要把校验错误显示在对应字段旁边。

A. 可以预料的错误（校验、冲突、格式不对、记录不存在）作为返回值返回，带错误代码和出错字段，由界面翻译成中英文提示；意外错误（数据库故障等）抛出异常，由界面统一显示"保存失败，数据没有改动"
B. 所有错误都抛出带类型的异常
C. 所有错误都作为返回值返回，包括数据库故障
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q6. [契约] 数据改动后，怎么通知界面和计算重新计算？

背景：修改一个人的身份或出行后，只需要重新计算受影响的人（FR2.4）。计算结果只缓存在内存里（ADR）。

A. 存储层在每次写入成功后发出一条应用内通知，说明哪些人的数据变了；计算缓存和界面订阅这条通知
B. 用本地数据库库自带的实时查询（例如 Dexie liveQuery），界面直接订阅查询结果，不单独设计通知
C. 不做通知，每次页面显示时都重新读取和计算
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q7. [契约] 数据库读写失败、或者浏览器不允许持久存储时，怎么处理？

背景：本地数据库可能因为空间不足、无痕模式或浏览器限制而失败。应用没有服务器可以重试或兜底。

A. 写入不自动重试：失败时整笔操作不生效，界面提示原因并保留用户填写的内容；持久存储申请被拒时只在设置里提示，不阻止使用
B. 写入失败时自动重试几次，仍失败再提示
C. 持久存储申请被拒时，阻止继续录入，直到用户确认风险
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Q1：只有 JSON 备份格式是对外的正式约定，写明格式说明、版本号和兼容规则。CSV 出行格式（导出和导入共用一套列）只写清列名和含义，不做版本管理。
- Q2：每个包的公开接口都在运行时检查输入（用 zod 这类结构校验库），内部调用也一样；读入用户文件和读出本地数据库数据时同样检查。zod 是纯计算库，放进 `packages/domain` 不违反"计算规则不得引用界面、存储和浏览器 API"的边界规则。
- Q3：实体类型、计算的输入输出类型和存储接口都定义在 `packages/domain`；`packages/persistence` 实现这些存储接口；谁定义谁负责。
- Q4：内部接口不设版本号，随代码一起改。本地数据和备份文件带格式版本号，旧版本按迁移步骤逐级升级，来自更新版本的文件拒绝读取。
- Q5：能预料的错误（校验不通过、冲突、格式不对、记录不存在）作为返回值返回，带错误代码和出错字段，界面翻译成中英文提示。运行时输入检查不通过也按校验错误返回（Q2 与 Q5 合起来的理解）。意外错误（数据库故障等）抛出异常，界面统一显示"保存失败，数据没有改动"。
- Q6：每次写入成功后，存储层发出一条应用内通知，说明哪些人的数据变了；计算缓存和界面订阅这条通知，只重新计算受影响的人。
- Q7：写入失败不自动重试，整笔操作不生效，界面说明原因并保留已填内容；持久存储申请被拒时只在设置里提示，不影响使用。

Does this all look correct before I generate the artifact?

Looks correct
Request changes

[Answer]: Looks correct
