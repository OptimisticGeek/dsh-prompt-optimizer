# 提示词优化（dsh-prompt-optimizer）

DSH 本地自定义提示词优化插件。当前版本按用户确认的方案精简为：**基础提示词 + 全部场景能力（追加）+ 原始输入前的场景选择说明，一次模型请求完成**。不再有补充力度，不再有分类路由二次请求。

> 技术包名/模块/API 仍为 `dsh-prompt-optimizer`；本地 link 安装的 private 自定义插件，非官方签名。

## 一、精简后的完整流程

1. 输入：输入框原文 `{用户原始输入}`、已保存的基础提示词 `{提示词}`、所有已接受场景（内置八组 + 用户自定义组）、当前下拉选择 `smart` 或具体场景 id。
2. 系统输入：`buildOptimizationSystemPrompt({ basePrompt, groups })` 以基础提示词开头，随后把每个场景排列为能力块：

```text
{基础提示词}

### 日常问答
> {日常问答的场景提示词}

### 办公写作
> {办公写作的场景提示词}
...
```

   每个场景使用其显示名称作为 `###` 标题，场景 `prompt` 作为 `>` 引用内容；多行 prompt 每行都加 `> `。所有场景都会追加，不修改分组存储，不把场景写回基础提示词配置。
3. 用户输入：`buildOptimizationUserPrompt(text, { smart, sceneLabel })` 只生成一条指令加原文：
   - 智能优化：`请优化以下提示词，请根据内容的场景智能优化：\n{原始输入}`
   - 指定场景：`请优化以下提示词，请使用“{场景名称}”场景：\n{原始输入}`
4. 一次请求：Host `handleOptimizeRequest` 解析所选场景后直接调用 `runOptimization`，内部只有一次 `llm.stream`。无分类器、无第二次请求、无路由 token 预算。优化调用仍显式选择模型支持的 High 思考档，返回 `reasoning.optimization`。
5. 输出：模型可见文本经 `sanitizeOptimizedText` 清洗为纯文本后回填/发送。响应只返回实际选择元数据：智能模式为 `{id:"smart",label:"智能优化"}`，指定场景为该真实分组；不再返回 `level` 或 `reasoning.routing`。

### 智能优化与指定场景的区别

- **智能优化**：不是路由动作；只追加“请根据内容的场景智能优化”说明，由同一次优化调用里的 agent 根据原文和已追加场景能力自行选择运用，插件不解析其内部分类。
- **指定场景**：例如选择「代码实现」，仍把所有场景能力块附在基础提示词后，但原始输入前明确要求 `请使用“代码实现”场景`，agent 应按该场景能力优化。未知具体 id 回退到「日常问答」并明确使用该场景名称。
- 默认 `selectedGroupId: smart` 保留；发送前优化、手动图标只回填、撤销、重复点击保护等行为保留。

## 二、移除的功能与代码

- **补充力度**：删除 `ENHANCEMENT_LEVELS`、`normalizeEnhancementLevel`、Config `enhancementLevel`、Controller `enhancementLevel`、设置页“补充力度”选择与 API `level` 字段。旧 profile 中残留的该字段被忽略，agent 自行决定补充多少。
- **二次分类路由**：删除 `routePromptGroup`、`buildGroupRoutingSystemPrompt`、`parseRoutedGroupId`、`ROUTING_MAX_OUTPUT_TOKENS`、`ROUTING_REASONING_PREFERENCES` 及 `reasoning.routing`；`selectReasoningEffort` 只服务优化 High。
- **旧拼接方式**：删除 `composeOptimizerSystemPrompt`、`normalizeEnhancementLevel` 以及旧的 `【通用标准】/【当前分组】/【补充力度】` 拼装和旧 user 框架。
- 保留：自定义基础提示词（含旧默认精确迁移）、八组场景编辑/删除/恢复、纯文本 sanitize、发送前优化、Ctrl+Z 撤销、一次性点击锁。

## 三、本地构建与验证

要求 Node.js ≥20。构建脚本默认使用仓库的 `vendor` 依赖；本地开发可运行 `npm install` 安装 esbuild（也可通过 `DSH_ESBUILD_PATH` 指向已有 esbuild）。

更精简的验证命令：

```powershell
node --test "test/*.test.mjs"
```

最近一次构建与回归结果：

```powershell
npm install
npm test
```

- 构建退出 0：`index.js` **98412 bytes**、`client.js` **99719 bytes**。
- 测试退出 0：**63 passed / 0 failed**（移除补充力度/路由相关旧测试后）。覆盖：系统输入为基础提示词+全部八场景块；智能及指定场景 user 指令准确；smart 即使覆盖已保存具体组也只请求一次且返回 smart 元数据；具体组与未知组回退正确；自定义场景追加；runOptimization 单次 stream、High 档位、纯文本清洗；移除 enhancement API、路由函数与客户端旧文案；无补充力度无二次路由。
- 已实机重载并验证：手动停用/重新启用「提示词优化」并刷新；在测试会话输入“我想给客户管理系统加个导出功能，帮我写下需求”，选择默认智能优化，实际回填横幅显示 **“已优化并回填 · 智能优化”**（不再显示自动命中的具体组，证明走的是附加指令而非路由）；结果纯文本分段，内容自动采用了产品需求式的背景目标/范围边界/核心流程规则/验收与待确认问题。Ctrl+Z 恢复原文并清理草稿，随后切回用户原会话。

## 四、残余说明

- agent 在智能模式下究竟参考哪个场景属于模型内部行为，插件不再获知真实命中组，也不做第二次分类；界面只显示“智能优化”。
- 系统输入按用户指定使用 Markdown 标题/引用语法组织场景能力；优化输出仍强制纯文本。若场景很多，追加内容会变长，但只有一次请求。
- 精简后的请求与响应形状变化只在本插件内部消费；若曾有外部调用依赖 `level` 或 `reasoning.routing`，需相应调整。
