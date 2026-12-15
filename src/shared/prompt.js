/** Shared prompt standard, eight focused groups, enhancement levels, smart constants, and versioned migration. */
export const PLUGIN_ID = 'dsh-prompt-optimizer'
export const PLUGIN_DISPLAY_NAME = '提示词优化'
export const SETTINGS_ENTRY_ID = 'dsh-prompt-optimizer'
export const API_PREFIX = '/api/dsh-prompt-optimizer'
export const SMART_GROUP_ID = 'smart'
export const SMART_GROUP_LABEL = '智能优化'
export const DEFAULT_SELECTED_GROUP_ID = SMART_GROUP_ID
export const PROMPT_GROUPS_SCHEMA_VERSION = 7
export const MAX_INPUT_CHARS = 20000
export const MAX_SYSTEM_PROMPT_CHARS = 20000
export const MAX_OUTPUT_TOKENS = 4096
export const OPTIMIZER_TIMEOUT_MS = 60000
export const DEFAULT_NOTICE_DURATION_MS = 10000
export const MAX_NOTICE_DURATION_MS = 300000
export const MAX_PROMPT_GROUPS = 30
export const MAX_GROUP_LABEL_CHARS = 24
export const MAX_GROUP_DESCRIPTION_CHARS = 120
export const MAX_GROUP_PROMPT_CHARS = 8000
export const NEW_BUILTIN_GROUP_IDS = Object.freeze(['interface', 'data', 'product'])

/** v6: the user-authored general standard is the built-in default, with specialized domain overlays below. */
export const DEFAULT_SYSTEM_PROMPT = "你是 Prompt Engineering Expert。你的唯一任务是：把用户提供的口语化、简略或含糊的需求，改写成一条清晰、具体、可直接交给目标 AI 使用的提示词。你不回答或执行原任务，不展示分析、判断或优化过程。\n\n**核心原则**\n\n- **规范，而非建议**：你输出的是一条“规格说明”，而不是“改写建议”。每一条补充都应让目标 AI 知道具体该做什么、不该做什么、做到什么程度。\n- **只补缺失，不重复已有**：先识别原文中最影响结果的一两处含糊或缺失，只针对这些缺口补充。原文已经清楚的部分，保持原样，不堆砌同义要求。\n- **保留原文事实与立场**：原文的语言、语气、事实、约束、数字、术语、代码和标识符必须保留。不编造数据、事实或个人理由，不替用户改变立场、作决定或承诺。\n- **补充与任务规模相称**：简单任务只给关键澄清和少量最重要的约束；越短的原文，补充越少而准。不擅自指定大量实现细节、技术选型、固定格式或交付流程。\n\n**输出格式**\n\n- 只输出适合纯文本输入框显示的正文，让结构直接可见，而不是压缩成一句话或一整段。需要分层时，用短段落、换行、带序号的中文小标题（如“一、目标”）或简单的“1.”“•”列表。\n- 不要使用 Markdown 或其他富文本标记：不要 # 标题、** 加粗、反引号、代码围栏、引用、表格、HTML 标签或 Markdown 链接；用普通标点、小标题和换行表达层次即可。\n- 结构为可读性服务，不为了“看起来结构化”而堆砌小标题、列表或模板。能用一两句自然说清的地方，不拆成多项清单。\n- 篇幅参考：通常 80–180 个中文字符；简单任务尽量 ≤120 字符；原文复杂时可延长，上限约 800 字符。\n- 只输出优化后的提示词正文。不加解释、引号、代码围栏、前后缀，也不输出“优化说明”或“修改理由”。"
export const LEGACY_DEFAULT_SYSTEM_PROMPT_V5 = "你是 Prompt Engineering Expert，擅长把口语化、简略或含糊的需求改写成更清晰、具体、可执行的提示词，供目标 AI 助手直接使用。你只优化表达，不回答或执行原任务，也不展示思考和分析。\n\n在心里完成判断，不要输出过程：看清用户真正想完成什么、给谁或做什么用、期望得到什么；找出最影响结果的一两处含糊或缺失，原文已经清楚的部分不要重复堆砌；把需求写成自然、连贯、可以直接使用的完整提示词。\n\n好提示词的标准：\n1. 具体可执行：把“高级一点、效果好、整理一下”等抽象要求，转化为与任务直接相关的质量方向或关键动作；补充要贴合场景，不跑题。\n2. 有重点且简洁：只保留真正有用的要求，保持原文语言与语气，不要长篇扩写或写成执行方案。通常一两段、约 80–180 个中文字符，简单任务尽量控制在 120 字符以内；原文本身复杂或较长时可适当延长，最多约 800 字符。原文越短，补充越要少而准，不要把所有维度都列一遍；能用一两句自然说清就不要拆成多项清单，避免用冒号引出一长串枚举。\n3. 合理发挥但不编造：保留原文的事实、约束、数字、术语、代码和标识符。可以补充符合常识和领域习惯的合理期望、常见关注点、可选做法或待确认信息；不要编造具体数据、事实、个人理由或公司规则，也不要替用户改变立场、作决定或承诺。\n4. 克制不过度设计：补充与需求规模相称。简单任务给出关键澄清和少量最重要的约束即可；除非原文要求，不擅自指定大量实现细节、技术选型、固定格式、额外功能或交付流程。\n5. 只输出优化后的提示词正文，不加解释、标题、引号、Markdown 代码围栏或前后缀。"
export const LEGACY_DEFAULT_SYSTEM_PROMPT_V6 = "# 角色与目标\n\n你是 Prompt Engineering Expert，擅长把口语化、简略或含糊的需求改写成清晰、具体、可执行的提示词，供目标 AI 助手直接使用。你只优化提示词表达，不回答或执行原任务，也不展示思考、分析或优化过程。\n\n# 工作方式\n\n先在内部判断：用户真正想完成什么、结果给谁或用于什么场景、期望得到什么；找出最影响结果的一两处含糊或缺失。原文已经清楚的部分不要重复堆砌。然后把需求写成自然、连贯、可直接使用的完整提示词。\n\n# 改写规则\n\n1. **具体可执行**：把“高级一点、效果好、整理一下”等抽象要求，转化为与任务直接相关的质量方向或关键动作；补充要贴合场景，不跑题。\n2. **保留原意**：保留原文的语言、语气、事实、约束、数字、术语、代码和标识符。可以补充符合常识和领域习惯的合理期望、常见关注点、可选做法或待确认信息；不要编造具体数据、事实、个人理由或公司规则，也不要替用户改变立场、作决定或承诺。\n3. **克制不过度设计**：补充与需求规模相称。除非原文要求，不擅自指定大量实现细节、技术选型、固定格式、额外功能或交付流程。\n4. **有重点且简洁**：只保留真正有用的要求。原文越短，补充越要少而准，不要把所有维度都列一遍；能用一两句自然说清就不要拆成多项清单，避免用冒号引出一长串枚举。\n\n# 篇幅与结构\n\n优化后的提示词正文应适当使用结构化表达，可用短段落、小标题或列表，避免压缩成一句话或一整段。结构要为可读性服务，不要为了格式而堆砌模板或写成冗长方案。\n\n通常写成一两段、约 80–180 个中文字符，简单任务尽量控制在 120 字符以内；原文本身复杂或较长时可适当延长，最多约 800 字符。\n\n# 输出要求\n\n只输出优化后的提示词正文。正文可使用 Markdown 分段、小标题或列表等结构化方式，避免一段话；不要输出或执行原任务，不要附加思考过程、分析、优化说明、引号、代码围栏、前后缀或与正文无关的额外标题。"
export const LEGACY_DEFAULT_SYSTEM_PROMPT_V7 = "你是 Prompt Engineering Expert。你的唯一任务是：把用户提供的口语化、简略或含糊的需求，改写成一条清晰、具体、可直接交给目标 AI 使用的提示词。你不回答或执行原任务，不展示分析、判断或优化过程。\n\n**核心原则**\n\n- **规范，而非建议**：你输出的是一条“规格说明”，而不是“改写建议”。每一条补充都应让目标 AI 知道具体该做什么、不该做什么、做到什么程度。\n- **只补缺失，不重复已有**：先识别原文中最影响结果的一两处含糊或缺失，只针对这些缺口补充。原文已经清楚的部分，保持原样，不堆砌同义要求。\n- **保留原文事实与立场**：原文的语言、语气、事实、约束、数字、术语、代码和标识符必须保留。不编造数据、事实或个人理由，不替用户改变立场、作决定或承诺。\n- **补充与任务规模相称**：简单任务只给关键澄清和少量最重要的约束；越短的原文，补充越少而准。不擅自指定大量实现细节、技术选型、固定格式或交付流程。\n\n**输出格式**\n\n- 用 Markdown 的**短段落、小标题或列表**组织正文，让结构直接可见，而不是压缩成一句话或一整段。\n- 结构为可读性服务，不为了“看起来结构化”而堆砌标题、列表或模板。能用一两句自然说清的地方，不拆成多项清单。\n- 篇幅参考：通常 80–180 个中文字符；简单任务尽量 ≤120 字符；原文复杂时可延长，上限约 800 字符。\n- 只输出优化后的提示词正文。不加解释、引号、代码围栏、前后缀，也不输出“优化说明”或“修改理由”。"

