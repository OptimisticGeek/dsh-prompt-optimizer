# 第五版提示词采用记录

日期：2026-12-21  
决定：用户同意采用第五版“老板的文字秘书”稿作为当前内置通用优化规则；不追加“自检句拉齐 Excel 两轮”的建议。

## 采用版本

- 文件：`prompt/smart_default.md`
- 结构：`Role（角色） → Instructions（指令） → Steps（步骤） → End Goal（目标） → Narrowing（约束） → 场景`
- 通用规则：1240 字符，SHA-256 `55228d286d3c9e772a6f5747430677185b6c1072cde345c6d0fbf4e75967b610`
- 开发场景：保持实测时注入的 `prompt/dev_default.md`，正文 359 字符，SHA-256 `9069e5a6e079afe04ac8958c07406f9a42a647308c2061d74a467c338d4360e6`
- 按智能场景注入当前开发场景后的有效 system：1773 字符，SHA-256 `fbcecf1694a7b9bb53dea86a90b678eb52f4b1d12cb6cc9312f8908cc332e5ef`

## 采用依据

同 5 个代表用例各 2 轮，最终版 10/10 正常结束，10 轮均可接受。原始输出：[raw-results-v5.json](raw-results-v5.json)，完整判读：[feedback.md](feedback.md)。过程版本 v1–v4 的反馈和原始记录均保留。

最终版相对前几版的关键改进：

- Excel 真实数据请求第一轮 197 字符，明确“请按以下要求完成页面开发”，写清真实数据与筛选限制、截图方式、授权不等待、交付可运行页面与文件、启动说明与验收；第二轮 123 字符较简，但仍是明确实现请求并可执行、可验收。
- “显著性计算”两轮 137、129 字符，都交付统计分析结果；方法、统计量、p 值或显著性水平、结论和判定标准齐全，不改成代码实现。
- 模式体验反馈 34、32 字符，简短自然；给负责人的反馈 34、37 字符，无外壳、无额外流程；结算页试探式方案 55、56 字符，保留试探并明确先判断、需要时给简单方案。

## 明确不改的事项

不追加“即使写得短也必须逐项指出动作、限制、交付物、完成标准”的自检口号。理由：当前唯一波动是 Excel 第二轮少了两栏显式表述，仍属可用；继续加强执行措辞曾把统计主题词推成代码实现，回归风险大于整齐度收益。后续观察不改提示词：只复测 Excel 与显著性两类，各 3 轮；只有 Excel 实际回到陈述句时，才考虑在 Instructions 的“要对方动手做事”内定向补“陈述句＋授权也要改成祈使句”。

本次采用落地没有追加模型调用。

## 代码与验证

- 重写 `prompt/smart_default.md`，开发场景未改。
- 调整 `src/shared/prompt.js` 的 `extractSceneBlock`：只提取 `{{scenes}}` 所在最近标题起到占位符的场景区块，供无占位符的自定义规则回退追加；不再连带复制前一个无关规则章节。
- 更新 `test/prompt.test.mjs`、`test/prompt-files.test.mjs`、`test/smart-prompt-preview.test.mjs`、`test/host.test.mjs`、`test/smart-default-injection.test.mjs` 的标题层级、场景注入点和新规则断言。
- 更新 `test/feedback-restraint-suite.test.mjs` 与 `test/short-execution-suite.test.mjs`，守卫反馈不泄漏流程、授权陈述改请求、统计不串代码实现。
- 更新 `docs/GUIDE.md`、`prompt/README.md`；旧修复记录标为历史。
- `node scripts/build.mjs` → built `index.js` 71649 bytes、`client.js` 133992 bytes，退出码 0。
- `node --test "test/*.test.mjs"` → tests 162 / pass 162 / fail 0。
- `git diff --check` → 无输出，退出码 0。

已保存自定义通用提示词的账号仍优先使用自己的规则；内置更新不会覆盖自定义内容。刷新或重载插件后采用新内置稿。
