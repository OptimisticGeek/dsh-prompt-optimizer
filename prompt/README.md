# prompt 目录

这里存放插件内置的全部模型侧文本，是默认提示词与注入模板的唯一来源。修改 Markdown 文件后，重新运行 `npm run build` 并刷新／重载插件即可生效；代码里不再内嵌这些文字。

## 默认提示词（一个提示词一个文件）

| 文件 | 用途 | 首行声明 |
| --- | --- | --- |
| `base_default.md` | 所有场景共享的基础提示词，对应设置页的「基础提示词」。 | 角色说明（基础总纲，不带场景名） |
| `req_default.md` | 需求拆解的场景提示词。 | `## 需求拆解` |
| `ui-ue_default.md` | UI/UE 设计的场景提示词。 | `## UI/UE设计` |
| `dev_default.md` | 代码开发的场景提示词。 | `## 代码开发` |
| `qa_default.md` | 软件测试的场景提示词。 | `## 软件测试` |
| `ops_default.md` | 运维保障的场景提示词。 | `## 运维保障` |
| `comm_default.md` | 同事与领导沟通的场景提示词。 | `## 同事与领导沟通` |

命名规则：`base_default.md` 或 `${场景code}_default.md`。

- 每个场景文件**自带场景名称和 `##` 二级标题**，例如 `## 代码开发` 后空一行再写正文。标题是提示词的一部分，不是代码或模板再补的标签。
- 场景文件只写标题与场景提示词正文；标签、摘要和触发条件仍是场景元数据，由设置页编辑并注入智能模板。
- 读取时会去除 BOM、统一换行并清理文件首尾空白，正文内部 Markdown 保持原样。用户自定义的基础提示词和场景仍保存在插件设置里，优先级高于内置默认。
- 对历史自定义场景：若 prompt 自带任意 Markdown 标题则原样保留；若没有标题，渲染时会自动补 `## 场景标签`，保证标题恰好一次。

## 完整注入模板（两个文件）

- `scene_template.md`：用户指定某个具体场景时的 system 与 user 两段模板。
- `smart_template.md`：用户选择「智能场景」时的 system 与 user 两段模板，包含路由指引。

模板直接写成可读的 Markdown，不需要 HTML 注释标记。规则是：

1. 最后一个包含 `{{input}}` 的段落是 user 段，独占该占位符所在行，通常就是最后一句“改写末尾原文……”及其下一行 `"{{input}}"`。
2. user 段之前、与它隔一个空行的全部内容是 system 段。system 内可以有多个段落和空行。
3. 行尾空格会在渲染时清理；其余文字原样进入最终提示词。为了兼容也可以显式写 `<!-- dsh:system -->` / `<!-- dsh:user -->` 分段，但没有标记时按上述规则自动识别。

占位符使用双花括号，只能出现在模板中；写入占位符的值（用户原文、自定义提示词等）不会再次被解析。

| 模板 | 段落 | 可用占位符 |
| --- | --- | --- |
| `scene_template.md` | system | `{{basePrompt}}`、`{{scenePrompt}}` |
| `scene_template.md` | user | `{{sceneLabel}}`、`{{input}}` |
| `smart_template.md` | system | `{{basePrompt}}`、`{{scenes}}` |
| `smart_template.md` | user | `{{input}}` |

- `{{basePrompt}}`：实际生效的基础提示词（自定义优先，否则 `base_default.md`）。
- `{{scenePrompt}}`：具体场景的完整提示词，包含 `## 场景名` 标题与正文。
- `{{sceneLabel}}`：场景显示名，用于 user 段说明当前使用哪个场景，例如“代码开发”。
- `{{scenes}}`：按 JSON 顺序渲染的全部候选场景。每项保留场景文件自己的 `## 标题`，其后是触发条件与侧重点正文；没有场景时直接返回基础提示词，不渲染模板。
- `{{input}}`：用户待优化的原文，原样插入，不二次模板替换。

缺少必需占位符、出现未知占位符、找不到含 `{{input}}` 的 user 段或 system/user 之间缺少空行都会直接报错，避免模板写错后静默发送残缺提示词。

## 加载方式与构建

- **Host / Node 测试**：`src/host/prompt-files.js` 在运行时从本目录读取 `.md` 文件并交给纯函数 `createPromptKit` 组装；默认读取仓库根目录的 `prompt/`，也可用 `DSH_PROMPT_DIR` 指定其他目录。
- **浏览器**：`client.js` 无法直接读文件，构建时 `scripts/build.mjs` 以文本模块打包本目录的 Markdown，供设置页的实时预览使用；构建后与 Host 同源。
- 排查异常时，可使用 `node scripts/inspect-prompts.mjs` 查看当前加载的文件、模板校验与最终注入长度。