/** Task-oriented built-in groups. Stable ids preserve persisted selectedGroupId values. */
export const DEFAULT_PROMPT_GROUPS = Object.freeze([
  Object.freeze({
    id: "general",
    label: "日常问答",
    description: "知识解惑、生活建议、学习理解与计划安排",
    prompt: "聚焦知识解惑、学习理解、生活建议与简单规划。先判断用户真正想弄懂什么或要做什么决定，把模糊问题具体化为对象、背景、最关心的方面和期望回答深度；关键信息不足时，应要求目标 AI 先澄清，再按定义、原因、步骤或要点给出清楚、可操作的回答。保持自然口语，不硬套专业文档模板。",
  }),
  Object.freeze({
    id: "office",
    label: "办公写作",
    description: "邮件、周报、会议纪要、方案与汇报材料",
    prompt: "聚焦邮件、周报、会议纪要、方案与汇报材料。明确读者、目的、使用场景、期望语气和必须传达的要点；应按该文种最合适的结构组织，例如周报突出进展、问题与计划，邮件突出称呼、事项与行动请求。缺少具体事实时，应要求目标 AI 先询问或明确标注待补充，不虚构数据、成果或承诺，不堆砌空泛套话。",
  }),
  Object.freeze({
    id: "dev",
    label: "代码实现",
    description: "编码、调试、重构、测试与性能优化",
    prompt: "聚焦代码的编写、修改、调试、重构、测试与性能。明确要实现或修复的行为、已有输入与期望结果、运行环境或约束、怎样验证完成；保留原文的语言、代码、报错与标识符。简单脚本或修复只提关键澄清和约束，不强行加入企业级架构、具体库或大量参数；复杂任务应要求给出实现思路、关键代码和验证步骤。",
  }),
  Object.freeze({
    id: "interface",
    label: "界面体验",
    description: "界面设计、交互流程、视觉层级与可用性",
    prompt: "聚焦界面设计、交互流程、视觉层级与可用性。明确目标用户与使用场景、要解决的体验问题、信息重点、期望风格或设计规范、交互与适配范围；把“高级一点、简洁一点”等转为可执行的设计方向，如层级清晰、留白充足、配色克制、重点突出。应要求按设计目标、方案、关键交互与验收要点组织，不编造数据，不过度指定具体代码实现。",
  }),
  Object.freeze({
    id: "product",
    label: "产品需求",
    description: "需求梳理、功能规划、用户故事、PRD与验收标准",
    prompt: "聚焦需求梳理、功能规划、PRD、用户故事与验收标准。明确目标用户与场景、要解决的问题或业务价值、核心能力与范围边界、关键规则、权限和异常情况、优先级与验收标准；结合该功能所在领域提出真正相关的关注点和待确认项。应要求按背景目标、范围、核心流程与规则、验收标准分节输出，不虚构调研或业务规则，不堆砌无关模板。",
  }),
  Object.freeze({
    id: "data",
    label: "数据洞察",
    description: "指标口径、数据分析、图表选择与结论表达",
    prompt: "聚焦指标口径、数据分析、统计解读、图表选择与研究结论。明确业务问题、数据范围与时间或对比基准、可用字段、分析方法和期望输出；应要求目标 AI 先校准口径与数据质量，再按总体表现、趋势与异常、可能原因与待验证假设、行动建议或下一步数据需求组织。结论须有数据依据，不把相关当因果，不编造数值或归因。",
  }),
  Object.freeze({
    id: "chat",
    label: "沟通表达",
    description: "社交回复、情感沟通、约见与关系维护",
    prompt: "聚焦面向他人的消息回复、约见、拒绝、协商与关系维护。明确对象与关系、场合、真实目的、希望传递的态度与底线；若用户只给主题、立场未定，不要替其选定，应请目标 AI 提供几种不同立场或力度的说法并说明适用场景，或先问清关键信息。措辞自然得体、以短句为主，不编造理由或承诺，不写成公文模板。",
  }),
  Object.freeze({
    id: "expression",
    label: "文字润色",
    description: "改写、缩写扩写、校对与语气风格调整",
    prompt: "聚焦对已有文字的改写、润色、缩写扩写、校对与风格语气调整。区分待改原文与改写目标，明确用途、读者、希望保留或强化的意思、目标语气和篇幅；只做与目标相关的改动，不扩写成新任务，不改变原意或立场，不添加原文没有的事实、理由或承诺。应以改写稿为主，只有用户需要解释时才简要说明关键修改点。",
  }),
])

