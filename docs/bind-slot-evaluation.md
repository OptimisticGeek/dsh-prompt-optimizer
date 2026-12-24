# AuxiliaryModel.bindSlot 迁移评估（OPT-19）

日期：2026-12-24。对照运行安装 `@deepseek-ai/dsh-auxiliary-model` 0.4.0-alpha.1 源码核实（引用形如 `dsh-auxiliary-model/src/index.ts:NNN`）。本文只做评估，不含代码改动。

## 现状（已确认）

- 插件经 `src/host/auxiliary-route.js` 读取共享辅助模型服务的**私有** `config` 字段（`service.config.model.get()`、`service.config.candidates`，`auxiliary-route.js:41-45`）；该字段在官方服务中为 `private readonly`（`index.ts:112`），运行期可访问但属实现细节。
- 任何解析失败都静默回落主模型（`auxiliary-route.js:57-59,73-79`），测试覆盖 shapeless 服务与取消（`test/model-source-host.test.mjs:98-186`）；设置页经 `effectiveSource` 向用户解释回落原因。
- 取消缺口已修：两个 handler 把 abort signal 传入路由解析（`src/host/index.js`，T-0006/OPT-2），候选循环的 `signal?.aborted` 检查在生产路径生效。

## 公共 API 语义（已确认）

- `AuxiliaryModel.bindSlot(ctx, task, page)`（`index.ts:132-159`）：为调用方生命周期注册一个辅助任务槽（`settingsNs = SLOT_PREFIX + task.id`；`page='bundle'` 时 `rowId` 为插件 fiber id，即在辅助模型设置页出现一行；`page='builtin'` 面向独立/隐藏插件）。
- 返回句柄的 `resolve(primary, signal)`：声明冲突检查 → 等待服务就绪 → `service.select(descriptor, warn, primary, signal)`，内含 per-task preference、服务生命周期取消与主模型回落（`index.ts:147-158,224-266`）。
- 即：bindSlot 自带候选去重、取消与回落策略，可替代插件对私有字段的自行重实现。

## 设计冲突（迁移前必须决策）

1. **双设置面**：bindSlot 的任务槽会在辅助模型设置页注册一行用户可见配置（bundle 页），与插件自有的 `modelSource`（辅助/主模型显式二选一）构成同一问题的两个真相源；用户可能在两处做出不一致选择。
2. **语义映射**：插件的 `modelSource='primary'` 意为「本插件不用辅助服务」；bindSlot 的槽则假设总是走辅助服务策略，需要把 primary 选项映射为绕过槽或固定偏好，增加一层间接。
3. **reasoningEffort 联动**：插件的思考档位设置页读取「实际生效模型」的档位；迁移后生效模型解析移入服务，设置页刷新逻辑需同步核对。

## 结论与时机

- **现阶段保留现状**：fail-safe 完整、测试充分、取消缺口已修；私有字段当前形状与官方一致（已核实）。
- **迁移窗口**：DSH 大版本升级前重估——私有 `config` 字段形状最可能在大版本变化；若彼时出现静默退化（辅助选项恒回落主模型），按下列步骤迁移：
  1. `auxiliary-route.js` 改为 `bindSlot(ctx, { id, label, defaultSource }, 'builtin').resolve(primaryRoute, signal)`（用 builtin 页避免新增可见设置行）；
  2. 决策 `modelSource` 与任务偏好关系的用户文案；
  3. 同步改写 `test/model-source-host.test.mjs` 与设置页 `effectiveSource` 解释；
  4. 移除对私有 `config` 的读取与 shapeless 回退分支中不再需要的部分。
- **临时缓解**：保持 shapeless 回退与设置页回落解释；在升级检查清单中加入「辅助模型选项是否仍生效」一项。

## 后续注记（2026-12-24，老板决策后）

老板决定移除插件自有的辅助模型/档位选择功能，运行时统一沿用 DSH 共享辅助模型服务的用户选择。本次已落地：

- 设置页「优化模型」「思考档位」两个选择入口与 `modelSource`/`reasoningEffort` 设置项已删除；两者降级为停用兼容字段（可解析、界面不显示、宿主永不读取），「恢复默认设置」清回旧默认值。
- 运行时模型解析沿用本文「现状」所述的服务配置读取路径（去掉 modelSource 参数后恒跟随共享选择→失败回落主模型）；思考档位改为读取同一服务的共享 `reasoningEffort`，经模型公布档位校验，未设置/不可读/不受支持时回落内置 `low` 偏好再按最低思考开启档兜底。
- 本文「设计冲突」第 1 条（双设置面）已由移除插件自有设置化解：插件不再制造第二个真相源。第 2 条（modelSource='primary' 语义映射）随选项删除消失。第 3 条（设置页档位联动）随设置页删除消失；`/reasoning-efforts` 端点一并移除。
- **迁移窗口不变**：仍建议 DSH 大版本升级前重估。若届时共享服务配置形状变化导致静默退化（辅助选项恒回落主模型），按上文「迁移窗口」步骤改用 `bindSlot(..., 'builtin').resolve(primaryRoute, signal)`——现在迁移不再牵涉任何插件自有设置项的取舍，只剩解析路径替换。
