# prompt 目录

这里存放插件内置的全部模型侧文本，是默认提示词与注入模板的唯一来源。修改 Markdown 文件后，重新运行 `npm run build` 并刷新／重载插件即可生效；代码里不再内嵌这些文字。

## 默认提示词（一个提示词一个文件）

| 文件 | 用途 |
| --- | --- |
| `base_default.md` | 所有场景共享的基础提示词，对应设置页的「基础提示词」。 |
| `req_default.md` | 需求拆解的场景正文。 |
| `ui-ue_default.md` | UI/UE 设计的场景正文。 |
| `dev_default.md` | 代码开发的场景正文。 |
| `qa_default.md` | 软件测试的场景正文。 |
| `ops_default.md` | 运维保障的场景正文。 |
| `comm_default.md` | 同事与领导沟通的场景正文。 |

命名规则：`base_default.md` 或 `${场景code}_default.md`。这些文件只放提示词正文，不放标题、触发条件、标签或摘要；场景标题、触发条件和引用格式属于注入模板。读取时会去除 BOM、统一换行并清理文件首尾空白，正文内部 Markdown 原样保留。用户自定义的基础提示词和场景仍保存在插件设置里，优先级高于内置默认。

## 完整注入模板（两个文件）

- `scene_template.md`：用户指定某个具体场景时的 system 与 user 两段模板。
- `smart_template.md`：用户选择「智能场景」时的 system 与 user 两段模板，包含路由指引。

每个模板必须按顺序包含 `<!-- dsh:system -->` 与 `<!-- dsh:user -->` 两行标记，标记前不能有正文。标记上的文字是最终发送内容；渲染时会去掉标记行及首尾空白。

占位符使用双花括号，只能出现在模板中；写入占位符的值（用户原文、自定义提示词等）不会再次被解析。

| 模板 | 段落 | 可用占位符 |
| --- | --- | --- |
| `scene_template.md` | system | `{{basePrompt}}`、`{{sceneLabel}}`、`{{sceneBody}}` |
| `scene_template.md` | user | `{{sceneLabel}}`、`{{input}}` |
| `smart_template.md` | system | `{{basePrompt}}`、`{{scenes}}` |
| `smart_template.md` | user | `{{input}}` |

- `{{basePrompt}}`：实际生效的基础提示词（自定义优先，否则 `base_default.md`）。
- `{{sceneLabel}}`：场景显示名，例如“代码开发”。
- `{{sceneBody}}`：场景正文，即对应 `*_default.md` 或用户自定义的场景 prompt。
- `{{scenes}}`：按 JSON 顺序渲染的全部候选场景，每项含标题、触发条件和侧重点；没有场景时模板不渲染，直接返回基础提示词。
- `{{input}}`：用户待优化的原文，原样插入，不二次模板替换。

缺少必需占位符、出现未知占位符或缺失分段标记都会直接报错，避免模板写错后静默发送残缺提示词。

## 加载方式与构建

- **Host / Node 测试**：`src/host/prompt-files.js` 在运行时从本目录读取 `.md` 文件并交给纯函数 `createPromptKit` 组装；默认读取仓库根目录的 `prompt/`，也可用 `DSH_PROMPT_DIR` 指定其他目录。
- **浏览器**：`client.js` 无法直接读文件，构建时 `scripts/build.mjs` 以文本模块打包本目录的 Markdown，供设置页的实时预览使用；构建后与 Host 同源。
- 排查异常时，可使用 `node scripts/inspect-prompts.mjs` 查看当前加载的文件、模板校验与最终注入长度。