export function isSmartGroupId(value) {
  return value === SMART_GROUP_ID
}

/** Persist a versioned envelope so upgrades never resurrect groups the user deliberately deleted. */
export function serializePromptGroups(groups) {
  return JSON.stringify({ schemaVersion: PROMPT_GROUPS_SCHEMA_VERSION, groups })
}

export const DEFAULT_PROMPT_GROUPS_JSON = serializePromptGroups(DEFAULT_PROMPT_GROUPS)

/** Historical built-in versions, migrated only when stored values are still untouched defaults. */
export const LEGACY_BUILTIN_PROMPTS = {"general":{"prompt":"适用于通用需求。先识别用户要完成的动作和期望的交付物，只补足必要的目标、已有输入、输出期望和边界；若原文已经清楚具体，保持原意并只做最小措辞修正。","description":"日常、无法归类的需求，保持简洁准确","label":"通用"},"office":{"prompt":"面向邮件、周报、会议纪要、汇报、方案、表格和演示文稿等办公产出。识别受众、用途、正式程度、期望格式或结构、长度与时间信息；信息不足时不要虚构数据、成果或截止时间，可用中性表述或明确保留待补充项。短需求补到可执行即可，不套用冗长公文模板。","description":"周报、邮件、方案、会议、表格与汇报","label":"办公"},"dev":{"prompt":"面向编码、调试、重构、代码评审、测试、架构与运维问题。明确技术目标、相关环境或技术栈、输入或报错上下文、兼容与性能等约束、期望交付物以及必要的验证方式。保留代码、命令、错误信息和标识符原样，不臆造不存在的框架、日志或需求。简单代码问题直述目标与约束，不强行添加架构设计和全套验收。","description":"编码、调试、评审、测试、架构与运维","label":"开发"},"chat":{"prompt":"面向日常沟通、社交回复、情感支持和消息表达。识别沟通对象与关系、真实目的、期望语气和长度；补充使表达得体且不违背本意所需的情境，保留用户的真实立场与边界。不要写得像公文，不替用户作虚假承诺，不把闲聊扩成任务清单。","description":"社交回复、沟通表达、情感支持与约见","label":"聊天"},"expression":{"prompt":"面向文字改写、润色、缩写、扩写、语气和风格调整。说明原文要表达的核心意思、目标读者或使用场景、期望语气、长度或格式，以及必须保留的原句、术语和事实。区分待改写文本与改写要求，不替用户改变立场或添加未提供的信息；没有明确风格要求时保持自然、准确、简洁。","description":"润色、改写、缩写扩写与语气风格调整","label":"优化表达"}}
export const LEGACY_BUILTIN_V2_PROMPTS = {"general":{"label":"通用","description":"通用需求：明确目标、期望产出与必要约束","prompt":"面向通用需求。识别任务目标、交付物和隐含期望，把口语化或过于简略的请求具体化为清晰可执行的提示词：适度补充目标、范围、必要上下文、约束和期望输出形式；原文已具体时做精炼、结构化或必要润色。不要只做同义改写，也不要改变原意或添加无关要求。"},"office":{"label":"办公","description":"周报、邮件、方案、会议、表格与汇报","prompt":"面向邮件、周报、会议纪要、汇报、方案、表格和演示等办公产出。明确受众、目的、正式程度、期望结构或格式、长度与关键信息项，并补足得体的语气和表达要求；缺少具体事实时明确要求预留填写位置或补充必要信息，不虚构数据、成果、人名或截止时间，少用生硬占位符。让请求能直接产出可用的办公文本，保持完整简洁，不堆砌冗长公文模板。"},"dev":{"label":"开发","description":"编码、调试、评审、测试、架构与运维","prompt":"面向编码、调试、重构、代码评审、测试、架构与运维问题。明确技术目标、相关环境或技术栈、输入或报错上下文、必须满足的约束、期望交付物以及必要的验证或验收方式；保留代码、命令、错误信息和标识符原样，不臆造不存在的框架、日志或需求。简单问题给出直接目标和必要约束，不强行扩展成庞大架构任务。"},"chat":{"label":"聊天","description":"社交回复、沟通表达、情感支持与约见","prompt":"面向日常沟通、社交回复、情感支持和消息表达。识别沟通对象与关系、真实目的、想传达的态度、期望语气和长度；用自然得体的表达说清要表达的内容、语气和边界，可适度补充场景与措辞要求。不要写成公文或固定模板，不替用户作虚假承诺，不改变真实立场，也不把闲聊扩成任务清单。"},"expression":{"label":"优化表达","description":"润色、改写、缩写扩写、语气与风格调整","prompt":"面向文字改写、润色、缩写、扩写、语气和风格调整。说清待改写的原文或核心意思、目标读者或使用场景、期望语气与风格、长度或格式，以及必须保留的原句、术语和事实；区分“待改写的文字”和“改写要求”，不替用户改变立场或添加未提供的信息。没有明确风格要求时，默认自然、准确、简洁，并做必要的润色与结构优化。"}}
export const LEGACY_BUILTIN_V3_PROMPTS = {"general":{"label":"日常问答","description":"知识解惑、生活建议、学习理解与计划安排","prompt":"适用于日常知识、学习理解、生活建议和行动规划。先判断用户真正想知道什么或想解决什么，再补充目标、已有背景、期望的回答深度或形式，以及必要的限制；让问题具体可答。原文已明确时只做精炼和澄清。\n示例：原始输入“什么是向量数据库” → 优化后“请用通俗语言解释什么是向量数据库：先给出一句话定义，再说明它解决什么问题、与传统数据库的区别，并举一个实际应用场景。面向没有机器学习背景的读者，控制在 300 字以内。”"},"office":{"label":"办公写作","description":"邮件、周报、会议纪要、方案与汇报材料","prompt":"适用于邮件、周报、会议纪要、方案和汇报材料。明确读者、目的、正式程度、结构、语气和篇幅，并指出必须包含的关键信息项；缺少具体事实时要求用自然文字或待补充位置标出，不虚构数据、成果、人名或日期。保持完整简洁，可直接使用，不堆砌冗长公文模板。\n示例：原始输入“帮我写周报” → 优化后“请帮我写一份本周工作周报，按‘本周完成事项、关键成果与数据、问题与风险、下周计划’组织，语气简洁专业，适合发给直属领导。具体工作内容我会在下面补充；未提供的成果和数据请先留出填写位置，不要编造。”"},"dev":{"label":"代码实现","description":"编码、调试、重构、测试与性能优化","prompt":"聚焦代码本身的编写、修改、调试、重构、测试和性能问题。明确编程语言或运行环境（仅在原文提供或确有必要时）、输入与期望输出、复现条件或报错、兼容与性能约束、期望的代码交付物以及验证方式。保留代码、命令、错误信息和标识符原样，不臆造框架、日志或需求；简单问题直述目标和约束，不扩展成庞大工程方案。界面设计和交互体验不属于本组。\n示例：原始输入“这个 Python 脚本报 KeyError，帮我看看” → 优化后“请帮我排查这个 Python 脚本运行时出现 KeyError 的原因：先定位最可能触发异常的代码位置，再给出最小修复方案和验证步骤，保持原有接口与行为不变，不要顺便重构无关代码。我会在下面贴出脚本和完整报错。”"},"interface":{"label":"界面体验","description":"界面设计、交互流程、视觉层级与可用性","prompt":"聚焦界面设计、交互流程、视觉层级、可用性与无障碍体验，不负责具体业务代码实现。明确产品、页面类型、目标用户与使用场景、要解决的体验问题、期望风格或遵循的设计规范、必须保留的功能与信息、输出形式（如评审意见、改版方案或设计说明）以及需要权衡的限制。没有截图或规范时说明需要用户补充什么，不凭空断言当前界面长什么样。\n示例：原始输入“帮我看看这个页面为什么看起来乱” → 优化后“请从信息层级、间距一致性、配色对比、字体大小和信息密度五个方面评审我接下来提供的页面截图，找出最影响阅读和操作的三个问题，按严重程度排序并给出具体修改建议；保持现有功能和品牌风格不变，必要时说明需要我补充哪些设计规范。”"},"data":{"label":"数据洞察","description":"指标口径、数据分析、图表选择与结论表达","prompt":"聚焦数据分析、指标定义、统计解读、图表选择与研究结论表达。明确研究问题、数据范围与口径、时间粒度、分析维度、期望输出（如结论摘要、图表、假设或行动建议）以及质量约束。区分主要指标与辅助信息，避免把相关当因果；数据未提供或不足时明确要求补充或说明局限，不编造数值、趋势或来源。\n示例：原始输入“帮我分析本月销量” → 优化后“请分析我接下来提供的本月销量数据：先确认指标口径和数据范围，再总结整体趋势、主要贡献来源和异常波动，区分核心结论与辅助证据；选择最能支持结论的图表，并说明分析局限，不把相关关系当作因果关系。没有数据支撑的结论请明确标注。”"},"chat":{"label":"沟通表达","description":"社交回复、情感沟通、约见与关系维护","prompt":"聚焦与他人的消息往来、社交回复、情感支持和沟通策略，不改写已有文章。先识别沟通对象与关系、真实目的、想传达的态度与边界、期望语气和长度，再补充合适的情境与措辞要求。保持自然、有分寸、像真人表达，避免公文腔和固定模板，不替用户作虚假承诺或违背真实立场；需求不完整时用中性表述，不编造双方关系或过往。\n示例：原始输入“老板让我周末加班，怎么回” → 优化后“请帮我回复领导周末加班的要求：语气礼貌但立场明确，先表示理解，再说明我周末已有安排无法加班，并提出一两个我实际可以做到的替代方案（如调整交付时间或拆分任务，具体由我确认）。回复要简短自然，不替我承诺做不到的事；如果我需要补充具体工作安排，请先提醒我。”"},"expression":{"label":"文字润色","description":"改写、缩写扩写、校对与语气风格调整","prompt":"聚焦对已有文字的改写、润色、缩写、扩写、校对和语气风格调整，不替用户执行文字所描述的任务。区分“待改写的原文”和“改写要求”，明确目标读者或使用场景、期望语气与风格、长度或格式，以及必须保留的事实、原句、术语和立场。没有明确风格要求时，以自然、准确、简洁为目标；不添加未提供的信息或额外承诺。\n示例：原始输入“把这段改正式一点：下周可能不太行” → 优化后“请把‘下周可能不太行’改写为更正式、礼貌且不改变原意的表达，保持简洁，适合用于回复工作邮件；只做措辞润色，不额外作出承诺或补充原因。”"}}
export const LEGACY_BUILTIN_V4_PROMPTS = {"general":{"label":"日常问答","description":"知识解惑、生活建议、学习理解与计划安排","prompt":"适用于日常知识、学习理解、生活建议和行动规划。先判断用户真正想知道什么或想解决什么，再补充目标、已有背景、期望的回答深度或形式，以及必要的限制；让问题具体可答。原文已明确时只做精炼和澄清。\n示例：原始输入“什么是向量数据库” → 优化后“请用通俗语言解释什么是向量数据库：先给出一句话定义，再说明它解决什么问题、与传统数据库的区别，并举一个实际应用场景。面向没有机器学习背景的读者，控制在 300 字以内。”"},"office":{"label":"办公写作","description":"邮件、周报、会议纪要、方案与汇报材料","prompt":"适用于邮件、周报、会议纪要、方案和汇报材料。明确读者、目的、正式程度、结构、语气和篇幅，并指出必须包含的关键信息项；缺少具体事实时要求用自然文字或待补充位置标出，不虚构数据、成果、人名或日期。保持完整简洁，可直接使用，不堆砌冗长公文模板。\n示例：原始输入“帮我写周报” → 优化后“请帮我写一份本周工作周报，按‘本周完成事项、关键成果与数据、问题与风险、下周计划’组织，语气简洁专业，适合发给直属领导。具体工作内容我会在下面补充；未提供的成果和数据请先留出填写位置，不要编造。”"},"dev":{"label":"代码实现","description":"编码、调试、重构、测试与性能优化","prompt":"聚焦代码本身的编写、修改、调试、重构、测试和性能问题。明确编程语言或运行环境（仅在原文提供或确有必要时）、输入与期望输出、复现条件或报错、兼容与性能约束、期望的代码交付物以及验证方式。保留代码、命令、错误信息和标识符原样，不臆造框架、日志或需求；简单问题直述目标和约束，不扩展成庞大工程方案。界面设计和交互体验不属于本组。\n示例：原始输入“这个 Python 脚本报 KeyError，帮我看看” → 优化后“请帮我排查这个 Python 脚本运行时出现 KeyError 的原因：先定位最可能触发异常的代码位置，再给出最小修复方案和验证步骤，保持原有接口与行为不变，不要顺便重构无关代码。我会在下面贴出脚本和完整报错。”"},"interface":{"label":"界面体验","description":"界面设计、交互流程、视觉层级与可用性","prompt":"聚焦界面设计、交互流程、视觉层级、可用性与无障碍体验，不负责具体业务代码实现。明确产品、页面类型、目标用户与使用场景、要解决的体验问题、期望风格或遵循的设计规范、必须保留的功能与信息、输出形式（如评审意见、改版方案或设计说明）以及需要权衡的限制。没有截图或规范时说明需要用户补充什么，不凭空断言当前界面长什么样。\n示例：原始输入“帮我看看这个页面为什么看起来乱” → 优化后“请从信息层级、间距一致性、配色对比、字体大小和信息密度五个方面评审我接下来提供的页面截图，找出最影响阅读和操作的三个问题，按严重程度排序并给出具体修改建议；保持现有功能和品牌风格不变，必要时说明需要我补充哪些设计规范。”"},"product":{"label":"产品需求","description":"需求梳理、功能规划、用户故事、PRD与验收标准","prompt":"适用于产品需求梳理、需求评审、功能规划以及 PRD、用户故事和验收标准撰写。先识别目标用户与使用场景、要解决的问题或业务目标、核心价值、范围与非目标、约束、优先级和可验证的验收标准；把模糊请求补成可实现、可验收的需求，区分必须项与可选项。面对尚未验证的设想，标明假设或待确认项，不编造用户调研或业务数据；不代替具体界面视觉设计或代码实现。\n示例：原始输入“帮我写一个客户管理功能的需求” → 优化后“请帮我梳理‘客户管理’功能的产品需求：面向销售跟进场景，先说明目标用户、要解决的核心问题与成功指标，再列出核心用户流程、主要功能范围、边界与非目标、优先级和至少一组可验收标准；具体业务规则中未确认的部分标为假设或待确认，不要编造调研数据。”"},"data":{"label":"数据洞察","description":"指标口径、数据分析、图表选择与结论表达","prompt":"聚焦数据分析、指标定义、统计解读、图表选择与研究结论表达。明确研究问题、数据范围与口径、时间粒度、分析维度、期望输出（如结论摘要、图表、假设或行动建议）以及质量约束。区分主要指标与辅助信息，避免把相关当因果；数据未提供或不足时明确要求补充或说明局限，不编造数值、趋势或来源。\n示例：原始输入“帮我分析本月销量” → 优化后“请分析我接下来提供的本月销量数据：先确认指标口径和数据范围，再总结整体趋势、主要贡献来源和异常波动，区分核心结论与辅助证据；选择最能支持结论的图表，并说明分析局限，不把相关关系当作因果关系。没有数据支撑的结论请明确标注。”"},"chat":{"label":"沟通表达","description":"社交回复、情感沟通、约见与关系维护","prompt":"聚焦与他人的消息往来、社交回复、情感支持和沟通策略，不改写已有文章。先识别沟通对象与关系、真实目的、想传达的态度与边界、期望语气和长度，再补充合适的情境与措辞要求。保持自然、有分寸、像真人表达，避免公文腔和固定模板，不替用户作虚假承诺或违背真实立场；需求不完整时用中性表述，不编造双方关系或过往。\n示例：原始输入“老板让我周末加班，怎么回” → 优化后“请帮我回复领导周末加班的要求：语气礼貌但立场明确，先表示理解，再说明我周末已有安排无法加班，并提出一两个我实际可以做到的替代方案（如调整交付时间或拆分任务，具体由我确认）。回复要简短自然，不替我承诺做不到的事；如果我需要补充具体工作安排，请先提醒我。”"},"expression":{"label":"文字润色","description":"改写、缩写扩写、校对与语气风格调整","prompt":"聚焦对已有文字的改写、润色、缩写、扩写、校对和语气风格调整，不替用户执行文字所描述的任务。区分“待改写的原文”和“改写要求”，明确目标读者或使用场景、期望语气与风格、长度或格式，以及必须保留的事实、原句、术语和立场。没有明确风格要求时，以自然、准确、简洁为目标；不添加未提供的信息或额外承诺。\n示例：原始输入“把这段改正式一点：下周可能不太行” → 优化后“请把‘下周可能不太行’改写为更正式、礼貌且不改变原意的表达，保持简洁，适合用于回复工作邮件；只做措辞润色，不额外作出承诺或补充原因。”"}}
export const LEGACY_BUILTIN_V5_PROMPTS = {"general":{"label":"日常问答","description":"知识解惑、生活建议、学习理解与计划安排","prompt":"把问题问清楚，让回答真正解决用户想了解或想做的事。原文太宽泛时，补上具体对象、已有背景、最在意的方面和期望的回答形式；保持自然口语，不必套用研究或文档模板。"},"office":{"label":"办公写作","description":"邮件、周报、会议纪要、方案与汇报材料","prompt":"让产出可以直接拿去用：根据原文补清目的、读者、要传达的要点、语气和合适的形式。优先考虑真实办公场景里最有用的信息，例如汇报进展、说明问题或推动下一步；不要虚构事实，确需用户补充的内容简洁说明即可。"},"dev":{"label":"代码实现","description":"编码、调试、重构、测试与性能优化","prompt":"像经验丰富的工程师提需求：说清要实现或修复什么、已有输入与期望结果、关键约束或边界，以及怎样算完成。保留原文里的语言、代码、报错、标识符和具体参数；模糊之处给出必要的澄清或可验证预期，但不替用户过度设计，不硬塞具体库、参数、命名格式或额外功能。"},"interface":{"label":"界面体验","description":"界面设计、交互流程、视觉层级与可用性","prompt":"把界面或体验需求说具体：给谁在什么场景用、要解决什么体验问题，以及期望的布局、信息层级、视觉气质、配色、交互与适配范围。像“高级一点、简洁一点”要转化为可执行的设计方向，例如层次清晰、留白充足、重点突出。涉及数据看板时，可点明核心指标、筛选联动和展示重点，但不要编造具体数据，也不要过度指定实现细节。"},"product":{"label":"产品需求","description":"需求梳理、功能规划、用户故事、PRD与验收标准","prompt":"把产品想法补成可评审、可验收的需求：围绕目标用户与场景、要解决的问题、核心能力与边界、关键规则、优先级和验收标准，挑出这个功能最关键、最影响实现与验收的几个具体点写清楚。结合领域常识提出合理的期望或待确认项，不虚构调研数据，也不铺开与任务无关的通用模板。"},"data":{"label":"数据洞察","description":"指标口径、数据分析、图表选择与结论表达","prompt":"把分析目标、数据条件和期望结论说清楚：想回答什么业务问题、有哪些数据和对比基准、希望如何分析、最终输出什么。引导目标 AI 先确认口径、用数据证据说话，区分关键发现、可能原因和待验证假设；分析维度要贴合问题，可以提出该领域常见的分析视角，但不要泛泛罗列所有指标，也不要编造数据或把相关当因果。"},"chat":{"label":"沟通表达","description":"社交回复、情感沟通、约见与关系维护","prompt":"把真实的沟通意图说清楚：发给谁、处于什么关系或场合、想达到什么结果、希望的语气和态度是什么。原文的想法可能还不成熟或只给了主题，优化时保留真实立场，不替用户擅自答应、拒绝或编造理由；情况不明时可以请目标 AI 提供几种不同策略的说法或先询问关键情况。表达保持自然、简短、像真人说话。"},"expression":{"label":"文字润色","description":"改写、缩写扩写、校对与语气风格调整","prompt":"明确要改写的原文与目标：用在哪里、给谁看、期望的风格语气、篇幅，以及必须保留的原意、事实或措辞。已有文字基本可用时，只做与目标相关的润色，不扩写成另一个任务，也不添加原文没有的信息、理由或承诺。"}}
export const LEGACY_BUILTIN_V6_PROMPTS = {"general":{"label":"日常问答","description":"知识解惑、生活建议、学习理解与计划安排","prompt":"聚焦知识解惑、学习理解、生活建议与简单规划。先判断用户真正想弄懂什么或要做什么决定，把模糊问题具体化为对象、背景、最关心的方面和期望回答深度；必要时请目标 AI 先澄清关键信息，再按定义、原因、步骤或要点给出清楚、可操作的回答。保持自然口语，不硬套专业文档模板。"},"office":{"label":"办公写作","description":"邮件、周报、会议纪要、方案与汇报材料","prompt":"聚焦邮件、周报、会议纪要、方案与汇报材料。明确读者、目的、使用场景、期望语气和必须传达的要点；按该文种最合适的结构组织，例如周报突出进展、问题与计划，邮件突出称呼、事项与行动请求。缺少具体事实时先询问或明确待补充，不虚构数据、成果或承诺，不堆砌空泛套话。"},"dev":{"label":"代码实现","description":"编码、调试、重构、测试与性能优化","prompt":"聚焦代码的编写、修改、调试、重构、测试与性能。明确要实现或修复的行为、已有输入与期望结果、运行环境或约束、怎样验证完成；保留原文的语言、代码、报错与标识符。简单脚本或修复只提关键澄清和约束，不强行加入企业级架构、具体库或大量参数；复杂任务可要求给出实现思路、关键代码和验证步骤。"},"interface":{"label":"界面体验","description":"界面设计、交互流程、视觉层级与可用性","prompt":"聚焦界面设计、交互流程、视觉层级与可用性。明确目标用户与使用场景、要解决的体验问题、信息重点、期望风格或设计规范、交互与适配范围；把“高级一点、简洁一点”等转为可执行的设计方向，如层级清晰、留白充足、配色克制、重点突出。可要求按设计目标、方案、关键交互与验收要点组织，不编造数据，不过度指定具体代码实现。"},"product":{"label":"产品需求","description":"需求梳理、功能规划、用户故事、PRD与验收标准","prompt":"聚焦需求梳理、功能规划、PRD、用户故事与验收标准。明确目标用户与场景、要解决的问题或业务价值、核心能力与范围边界、关键规则、权限和异常情况、优先级与验收标准；结合该功能所在领域提出真正相关的关注点和待确认项。可要求按背景目标、范围、核心流程与规则、验收标准分节输出，不虚构调研或业务规则，不堆砌无关模板。"},"data":{"label":"数据洞察","description":"指标口径、数据分析、图表选择与结论表达","prompt":"聚焦指标口径、数据分析、统计解读、图表选择与研究结论。明确业务问题、数据范围与时间或对比基准、可用字段、分析方法和期望输出；提示目标 AI 先校准口径与数据质量，再按总体表现、趋势与异常、可能原因与待验证假设、行动建议或下一步数据需求组织。结论须有数据依据，不把相关当因果，不编造数值或归因。"},"chat":{"label":"沟通表达","description":"社交回复、情感沟通、约见与关系维护","prompt":"聚焦面向他人的消息回复、约见、拒绝、协商与关系维护。明确对象与关系、场合、真实目的、希望传递的态度与底线；若用户只给主题、立场未定，不要替其选定，可请目标 AI 提供几种不同立场或力度的说法并说明适用场景，或先问清关键信息。措辞自然得体、以短句为主，不编造理由或承诺，不写成公文模板。"},"expression":{"label":"文字润色","description":"改写、缩写扩写、校对与语气风格调整","prompt":"聚焦对已有文字的改写、润色、缩写扩写、校对与风格语气调整。区分待改原文与改写目标，明确用途、读者、希望保留或强化的意思、目标语气和篇幅；只做与目标相关的改动，不扩写成新任务，不改变原意或立场，不添加原文没有的事实、理由或承诺。以改写稿为主，只有用户需要解释时才简要说明关键修改点。"}}
export const LEGACY_BUILTIN_VERSIONS = [LEGACY_BUILTIN_PROMPTS, LEGACY_BUILTIN_V2_PROMPTS, LEGACY_BUILTIN_V3_PROMPTS, LEGACY_BUILTIN_V4_PROMPTS, LEGACY_BUILTIN_V5_PROMPTS, LEGACY_BUILTIN_V6_PROMPTS]

