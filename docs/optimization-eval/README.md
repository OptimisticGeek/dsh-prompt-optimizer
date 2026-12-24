# 评测资产说明

本目录保存提示词优化迭代的历史评测资产。**全部内容为带日期的历史快照**，描述当时的提示词稿、场景分类与基础设施；除注明为测试夹具的文件外，不反映当前交付状态。

## 结构

- `<topic>/cases.json`：评测用例集。其中 `output-adequacy`、`feedback-restraint`、`intent-understanding`、`short-execution` 四份是**测试夹具**——`test/adequacy-suite.test.mjs`、`test/feedback-restraint-suite.test.mjs`、`test/intent-suite.test.mjs`、`test/short-execution-suite.test.mjs` 按当前路径读取并断言数量、类别与判据，**不得移动或改名**。`staged`、`proportionality`、`final-redesign` 的 cases.json 仅被各自报告引用，无测试读取。
- `<topic>/report.md`：阶段性报告，均自我标注历史版本与当时口径。
- `<topic>/rounds/*.json`：逐轮原始评测输出（占本目录体积主体），仅被报告引用，无测试读取；保留作溯源，不承诺可重跑。
- `candidate-review/`：候选稿盲评归档。`raw-results.json` 与 `raw-results-v5.json` 逐字节相同（即已采用的 v5），v1 的原始数据在 `raw-results-v1.json`——`feedback-v1.md` 已改链到 v1 文件。

## 已撤出的 runner

报告曾引用的 `scripts/prompt-eval.mjs`、`scripts/prompt-intent-eval.mjs` 与 `npm run eval:intent` 已于 2026-12-22（155a0ac）有意撤出：`test/intent-suite.test.mjs` 显式断言这些脚本与 eval npm 脚本不得回归。因此各报告的「复现」指引只是历史参考；如需重评，应作为新决策重建 runner 与用例，而不是恢复旧脚本。

## 维护约定

- 新增评测先建新的 `<topic>/` 目录，不复用旧 rounds。
- 夹具 cases.json 的变更必须同步对应 suite 测试。
- 报告正文不改写以贴合当前口径；口径演进在本 README 说明。