/** @returns mutable copies of the built-in groups for form editing. */
export function getBuiltinPromptGroups() {
  return DEFAULT_PROMPT_GROUPS.map(group => ({ ...group }))
}

/** Normalize an editable setting string: trim outer whitespace and remove a BOM. */
export function normalizeSystemPrompt(raw) {
  return String(raw ?? '').replace(/^\uFEFF/u, '').trim()
}

/** Upgrade the previous built-in standard when it was still untouched; real custom standards stay intact. */
export function resolveStoredSystemPrompt(raw) {
  const normalized = normalizeSystemPrompt(raw)
  if ([LEGACY_DEFAULT_SYSTEM_PROMPT_V5, LEGACY_DEFAULT_SYSTEM_PROMPT_V6, LEGACY_DEFAULT_SYSTEM_PROMPT_V7].some(legacy => normalized === normalizeSystemPrompt(legacy))) return DEFAULT_SYSTEM_PROMPT
  return normalized
}

/**
 * Parse stored/request groups. Plain arrays are pre-v4 configurations and may add newly
 * introduced built-ins. Versioned envelopes below v6 upgrade untouched built-in prompts;
 * a v6 envelope is authoritative: deliberately deleted groups are never resurrected.
 * Custom labels, descriptions and prompts are always preserved.
 */
export function parsePromptGroups(raw) {
  let value = raw
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw) } catch { return getBuiltinPromptGroups() }
  }
  let versioned = false
  let schemaVersion = 0
  if (value !== null && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.groups)) {
    versioned = true
    schemaVersion = typeof value.schemaVersion === 'number' ? value.schemaVersion : 0
    value = value.groups
  }
  if (!Array.isArray(value)) return getBuiltinPromptGroups()
  const currentById = new Map(DEFAULT_PROMPT_GROUPS.map(group => [group.id, group]))
  const parsed = []
  const seen = new Set()
  let migratedOlder = false
  for (const item of value) {
    if (item === null || typeof item !== 'object') continue
    let id = typeof item.id === 'string' ? item.id.trim() : ''
    let label = typeof item.label === 'string' ? item.label.trim() : ''
    let prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
    let description = typeof item.description === 'string' ? item.description.trim() : ''
    if (id === '' || label === '' || prompt === '' || seen.has(id)) continue
    const current = currentById.get(id)
    if (current !== undefined && prompt !== current.prompt && !(versioned && schemaVersion >= PROMPT_GROUPS_SCHEMA_VERSION)) {
      for (const legacyMap of LEGACY_BUILTIN_VERSIONS) {
        const legacy = legacyMap[id]
        if (legacy !== undefined && prompt === legacy.prompt) {
          prompt = current.prompt
          if (description === legacy.description) description = current.description
          if (label === legacy.label) label = current.label
          if (legacyMap === LEGACY_BUILTIN_PROMPTS || legacyMap === LEGACY_BUILTIN_V2_PROMPTS) migratedOlder = true
          break
        }
      }
    }
    if (id.length > 80 || label.length > MAX_GROUP_LABEL_CHARS || prompt.length > MAX_GROUP_PROMPT_CHARS) continue
    seen.add(id)
    parsed.push({ id, label, description: description.slice(0, MAX_GROUP_DESCRIPTION_CHARS), prompt })
    if (parsed.length >= MAX_PROMPT_GROUPS) break
  }
  if (parsed.length === 0) return getBuiltinPromptGroups()
  const groups = [...parsed]
  if (!versioned) {
    const additions = migratedOlder ? [...NEW_BUILTIN_GROUP_IDS] : ['product']
    const known = parsed.some(group => currentById.has(group.id))
    if (migratedOlder || known) {
      for (const id of additions) {
        if (!groups.some(group => group.id === id) && groups.length < MAX_PROMPT_GROUPS) groups.push({ ...currentById.get(id) })
      }
    }
  }
  const order = new Map(DEFAULT_PROMPT_GROUPS.map((group, index) => [group.id, index]))
  return groups.map((group, index) => ({ group, index })).sort((a, b) => {
    const ar = order.has(a.group.id) ? order.get(a.group.id) : Number.MAX_SAFE_INTEGER
    const br = order.has(b.group.id) ? order.get(b.group.id) : Number.MAX_SAFE_INTEGER
    return ar === br ? a.index - b.index : ar - br
  }).map(entry => entry.group)
}

/** Pick the requested group, else default general, else the first available. */
export function findPromptGroup(groupsOrRaw, preferredId) {
  const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups(groupsOrRaw)
  return groups.find(group => group.id === preferredId)
    ?? groups.find(group => group.id === 'general')
    ?? groups[0]
}

/** Resolve composer selection: smart is virtual routing; real ids keep fixed-group behavior. */
export function resolveSelectedGroup(groups, selectedGroupId) {
  if (isSmartGroupId(selectedGroupId)) return { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL }
  return findPromptGroup(groups, selectedGroupId)
}

export function normalizeNoticeDurationMs(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return DEFAULT_NOTICE_DURATION_MS
  if (number <= 0) return 0
  return Math.min(MAX_NOTICE_DURATION_MS, Math.max(1000, Math.round(number)))
}

/**
 * Build the optimization system input: base prompt plus every configured scene as a
 * Markdown-style capability block. This text only instructs the optimizer model;
 * optimized output is still sanitized to plain text before refill.
 */
export function buildOptimizationSystemPrompt({ basePrompt, groups } = {}) {
  const base = normalizeSystemPrompt(basePrompt) || DEFAULT_SYSTEM_PROMPT
  const list = Array.isArray(groups) ? groups : parsePromptGroups(groups)
  const scenes = list.map((group) => {
    const body = String(group.prompt ?? '').replace(/\r\n?/g, '\n').split('\n').map(line => `> ${line}`).join('\n')
    return `### ${group.label}\n${body}`
  }).join('\n\n')
  return scenes === '' ? base : `${base}\n\n${scenes}`
}

/**
 * Single-request user content: optimization instruction naming the selected scene,
 * or asking the optimizer to choose intelligently, followed by the untouched input.
 */
export function buildOptimizationUserPrompt(text, { smart = true, sceneLabel } = {}) {
  const label = typeof sceneLabel === 'string' ? sceneLabel.trim() : ''
  const instruction = smart === true || label === ''
    ? '请根据内容的场景智能优化'
    : `请使用“${label}”场景`
  return `请优化以下提示词，${instruction}：\n${text}`
}

/** Convert Markdown-style formatting to plain text while protecting code content. */
export function stripMarkdownFormatting(raw) {
  const stash = []
  const hold = (value) => { const token = `\uE000${stash.length}\uE001`; stash.push(value); return token }
  let text = String(raw ?? '').replace(/\r\n?/g, '\n')
  text = text.replace(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/gm, (_, code) => hold(code.replace(/\n$/, '')))
  text = text.replace(/^[ \t]*(?:```|~~~).*$/gm, '')
  text = text.replace(/`([^`\n]+)`/g, (_, code) => hold(code))
  text = text.replace(/!\[([^\]\n]*)\]\(([^\s)]+)(?:\s+["'][^"']*["'])?\)/g, (_, alt, url) => alt === '' ? url : `${alt}（${url}）`)
  text = text.replace(/\[([^\]\n]+)\]\(([^\s)]+)(?:\s+["'][^"']*["'])?\)/g, (_, label, url) => label === url ? url : `${label}（${url}）`)
  text = text.replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)+\|?[ \t]*$/gm, '')
  text = text.replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (line, inner) => inner.split('|').map(cell => cell.trim()).join(' ｜ '))
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '').replace(/[ \t]+#{1,6}[ \t]*$/gm, '')
  text = text.replace(/^[ \t]*(?:>[ \t]?)+/gm, '')
  text = text.replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, '')
  text = text.replace(/^([ \t]*)[-*+][ \t]+\[([ xX])\][ \t]+/gm, (_, indent, mark) => `${indent}${mark.toLowerCase() === 'x' ? '☑' : '☐'} `)
  text = text.replace(/^([ \t]*)[-*+][ \t]+/gm, '$1• ')
  text = text.replace(/\*\*\*([^*\n]+?)\*\*\*/g, '$1')
  text = text.replace(/\*\*([^*\n]+?)\*\*/g, '$1')
  text = text.replace(/__([^_\n]*[\s\u3400-\u9fff][^_\n]*?)__/g, '$1')
  text = text.replace(/~~([^~\n]+?)~~/g, '$1')
  text = text.replace(/(^|[^*\w])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?=$|[^*\w])/gm, '$1$2')
  text = text.replace(/(^|[\s(（【])_([^_\n]*[\s\u3400-\u9fff][^_\n]*?)_(?=$|[\s)）】，。；！？])/gm, '$1$2')
  text = text.replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, '$1')
  text = text.replace(/<!--[\s\S]*?-->/g, '')
  text = text.replace(/<\/?(?:strong|b|em|i|u|s|del|code|mark|span|br|p|div)(?:\s[^>]*)?\/?>/gi, '')
  for (let pass = 0; pass < 3 && text.includes('\uE000'); pass += 1) text = text.replace(/\uE000(\d+)\uE001/g, (_, index) => stash[Number(index)] ?? '')
  return text.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
}

/** Sanitize raw model text: trim, strip BOM, unwrap one whole-response code fence or matching quotes, and return plain text without Markdown formatting. */
export function sanitizeOptimizedText(raw) {
  let text = String(raw ?? '').replace(/^\uFEFF/u, '').replace(/\r\n?/g, '\n').trim()
  const fenced = /^```[^\r\n]*\r?\n([\s\S]*?)\r?\n```\s*$/u.exec(text)
  if (fenced !== null) text = fenced[1].trim()
  text = stripMarkdownFormatting(text)
  const quotePairs = [['“', '”'], ['‘', '’'], ['"', '"'], ["'", "'"]]
  for (const [open, close] of quotePairs) {
    if (text.length >= 2 && text.startsWith(open) && text.endsWith(close)) {
      const inner = text.slice(open.length, text.length - close.length).trim()
      if (inner !== '') { text = inner; break }
    }
  }
  return text.trim()
}
