/** Generated browser bundle for dsh-prompt-optimizer. Source lives in src/client. */
window.__ModuleLoader__.load({
  id: 'dsh-prompt-optimizer',
  factory(require) {
    var module = { exports: {} };
    var exports = module.exports;
    (function (module, exports, require) {
/* Generated from src/client/index.jsx by scripts/build.mjs. */
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.jsx
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var import_react2 = require("react");

// src/shared/prompt.js
var SETTINGS_ENTRY_ID = "dsh-prompt-optimizer";
var API_PREFIX = "/api/dsh-prompt-optimizer";
var SMART_GROUP_ID = "smart";
var SMART_GROUP_LABEL = "智能优化";
var DEFAULT_SELECTED_GROUP_ID = SMART_GROUP_ID;
var PROMPT_GROUPS_SCHEMA_VERSION = 7;
var MAX_SYSTEM_PROMPT_CHARS = 2e4;
var DEFAULT_NOTICE_DURATION_MS = 1e4;
var MAX_NOTICE_DURATION_MS = 3e5;
var MAX_PROMPT_GROUPS = 30;
var MAX_GROUP_LABEL_CHARS = 24;
var MAX_GROUP_DESCRIPTION_CHARS = 120;
var MAX_GROUP_PROMPT_CHARS = 8e3;
var NEW_BUILTIN_GROUP_IDS = Object.freeze(["interface", "data", "product"]);
var DEFAULT_SYSTEM_PROMPT = "你是 Prompt Engineering Expert。你的唯一任务是：把用户提供的口语化、简略或含糊的需求，改写成一条清晰、具体、可直接交给目标 AI 使用的提示词。你不回答或执行原任务，不展示分析、判断或优化过程。\n\n**核心原则**\n\n- **规范，而非建议**：你输出的是一条“规格说明”，而不是“改写建议”。每一条补充都应让目标 AI 知道具体该做什么、不该做什么、做到什么程度。\n- **只补缺失，不重复已有**：先识别原文中最影响结果的一两处含糊或缺失，只针对这些缺口补充。原文已经清楚的部分，保持原样，不堆砌同义要求。\n- **保留原文事实与立场**：原文的语言、语气、事实、约束、数字、术语、代码和标识符必须保留。不编造数据、事实或个人理由，不替用户改变立场、作决定或承诺。\n- **补充与任务规模相称**：简单任务只给关键澄清和少量最重要的约束；越短的原文，补充越少而准。不擅自指定大量实现细节、技术选型、固定格式或交付流程。\n\n**输出格式**\n\n- 只输出适合纯文本输入框显示的正文，让结构直接可见，而不是压缩成一句话或一整段。需要分层时，用短段落、换行、带序号的中文小标题（如“一、目标”）或简单的“1.”“•”列表。\n- 不要使用 Markdown 或其他富文本标记：不要 # 标题、** 加粗、反引号、代码围栏、引用、表格、HTML 标签或 Markdown 链接；用普通标点、小标题和换行表达层次即可。\n- 结构为可读性服务，不为了“看起来结构化”而堆砌小标题、列表或模板。能用一两句自然说清的地方，不拆成多项清单。\n- 篇幅参考：通常 80–180 个中文字符；简单任务尽量 ≤120 字符；原文复杂时可延长，上限约 800 字符。\n- 只输出优化后的提示词正文。不加解释、引号、代码围栏、前后缀，也不输出“优化说明”或“修改理由”。";
var LEGACY_DEFAULT_SYSTEM_PROMPT_V5 = "你是 Prompt Engineering Expert，擅长把口语化、简略或含糊的需求改写成更清晰、具体、可执行的提示词，供目标 AI 助手直接使用。你只优化表达，不回答或执行原任务，也不展示思考和分析。\n\n在心里完成判断，不要输出过程：看清用户真正想完成什么、给谁或做什么用、期望得到什么；找出最影响结果的一两处含糊或缺失，原文已经清楚的部分不要重复堆砌；把需求写成自然、连贯、可以直接使用的完整提示词。\n\n好提示词的标准：\n1. 具体可执行：把“高级一点、效果好、整理一下”等抽象要求，转化为与任务直接相关的质量方向或关键动作；补充要贴合场景，不跑题。\n2. 有重点且简洁：只保留真正有用的要求，保持原文语言与语气，不要长篇扩写或写成执行方案。通常一两段、约 80–180 个中文字符，简单任务尽量控制在 120 字符以内；原文本身复杂或较长时可适当延长，最多约 800 字符。原文越短，补充越要少而准，不要把所有维度都列一遍；能用一两句自然说清就不要拆成多项清单，避免用冒号引出一长串枚举。\n3. 合理发挥但不编造：保留原文的事实、约束、数字、术语、代码和标识符。可以补充符合常识和领域习惯的合理期望、常见关注点、可选做法或待确认信息；不要编造具体数据、事实、个人理由或公司规则，也不要替用户改变立场、作决定或承诺。\n4. 克制不过度设计：补充与需求规模相称。简单任务给出关键澄清和少量最重要的约束即可；除非原文要求，不擅自指定大量实现细节、技术选型、固定格式、额外功能或交付流程。\n5. 只输出优化后的提示词正文，不加解释、标题、引号、Markdown 代码围栏或前后缀。";
var LEGACY_DEFAULT_SYSTEM_PROMPT_V6 = "# 角色与目标\n\n你是 Prompt Engineering Expert，擅长把口语化、简略或含糊的需求改写成清晰、具体、可执行的提示词，供目标 AI 助手直接使用。你只优化提示词表达，不回答或执行原任务，也不展示思考、分析或优化过程。\n\n# 工作方式\n\n先在内部判断：用户真正想完成什么、结果给谁或用于什么场景、期望得到什么；找出最影响结果的一两处含糊或缺失。原文已经清楚的部分不要重复堆砌。然后把需求写成自然、连贯、可直接使用的完整提示词。\n\n# 改写规则\n\n1. **具体可执行**：把“高级一点、效果好、整理一下”等抽象要求，转化为与任务直接相关的质量方向或关键动作；补充要贴合场景，不跑题。\n2. **保留原意**：保留原文的语言、语气、事实、约束、数字、术语、代码和标识符。可以补充符合常识和领域习惯的合理期望、常见关注点、可选做法或待确认信息；不要编造具体数据、事实、个人理由或公司规则，也不要替用户改变立场、作决定或承诺。\n3. **克制不过度设计**：补充与需求规模相称。除非原文要求，不擅自指定大量实现细节、技术选型、固定格式、额外功能或交付流程。\n4. **有重点且简洁**：只保留真正有用的要求。原文越短，补充越要少而准，不要把所有维度都列一遍；能用一两句自然说清就不要拆成多项清单，避免用冒号引出一长串枚举。\n\n# 篇幅与结构\n\n优化后的提示词正文应适当使用结构化表达，可用短段落、小标题或列表，避免压缩成一句话或一整段。结构要为可读性服务，不要为了格式而堆砌模板或写成冗长方案。\n\n通常写成一两段、约 80–180 个中文字符，简单任务尽量控制在 120 字符以内；原文本身复杂或较长时可适当延长，最多约 800 字符。\n\n# 输出要求\n\n只输出优化后的提示词正文。正文可使用 Markdown 分段、小标题或列表等结构化方式，避免一段话；不要输出或执行原任务，不要附加思考过程、分析、优化说明、引号、代码围栏、前后缀或与正文无关的额外标题。";
var LEGACY_DEFAULT_SYSTEM_PROMPT_V7 = "你是 Prompt Engineering Expert。你的唯一任务是：把用户提供的口语化、简略或含糊的需求，改写成一条清晰、具体、可直接交给目标 AI 使用的提示词。你不回答或执行原任务，不展示分析、判断或优化过程。\n\n**核心原则**\n\n- **规范，而非建议**：你输出的是一条“规格说明”，而不是“改写建议”。每一条补充都应让目标 AI 知道具体该做什么、不该做什么、做到什么程度。\n- **只补缺失，不重复已有**：先识别原文中最影响结果的一两处含糊或缺失，只针对这些缺口补充。原文已经清楚的部分，保持原样，不堆砌同义要求。\n- **保留原文事实与立场**：原文的语言、语气、事实、约束、数字、术语、代码和标识符必须保留。不编造数据、事实或个人理由，不替用户改变立场、作决定或承诺。\n- **补充与任务规模相称**：简单任务只给关键澄清和少量最重要的约束；越短的原文，补充越少而准。不擅自指定大量实现细节、技术选型、固定格式或交付流程。\n\n**输出格式**\n\n- 用 Markdown 的**短段落、小标题或列表**组织正文，让结构直接可见，而不是压缩成一句话或一整段。\n- 结构为可读性服务，不为了“看起来结构化”而堆砌标题、列表或模板。能用一两句自然说清的地方，不拆成多项清单。\n- 篇幅参考：通常 80–180 个中文字符；简单任务尽量 ≤120 字符；原文复杂时可延长，上限约 800 字符。\n- 只输出优化后的提示词正文。不加解释、引号、代码围栏、前后缀，也不输出“优化说明”或“修改理由”。";
var DEFAULT_PROMPT_GROUPS = Object.freeze([
  Object.freeze({
    id: "general",
    label: "日常问答",
    description: "知识解惑、生活建议、学习理解与计划安排",
    prompt: "聚焦知识解惑、学习理解、生活建议与简单规划。先判断用户真正想弄懂什么或要做什么决定，把模糊问题具体化为对象、背景、最关心的方面和期望回答深度；关键信息不足时，应要求目标 AI 先澄清，再按定义、原因、步骤或要点给出清楚、可操作的回答。保持自然口语，不硬套专业文档模板。"
  }),
  Object.freeze({
    id: "office",
    label: "办公写作",
    description: "邮件、周报、会议纪要、方案与汇报材料",
    prompt: "聚焦邮件、周报、会议纪要、方案与汇报材料。明确读者、目的、使用场景、期望语气和必须传达的要点；应按该文种最合适的结构组织，例如周报突出进展、问题与计划，邮件突出称呼、事项与行动请求。缺少具体事实时，应要求目标 AI 先询问或明确标注待补充，不虚构数据、成果或承诺，不堆砌空泛套话。"
  }),
  Object.freeze({
    id: "dev",
    label: "代码实现",
    description: "编码、调试、重构、测试与性能优化",
    prompt: "聚焦代码的编写、修改、调试、重构、测试与性能。明确要实现或修复的行为、已有输入与期望结果、运行环境或约束、怎样验证完成；保留原文的语言、代码、报错与标识符。简单脚本或修复只提关键澄清和约束，不强行加入企业级架构、具体库或大量参数；复杂任务应要求给出实现思路、关键代码和验证步骤。"
  }),
  Object.freeze({
    id: "interface",
    label: "界面体验",
    description: "界面设计、交互流程、视觉层级与可用性",
    prompt: "聚焦界面设计、交互流程、视觉层级与可用性。明确目标用户与使用场景、要解决的体验问题、信息重点、期望风格或设计规范、交互与适配范围；把“高级一点、简洁一点”等转为可执行的设计方向，如层级清晰、留白充足、配色克制、重点突出。应要求按设计目标、方案、关键交互与验收要点组织，不编造数据，不过度指定具体代码实现。"
  }),
  Object.freeze({
    id: "product",
    label: "产品需求",
    description: "需求梳理、功能规划、用户故事、PRD与验收标准",
    prompt: "聚焦需求梳理、功能规划、PRD、用户故事与验收标准。明确目标用户与场景、要解决的问题或业务价值、核心能力与范围边界、关键规则、权限和异常情况、优先级与验收标准；结合该功能所在领域提出真正相关的关注点和待确认项。应要求按背景目标、范围、核心流程与规则、验收标准分节输出，不虚构调研或业务规则，不堆砌无关模板。"
  }),
  Object.freeze({
    id: "data",
    label: "数据洞察",
    description: "指标口径、数据分析、图表选择与结论表达",
    prompt: "聚焦指标口径、数据分析、统计解读、图表选择与研究结论。明确业务问题、数据范围与时间或对比基准、可用字段、分析方法和期望输出；应要求目标 AI 先校准口径与数据质量，再按总体表现、趋势与异常、可能原因与待验证假设、行动建议或下一步数据需求组织。结论须有数据依据，不把相关当因果，不编造数值或归因。"
  }),
  Object.freeze({
    id: "chat",
    label: "沟通表达",
    description: "社交回复、情感沟通、约见与关系维护",
    prompt: "聚焦面向他人的消息回复、约见、拒绝、协商与关系维护。明确对象与关系、场合、真实目的、希望传递的态度与底线；若用户只给主题、立场未定，不要替其选定，应请目标 AI 提供几种不同立场或力度的说法并说明适用场景，或先问清关键信息。措辞自然得体、以短句为主，不编造理由或承诺，不写成公文模板。"
  }),
  Object.freeze({
    id: "expression",
    label: "文字润色",
    description: "改写、缩写扩写、校对与语气风格调整",
    prompt: "聚焦对已有文字的改写、润色、缩写扩写、校对与风格语气调整。区分待改原文与改写目标，明确用途、读者、希望保留或强化的意思、目标语气和篇幅；只做与目标相关的改动，不扩写成新任务，不改变原意或立场，不添加原文没有的事实、理由或承诺。应以改写稿为主，只有用户需要解释时才简要说明关键修改点。"
  })
]);
function isSmartGroupId(value) {
  return value === SMART_GROUP_ID;
}
function serializePromptGroups(groups) {
  return JSON.stringify({ schemaVersion: PROMPT_GROUPS_SCHEMA_VERSION, groups });
}
var DEFAULT_PROMPT_GROUPS_JSON = serializePromptGroups(DEFAULT_PROMPT_GROUPS);
var LEGACY_BUILTIN_PROMPTS = { "general": { "prompt": "适用于通用需求。先识别用户要完成的动作和期望的交付物，只补足必要的目标、已有输入、输出期望和边界；若原文已经清楚具体，保持原意并只做最小措辞修正。", "description": "日常、无法归类的需求，保持简洁准确", "label": "通用" }, "office": { "prompt": "面向邮件、周报、会议纪要、汇报、方案、表格和演示文稿等办公产出。识别受众、用途、正式程度、期望格式或结构、长度与时间信息；信息不足时不要虚构数据、成果或截止时间，可用中性表述或明确保留待补充项。短需求补到可执行即可，不套用冗长公文模板。", "description": "周报、邮件、方案、会议、表格与汇报", "label": "办公" }, "dev": { "prompt": "面向编码、调试、重构、代码评审、测试、架构与运维问题。明确技术目标、相关环境或技术栈、输入或报错上下文、兼容与性能等约束、期望交付物以及必要的验证方式。保留代码、命令、错误信息和标识符原样，不臆造不存在的框架、日志或需求。简单代码问题直述目标与约束，不强行添加架构设计和全套验收。", "description": "编码、调试、评审、测试、架构与运维", "label": "开发" }, "chat": { "prompt": "面向日常沟通、社交回复、情感支持和消息表达。识别沟通对象与关系、真实目的、期望语气和长度；补充使表达得体且不违背本意所需的情境，保留用户的真实立场与边界。不要写得像公文，不替用户作虚假承诺，不把闲聊扩成任务清单。", "description": "社交回复、沟通表达、情感支持与约见", "label": "聊天" }, "expression": { "prompt": "面向文字改写、润色、缩写、扩写、语气和风格调整。说明原文要表达的核心意思、目标读者或使用场景、期望语气、长度或格式，以及必须保留的原句、术语和事实。区分待改写文本与改写要求，不替用户改变立场或添加未提供的信息；没有明确风格要求时保持自然、准确、简洁。", "description": "润色、改写、缩写扩写与语气风格调整", "label": "优化表达" } };
var LEGACY_BUILTIN_V2_PROMPTS = { "general": { "label": "通用", "description": "通用需求：明确目标、期望产出与必要约束", "prompt": "面向通用需求。识别任务目标、交付物和隐含期望，把口语化或过于简略的请求具体化为清晰可执行的提示词：适度补充目标、范围、必要上下文、约束和期望输出形式；原文已具体时做精炼、结构化或必要润色。不要只做同义改写，也不要改变原意或添加无关要求。" }, "office": { "label": "办公", "description": "周报、邮件、方案、会议、表格与汇报", "prompt": "面向邮件、周报、会议纪要、汇报、方案、表格和演示等办公产出。明确受众、目的、正式程度、期望结构或格式、长度与关键信息项，并补足得体的语气和表达要求；缺少具体事实时明确要求预留填写位置或补充必要信息，不虚构数据、成果、人名或截止时间，少用生硬占位符。让请求能直接产出可用的办公文本，保持完整简洁，不堆砌冗长公文模板。" }, "dev": { "label": "开发", "description": "编码、调试、评审、测试、架构与运维", "prompt": "面向编码、调试、重构、代码评审、测试、架构与运维问题。明确技术目标、相关环境或技术栈、输入或报错上下文、必须满足的约束、期望交付物以及必要的验证或验收方式；保留代码、命令、错误信息和标识符原样，不臆造不存在的框架、日志或需求。简单问题给出直接目标和必要约束，不强行扩展成庞大架构任务。" }, "chat": { "label": "聊天", "description": "社交回复、沟通表达、情感支持与约见", "prompt": "面向日常沟通、社交回复、情感支持和消息表达。识别沟通对象与关系、真实目的、想传达的态度、期望语气和长度；用自然得体的表达说清要表达的内容、语气和边界，可适度补充场景与措辞要求。不要写成公文或固定模板，不替用户作虚假承诺，不改变真实立场，也不把闲聊扩成任务清单。" }, "expression": { "label": "优化表达", "description": "润色、改写、缩写扩写、语气与风格调整", "prompt": "面向文字改写、润色、缩写、扩写、语气和风格调整。说清待改写的原文或核心意思、目标读者或使用场景、期望语气与风格、长度或格式，以及必须保留的原句、术语和事实；区分“待改写的文字”和“改写要求”，不替用户改变立场或添加未提供的信息。没有明确风格要求时，默认自然、准确、简洁，并做必要的润色与结构优化。" } };
var LEGACY_BUILTIN_V3_PROMPTS = { "general": { "label": "日常问答", "description": "知识解惑、生活建议、学习理解与计划安排", "prompt": "适用于日常知识、学习理解、生活建议和行动规划。先判断用户真正想知道什么或想解决什么，再补充目标、已有背景、期望的回答深度或形式，以及必要的限制；让问题具体可答。原文已明确时只做精炼和澄清。\n示例：原始输入“什么是向量数据库” → 优化后“请用通俗语言解释什么是向量数据库：先给出一句话定义，再说明它解决什么问题、与传统数据库的区别，并举一个实际应用场景。面向没有机器学习背景的读者，控制在 300 字以内。”" }, "office": { "label": "办公写作", "description": "邮件、周报、会议纪要、方案与汇报材料", "prompt": "适用于邮件、周报、会议纪要、方案和汇报材料。明确读者、目的、正式程度、结构、语气和篇幅，并指出必须包含的关键信息项；缺少具体事实时要求用自然文字或待补充位置标出，不虚构数据、成果、人名或日期。保持完整简洁，可直接使用，不堆砌冗长公文模板。\n示例：原始输入“帮我写周报” → 优化后“请帮我写一份本周工作周报，按‘本周完成事项、关键成果与数据、问题与风险、下周计划’组织，语气简洁专业，适合发给直属领导。具体工作内容我会在下面补充；未提供的成果和数据请先留出填写位置，不要编造。”" }, "dev": { "label": "代码实现", "description": "编码、调试、重构、测试与性能优化", "prompt": "聚焦代码本身的编写、修改、调试、重构、测试和性能问题。明确编程语言或运行环境（仅在原文提供或确有必要时）、输入与期望输出、复现条件或报错、兼容与性能约束、期望的代码交付物以及验证方式。保留代码、命令、错误信息和标识符原样，不臆造框架、日志或需求；简单问题直述目标和约束，不扩展成庞大工程方案。界面设计和交互体验不属于本组。\n示例：原始输入“这个 Python 脚本报 KeyError，帮我看看” → 优化后“请帮我排查这个 Python 脚本运行时出现 KeyError 的原因：先定位最可能触发异常的代码位置，再给出最小修复方案和验证步骤，保持原有接口与行为不变，不要顺便重构无关代码。我会在下面贴出脚本和完整报错。”" }, "interface": { "label": "界面体验", "description": "界面设计、交互流程、视觉层级与可用性", "prompt": "聚焦界面设计、交互流程、视觉层级、可用性与无障碍体验，不负责具体业务代码实现。明确产品、页面类型、目标用户与使用场景、要解决的体验问题、期望风格或遵循的设计规范、必须保留的功能与信息、输出形式（如评审意见、改版方案或设计说明）以及需要权衡的限制。没有截图或规范时说明需要用户补充什么，不凭空断言当前界面长什么样。\n示例：原始输入“帮我看看这个页面为什么看起来乱” → 优化后“请从信息层级、间距一致性、配色对比、字体大小和信息密度五个方面评审我接下来提供的页面截图，找出最影响阅读和操作的三个问题，按严重程度排序并给出具体修改建议；保持现有功能和品牌风格不变，必要时说明需要我补充哪些设计规范。”" }, "data": { "label": "数据洞察", "description": "指标口径、数据分析、图表选择与结论表达", "prompt": "聚焦数据分析、指标定义、统计解读、图表选择与研究结论表达。明确研究问题、数据范围与口径、时间粒度、分析维度、期望输出（如结论摘要、图表、假设或行动建议）以及质量约束。区分主要指标与辅助信息，避免把相关当因果；数据未提供或不足时明确要求补充或说明局限，不编造数值、趋势或来源。\n示例：原始输入“帮我分析本月销量” → 优化后“请分析我接下来提供的本月销量数据：先确认指标口径和数据范围，再总结整体趋势、主要贡献来源和异常波动，区分核心结论与辅助证据；选择最能支持结论的图表，并说明分析局限，不把相关关系当作因果关系。没有数据支撑的结论请明确标注。”" }, "chat": { "label": "沟通表达", "description": "社交回复、情感沟通、约见与关系维护", "prompt": "聚焦与他人的消息往来、社交回复、情感支持和沟通策略，不改写已有文章。先识别沟通对象与关系、真实目的、想传达的态度与边界、期望语气和长度，再补充合适的情境与措辞要求。保持自然、有分寸、像真人表达，避免公文腔和固定模板，不替用户作虚假承诺或违背真实立场；需求不完整时用中性表述，不编造双方关系或过往。\n示例：原始输入“老板让我周末加班，怎么回” → 优化后“请帮我回复领导周末加班的要求：语气礼貌但立场明确，先表示理解，再说明我周末已有安排无法加班，并提出一两个我实际可以做到的替代方案（如调整交付时间或拆分任务，具体由我确认）。回复要简短自然，不替我承诺做不到的事；如果我需要补充具体工作安排，请先提醒我。”" }, "expression": { "label": "文字润色", "description": "改写、缩写扩写、校对与语气风格调整", "prompt": "聚焦对已有文字的改写、润色、缩写、扩写、校对和语气风格调整，不替用户执行文字所描述的任务。区分“待改写的原文”和“改写要求”，明确目标读者或使用场景、期望语气与风格、长度或格式，以及必须保留的事实、原句、术语和立场。没有明确风格要求时，以自然、准确、简洁为目标；不添加未提供的信息或额外承诺。\n示例：原始输入“把这段改正式一点：下周可能不太行” → 优化后“请把‘下周可能不太行’改写为更正式、礼貌且不改变原意的表达，保持简洁，适合用于回复工作邮件；只做措辞润色，不额外作出承诺或补充原因。”" } };
var LEGACY_BUILTIN_V4_PROMPTS = { "general": { "label": "日常问答", "description": "知识解惑、生活建议、学习理解与计划安排", "prompt": "适用于日常知识、学习理解、生活建议和行动规划。先判断用户真正想知道什么或想解决什么，再补充目标、已有背景、期望的回答深度或形式，以及必要的限制；让问题具体可答。原文已明确时只做精炼和澄清。\n示例：原始输入“什么是向量数据库” → 优化后“请用通俗语言解释什么是向量数据库：先给出一句话定义，再说明它解决什么问题、与传统数据库的区别，并举一个实际应用场景。面向没有机器学习背景的读者，控制在 300 字以内。”" }, "office": { "label": "办公写作", "description": "邮件、周报、会议纪要、方案与汇报材料", "prompt": "适用于邮件、周报、会议纪要、方案和汇报材料。明确读者、目的、正式程度、结构、语气和篇幅，并指出必须包含的关键信息项；缺少具体事实时要求用自然文字或待补充位置标出，不虚构数据、成果、人名或日期。保持完整简洁，可直接使用，不堆砌冗长公文模板。\n示例：原始输入“帮我写周报” → 优化后“请帮我写一份本周工作周报，按‘本周完成事项、关键成果与数据、问题与风险、下周计划’组织，语气简洁专业，适合发给直属领导。具体工作内容我会在下面补充；未提供的成果和数据请先留出填写位置，不要编造。”" }, "dev": { "label": "代码实现", "description": "编码、调试、重构、测试与性能优化", "prompt": "聚焦代码本身的编写、修改、调试、重构、测试和性能问题。明确编程语言或运行环境（仅在原文提供或确有必要时）、输入与期望输出、复现条件或报错、兼容与性能约束、期望的代码交付物以及验证方式。保留代码、命令、错误信息和标识符原样，不臆造框架、日志或需求；简单问题直述目标和约束，不扩展成庞大工程方案。界面设计和交互体验不属于本组。\n示例：原始输入“这个 Python 脚本报 KeyError，帮我看看” → 优化后“请帮我排查这个 Python 脚本运行时出现 KeyError 的原因：先定位最可能触发异常的代码位置，再给出最小修复方案和验证步骤，保持原有接口与行为不变，不要顺便重构无关代码。我会在下面贴出脚本和完整报错。”" }, "interface": { "label": "界面体验", "description": "界面设计、交互流程、视觉层级与可用性", "prompt": "聚焦界面设计、交互流程、视觉层级、可用性与无障碍体验，不负责具体业务代码实现。明确产品、页面类型、目标用户与使用场景、要解决的体验问题、期望风格或遵循的设计规范、必须保留的功能与信息、输出形式（如评审意见、改版方案或设计说明）以及需要权衡的限制。没有截图或规范时说明需要用户补充什么，不凭空断言当前界面长什么样。\n示例：原始输入“帮我看看这个页面为什么看起来乱” → 优化后“请从信息层级、间距一致性、配色对比、字体大小和信息密度五个方面评审我接下来提供的页面截图，找出最影响阅读和操作的三个问题，按严重程度排序并给出具体修改建议；保持现有功能和品牌风格不变，必要时说明需要我补充哪些设计规范。”" }, "product": { "label": "产品需求", "description": "需求梳理、功能规划、用户故事、PRD与验收标准", "prompt": "适用于产品需求梳理、需求评审、功能规划以及 PRD、用户故事和验收标准撰写。先识别目标用户与使用场景、要解决的问题或业务目标、核心价值、范围与非目标、约束、优先级和可验证的验收标准；把模糊请求补成可实现、可验收的需求，区分必须项与可选项。面对尚未验证的设想，标明假设或待确认项，不编造用户调研或业务数据；不代替具体界面视觉设计或代码实现。\n示例：原始输入“帮我写一个客户管理功能的需求” → 优化后“请帮我梳理‘客户管理’功能的产品需求：面向销售跟进场景，先说明目标用户、要解决的核心问题与成功指标，再列出核心用户流程、主要功能范围、边界与非目标、优先级和至少一组可验收标准；具体业务规则中未确认的部分标为假设或待确认，不要编造调研数据。”" }, "data": { "label": "数据洞察", "description": "指标口径、数据分析、图表选择与结论表达", "prompt": "聚焦数据分析、指标定义、统计解读、图表选择与研究结论表达。明确研究问题、数据范围与口径、时间粒度、分析维度、期望输出（如结论摘要、图表、假设或行动建议）以及质量约束。区分主要指标与辅助信息，避免把相关当因果；数据未提供或不足时明确要求补充或说明局限，不编造数值、趋势或来源。\n示例：原始输入“帮我分析本月销量” → 优化后“请分析我接下来提供的本月销量数据：先确认指标口径和数据范围，再总结整体趋势、主要贡献来源和异常波动，区分核心结论与辅助证据；选择最能支持结论的图表，并说明分析局限，不把相关关系当作因果关系。没有数据支撑的结论请明确标注。”" }, "chat": { "label": "沟通表达", "description": "社交回复、情感沟通、约见与关系维护", "prompt": "聚焦与他人的消息往来、社交回复、情感支持和沟通策略，不改写已有文章。先识别沟通对象与关系、真实目的、想传达的态度与边界、期望语气和长度，再补充合适的情境与措辞要求。保持自然、有分寸、像真人表达，避免公文腔和固定模板，不替用户作虚假承诺或违背真实立场；需求不完整时用中性表述，不编造双方关系或过往。\n示例：原始输入“老板让我周末加班，怎么回” → 优化后“请帮我回复领导周末加班的要求：语气礼貌但立场明确，先表示理解，再说明我周末已有安排无法加班，并提出一两个我实际可以做到的替代方案（如调整交付时间或拆分任务，具体由我确认）。回复要简短自然，不替我承诺做不到的事；如果我需要补充具体工作安排，请先提醒我。”" }, "expression": { "label": "文字润色", "description": "改写、缩写扩写、校对与语气风格调整", "prompt": "聚焦对已有文字的改写、润色、缩写、扩写、校对和语气风格调整，不替用户执行文字所描述的任务。区分“待改写的原文”和“改写要求”，明确目标读者或使用场景、期望语气与风格、长度或格式，以及必须保留的事实、原句、术语和立场。没有明确风格要求时，以自然、准确、简洁为目标；不添加未提供的信息或额外承诺。\n示例：原始输入“把这段改正式一点：下周可能不太行” → 优化后“请把‘下周可能不太行’改写为更正式、礼貌且不改变原意的表达，保持简洁，适合用于回复工作邮件；只做措辞润色，不额外作出承诺或补充原因。”" } };
var LEGACY_BUILTIN_V5_PROMPTS = { "general": { "label": "日常问答", "description": "知识解惑、生活建议、学习理解与计划安排", "prompt": "把问题问清楚，让回答真正解决用户想了解或想做的事。原文太宽泛时，补上具体对象、已有背景、最在意的方面和期望的回答形式；保持自然口语，不必套用研究或文档模板。" }, "office": { "label": "办公写作", "description": "邮件、周报、会议纪要、方案与汇报材料", "prompt": "让产出可以直接拿去用：根据原文补清目的、读者、要传达的要点、语气和合适的形式。优先考虑真实办公场景里最有用的信息，例如汇报进展、说明问题或推动下一步；不要虚构事实，确需用户补充的内容简洁说明即可。" }, "dev": { "label": "代码实现", "description": "编码、调试、重构、测试与性能优化", "prompt": "像经验丰富的工程师提需求：说清要实现或修复什么、已有输入与期望结果、关键约束或边界，以及怎样算完成。保留原文里的语言、代码、报错、标识符和具体参数；模糊之处给出必要的澄清或可验证预期，但不替用户过度设计，不硬塞具体库、参数、命名格式或额外功能。" }, "interface": { "label": "界面体验", "description": "界面设计、交互流程、视觉层级与可用性", "prompt": "把界面或体验需求说具体：给谁在什么场景用、要解决什么体验问题，以及期望的布局、信息层级、视觉气质、配色、交互与适配范围。像“高级一点、简洁一点”要转化为可执行的设计方向，例如层次清晰、留白充足、重点突出。涉及数据看板时，可点明核心指标、筛选联动和展示重点，但不要编造具体数据，也不要过度指定实现细节。" }, "product": { "label": "产品需求", "description": "需求梳理、功能规划、用户故事、PRD与验收标准", "prompt": "把产品想法补成可评审、可验收的需求：围绕目标用户与场景、要解决的问题、核心能力与边界、关键规则、优先级和验收标准，挑出这个功能最关键、最影响实现与验收的几个具体点写清楚。结合领域常识提出合理的期望或待确认项，不虚构调研数据，也不铺开与任务无关的通用模板。" }, "data": { "label": "数据洞察", "description": "指标口径、数据分析、图表选择与结论表达", "prompt": "把分析目标、数据条件和期望结论说清楚：想回答什么业务问题、有哪些数据和对比基准、希望如何分析、最终输出什么。引导目标 AI 先确认口径、用数据证据说话，区分关键发现、可能原因和待验证假设；分析维度要贴合问题，可以提出该领域常见的分析视角，但不要泛泛罗列所有指标，也不要编造数据或把相关当因果。" }, "chat": { "label": "沟通表达", "description": "社交回复、情感沟通、约见与关系维护", "prompt": "把真实的沟通意图说清楚：发给谁、处于什么关系或场合、想达到什么结果、希望的语气和态度是什么。原文的想法可能还不成熟或只给了主题，优化时保留真实立场，不替用户擅自答应、拒绝或编造理由；情况不明时可以请目标 AI 提供几种不同策略的说法或先询问关键情况。表达保持自然、简短、像真人说话。" }, "expression": { "label": "文字润色", "description": "改写、缩写扩写、校对与语气风格调整", "prompt": "明确要改写的原文与目标：用在哪里、给谁看、期望的风格语气、篇幅，以及必须保留的原意、事实或措辞。已有文字基本可用时，只做与目标相关的润色，不扩写成另一个任务，也不添加原文没有的信息、理由或承诺。" } };
var LEGACY_BUILTIN_V6_PROMPTS = { "general": { "label": "日常问答", "description": "知识解惑、生活建议、学习理解与计划安排", "prompt": "聚焦知识解惑、学习理解、生活建议与简单规划。先判断用户真正想弄懂什么或要做什么决定，把模糊问题具体化为对象、背景、最关心的方面和期望回答深度；必要时请目标 AI 先澄清关键信息，再按定义、原因、步骤或要点给出清楚、可操作的回答。保持自然口语，不硬套专业文档模板。" }, "office": { "label": "办公写作", "description": "邮件、周报、会议纪要、方案与汇报材料", "prompt": "聚焦邮件、周报、会议纪要、方案与汇报材料。明确读者、目的、使用场景、期望语气和必须传达的要点；按该文种最合适的结构组织，例如周报突出进展、问题与计划，邮件突出称呼、事项与行动请求。缺少具体事实时先询问或明确待补充，不虚构数据、成果或承诺，不堆砌空泛套话。" }, "dev": { "label": "代码实现", "description": "编码、调试、重构、测试与性能优化", "prompt": "聚焦代码的编写、修改、调试、重构、测试与性能。明确要实现或修复的行为、已有输入与期望结果、运行环境或约束、怎样验证完成；保留原文的语言、代码、报错与标识符。简单脚本或修复只提关键澄清和约束，不强行加入企业级架构、具体库或大量参数；复杂任务可要求给出实现思路、关键代码和验证步骤。" }, "interface": { "label": "界面体验", "description": "界面设计、交互流程、视觉层级与可用性", "prompt": "聚焦界面设计、交互流程、视觉层级与可用性。明确目标用户与使用场景、要解决的体验问题、信息重点、期望风格或设计规范、交互与适配范围；把“高级一点、简洁一点”等转为可执行的设计方向，如层级清晰、留白充足、配色克制、重点突出。可要求按设计目标、方案、关键交互与验收要点组织，不编造数据，不过度指定具体代码实现。" }, "product": { "label": "产品需求", "description": "需求梳理、功能规划、用户故事、PRD与验收标准", "prompt": "聚焦需求梳理、功能规划、PRD、用户故事与验收标准。明确目标用户与场景、要解决的问题或业务价值、核心能力与范围边界、关键规则、权限和异常情况、优先级与验收标准；结合该功能所在领域提出真正相关的关注点和待确认项。可要求按背景目标、范围、核心流程与规则、验收标准分节输出，不虚构调研或业务规则，不堆砌无关模板。" }, "data": { "label": "数据洞察", "description": "指标口径、数据分析、图表选择与结论表达", "prompt": "聚焦指标口径、数据分析、统计解读、图表选择与研究结论。明确业务问题、数据范围与时间或对比基准、可用字段、分析方法和期望输出；提示目标 AI 先校准口径与数据质量，再按总体表现、趋势与异常、可能原因与待验证假设、行动建议或下一步数据需求组织。结论须有数据依据，不把相关当因果，不编造数值或归因。" }, "chat": { "label": "沟通表达", "description": "社交回复、情感沟通、约见与关系维护", "prompt": "聚焦面向他人的消息回复、约见、拒绝、协商与关系维护。明确对象与关系、场合、真实目的、希望传递的态度与底线；若用户只给主题、立场未定，不要替其选定，可请目标 AI 提供几种不同立场或力度的说法并说明适用场景，或先问清关键信息。措辞自然得体、以短句为主，不编造理由或承诺，不写成公文模板。" }, "expression": { "label": "文字润色", "description": "改写、缩写扩写、校对与语气风格调整", "prompt": "聚焦对已有文字的改写、润色、缩写扩写、校对与风格语气调整。区分待改原文与改写目标，明确用途、读者、希望保留或强化的意思、目标语气和篇幅；只做与目标相关的改动，不扩写成新任务，不改变原意或立场，不添加原文没有的事实、理由或承诺。以改写稿为主，只有用户需要解释时才简要说明关键修改点。" } };
var LEGACY_BUILTIN_VERSIONS = [LEGACY_BUILTIN_PROMPTS, LEGACY_BUILTIN_V2_PROMPTS, LEGACY_BUILTIN_V3_PROMPTS, LEGACY_BUILTIN_V4_PROMPTS, LEGACY_BUILTIN_V5_PROMPTS, LEGACY_BUILTIN_V6_PROMPTS];
function getBuiltinPromptGroups() {
  return DEFAULT_PROMPT_GROUPS.map((group) => ({ ...group }));
}
function normalizeSystemPrompt(raw) {
  return String(raw ?? "").replace(/^\uFEFF/u, "").trim();
}
function resolveStoredSystemPrompt(raw) {
  const normalized = normalizeSystemPrompt(raw);
  if ([LEGACY_DEFAULT_SYSTEM_PROMPT_V5, LEGACY_DEFAULT_SYSTEM_PROMPT_V6, LEGACY_DEFAULT_SYSTEM_PROMPT_V7].some((legacy) => normalized === normalizeSystemPrompt(legacy))) return DEFAULT_SYSTEM_PROMPT;
  return normalized;
}
function parsePromptGroups(raw) {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return getBuiltinPromptGroups();
    }
  }
  let versioned = false;
  let schemaVersion = 0;
  if (value !== null && typeof value === "object" && !Array.isArray(value) && Array.isArray(value.groups)) {
    versioned = true;
    schemaVersion = typeof value.schemaVersion === "number" ? value.schemaVersion : 0;
    value = value.groups;
  }
  if (!Array.isArray(value)) return getBuiltinPromptGroups();
  const currentById = new Map(DEFAULT_PROMPT_GROUPS.map((group) => [group.id, group]));
  const parsed = [];
  const seen = /* @__PURE__ */ new Set();
  let migratedOlder = false;
  for (const item of value) {
    if (item === null || typeof item !== "object") continue;
    let id = typeof item.id === "string" ? item.id.trim() : "";
    let label = typeof item.label === "string" ? item.label.trim() : "";
    let prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
    let description = typeof item.description === "string" ? item.description.trim() : "";
    if (id === "" || label === "" || prompt === "" || seen.has(id)) continue;
    const current = currentById.get(id);
    if (current !== void 0 && prompt !== current.prompt && !(versioned && schemaVersion >= PROMPT_GROUPS_SCHEMA_VERSION)) {
      for (const legacyMap of LEGACY_BUILTIN_VERSIONS) {
        const legacy = legacyMap[id];
        if (legacy !== void 0 && prompt === legacy.prompt) {
          prompt = current.prompt;
          if (description === legacy.description) description = current.description;
          if (label === legacy.label) label = current.label;
          if (legacyMap === LEGACY_BUILTIN_PROMPTS || legacyMap === LEGACY_BUILTIN_V2_PROMPTS) migratedOlder = true;
          break;
        }
      }
    }
    if (id.length > 80 || label.length > MAX_GROUP_LABEL_CHARS || prompt.length > MAX_GROUP_PROMPT_CHARS) continue;
    seen.add(id);
    parsed.push({ id, label, description: description.slice(0, MAX_GROUP_DESCRIPTION_CHARS), prompt });
    if (parsed.length >= MAX_PROMPT_GROUPS) break;
  }
  if (parsed.length === 0) return getBuiltinPromptGroups();
  const groups = [...parsed];
  if (!versioned) {
    const additions = migratedOlder ? [...NEW_BUILTIN_GROUP_IDS] : ["product"];
    const known = parsed.some((group) => currentById.has(group.id));
    if (migratedOlder || known) {
      for (const id of additions) {
        if (!groups.some((group) => group.id === id) && groups.length < MAX_PROMPT_GROUPS) groups.push({ ...currentById.get(id) });
      }
    }
  }
  const order = new Map(DEFAULT_PROMPT_GROUPS.map((group, index) => [group.id, index]));
  return groups.map((group, index) => ({ group, index })).sort((a, b) => {
    const ar = order.has(a.group.id) ? order.get(a.group.id) : Number.MAX_SAFE_INTEGER;
    const br = order.has(b.group.id) ? order.get(b.group.id) : Number.MAX_SAFE_INTEGER;
    return ar === br ? a.index - b.index : ar - br;
  }).map((entry) => entry.group);
}
function findPromptGroup(groupsOrRaw, preferredId) {
  const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups(groupsOrRaw);
  return groups.find((group) => group.id === preferredId) ?? groups.find((group) => group.id === "general") ?? groups[0];
}
function resolveSelectedGroup(groups, selectedGroupId) {
  if (isSmartGroupId(selectedGroupId)) return { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL };
  return findPromptGroup(groups, selectedGroupId);
}
function normalizeNoticeDurationMs(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_NOTICE_DURATION_MS;
  if (number <= 0) return 0;
  return Math.min(MAX_NOTICE_DURATION_MS, Math.max(1e3, Math.round(number)));
}

// src/client/api.js
var PromptOptimizerClientError = class extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = "PromptOptimizerClientError";
    this.code = code;
    this.status = status;
  }
};
async function requestOptimization({ sessionId, text, groupId }, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new PromptOptimizerClientError("NETWORK", "无法发起请求，原文未改动。");
  }
  let response;
  try {
    response = await fetchFn(`${API_PREFIX}/optimize`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-dsh-prompt-optimizer-client": "1" },
      body: JSON.stringify({ sessionId, text, groupId }),
      signal
    });
  } catch (error) {
    if (error?.name === "AbortError" || signal?.aborted) throw error;
    throw new PromptOptimizerClientError("NETWORK", "无法连接优化服务，原文未改动。");
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
  }
  if (!response.ok || payload?.ok !== true) {
    let code = typeof payload?.error?.code === "string" ? payload.error.code : `HTTP_${response.status}`;
    let message = typeof payload?.error?.message === "string" && payload.error.message.trim() !== "" ? payload.error.message : `优化失败（HTTP ${response.status}），原文未改动。`;
    if (response.status === 404 && payload?.error === void 0) {
      code = "ROUTE_UNAVAILABLE";
      message = "插件 Host 未加载，原文未改动。";
    }
    throw new PromptOptimizerClientError(code, message, response.status);
  }
  if (typeof payload.optimizedText !== "string" || payload.optimizedText.trim() === "") {
    throw new PromptOptimizerClientError("EMPTY_RESPONSE", "模型未返回结果，原文未改动。", 502);
  }
  return {
    optimizedText: payload.optimizedText,
    group: payload.group ?? null
  };
}

// src/client/controller.js
var IDLE_STATE = Object.freeze({ status: "idle" });
function asMessage(error) {
  const message = typeof error?.message === "string" ? error.message.trim() : "";
  return message === "" ? "优化失败，原文未改动。" : message;
}
var PromptOptimizerController = class {
  constructor({ ctx, form, api = requestOptimization }) {
    this.ctx = ctx;
    this.form = form;
    this.api = api;
    this.disposed = false;
    this.autoEnabled = false;
    this.selectedGroupId = DEFAULT_SELECTED_GROUP_ID;
    this.noticeDurationMs = DEFAULT_NOTICE_DURATION_MS;
    this.groups = parsePromptGroups(void 0);
    this.states = /* @__PURE__ */ new Map();
    this.ops = /* @__PURE__ */ new Map();
    this.autoResume = /* @__PURE__ */ new Map();
    this.listeners = /* @__PURE__ */ new Set();
    this.opSeq = 0;
    this.shellSessions = /* @__PURE__ */ new WeakMap();
    this.patchedProtos = /* @__PURE__ */ new Map();
    this.uninstallers = [];
    this.subscribe = this.subscribe.bind(this);
    this.getSessionState = this.getSessionState.bind(this);
    this.unsubscribeConfig = this.form?.subscribe?.(() => this.syncConfig()) ?? (() => {
    });
    this.syncConfig();
    this.installGate();
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  getSessionState(sessionId) {
    return this.states.get(sessionId) ?? IDLE_STATE;
  }
  notify() {
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch {
      }
    }
  }
  setState(sessionId, state) {
    if (this.disposed) return;
    if (state.status === "idle" && state.bypassDraft === void 0) this.states.delete(sessionId);
    else this.states.set(sessionId, Object.freeze(state));
    this.notify();
  }
  /** Track accepted Host config. Turning automatic mode off cancels only automatic work. */
  syncConfig() {
    const snapshot = this.form?.getSnapshot?.();
    const value = snapshot?.status === "ready" && snapshot.value !== null && typeof snapshot.value === "object" ? snapshot.value : {};
    const auto = value.optimizeBeforeSend === true;
    const wasEnabled = this.autoEnabled;
    this.autoEnabled = auto;
    this.selectedGroupId = typeof value.selectedGroupId === "string" && value.selectedGroupId !== "" ? value.selectedGroupId : DEFAULT_SELECTED_GROUP_ID;
    this.noticeDurationMs = normalizeNoticeDurationMs(value.noticeDurationMs ?? DEFAULT_NOTICE_DURATION_MS);
    this.groups = parsePromptGroups(value.groupsJson);
    if (wasEnabled && !auto) {
      for (const [sessionId, op] of [...this.ops]) {
        if (op.mode === "auto") this.cancel(sessionId);
      }
    }
  }
  async writeSetting(field, value, rejectionMessage, failureMessage) {
    const snapshot = this.form?.getSnapshot?.();
    if (snapshot?.status !== "ready" || snapshot?.writable !== true) {
      throw new Error("插件配置尚未就绪或当前不可写，请稍后重试。");
    }
    let accepted = false;
    try {
      accepted = await this.form.set(field, value);
    } catch {
      throw new Error(failureMessage);
    }
    if (!accepted) throw new Error(rejectionMessage);
    this.syncConfig();
    return true;
  }
  /** Persist the single merged 发送前优化 switch through the shared config form. */
  async setAuto(enabled) {
    return await this.writeSetting("optimizeBeforeSend", Boolean(enabled), "发送前优化开关保存被拒绝，请检查插件配置权限后重试。", "发送前优化开关保存失败，请检查与 DSH Host 的连接后重试。");
  }
  /** Persist the composer selection: 'smart' for auto-routing or a real group id for fixed routing. */
  async setGroup(groupId) {
    const id = typeof groupId === "string" ? groupId.trim() : "";
    if (id === "") throw new Error("请选择有效的提示词分组。");
    return await this.writeSetting("selectedGroupId", id, "提示词分组保存被拒绝，请检查插件配置权限后重试。", "提示词分组保存失败，请检查与 DSH Host 的连接后重试。");
  }
  getShell(sessionId) {
    try {
      const binding = this.ctx?.sessions?.binding?.(sessionId);
      const input = this.ctx?.conversation?.input;
      if (binding !== void 0 && input !== null && typeof input?.shellFor === "function") return input.shellFor(binding);
    } catch {
    }
    return void 0;
  }
  readDraft(sessionId, actions) {
    const shell = this.getShell(sessionId);
    if (shell !== void 0) {
      try {
        return shell.state.getSnapshot().draft;
      } catch {
      }
    }
    if (typeof actions?.getDraft === "function") return actions.getDraft();
    return null;
  }
  writeDraft(sessionId, text, actions) {
    const shell = this.getShell(sessionId);
    if (shell !== void 0 && typeof shell.setDraft === "function") {
      shell.setDraft(text);
      return true;
    }
    if (typeof actions?.setDraft === "function") {
      actions.setDraft(text);
      return true;
    }
    return false;
  }
  /** Refuse to refill when the editor became busy or gained reference chips mid-flight. */
  shellAllowsTextRefill(sessionId) {
    const shell = this.getShell(sessionId);
    if (shell === void 0) return true;
    try {
      const live = shell.state.getSnapshot();
      return live.phase === "plain" && (live.occurrences?.length ?? 0) === 0;
    } catch {
      return false;
    }
  }
  /**
   * Optimize one captured draft and apply the result only while the live draft still
   * matches it. Automatic mode optionally resumes the intercepted native submit with
   * the refilled text. Every failure path leaves the editor untouched.
   */
  async optimize(sessionId, { mode = "manual", text, actions, resume } = {}) {
    if (this.disposed || this.ops.has(sessionId)) return;
    if (mode === "auto" && !this.autoEnabled) return;
    const shell = this.getShell(sessionId);
    if (shell !== void 0) {
      try {
        const live2 = shell.state.getSnapshot();
        if (live2.phase !== "plain" || (live2.occurrences?.length ?? 0) > 0) return;
      } catch {
        return;
      }
    }
    let original = text;
    if (original === void 0) original = this.readDraft(sessionId, actions);
    if (typeof original !== "string" || original.trim() === "") return;
    const prior = this.states.get(sessionId);
    if (mode === "manual" && (prior?.status === "success" || prior?.status === "auto-sent") && prior.optimized === original) return;
    const group = resolveSelectedGroup(this.groups, this.selectedGroupId);
    if (mode === "manual") this.autoResume.delete(sessionId);
    else if (typeof resume === "function") this.autoResume.set(sessionId, resume);
    const op = { id: ++this.opSeq, mode, original, abort: new AbortController(), actions, resume: mode === "auto" ? this.autoResume.get(sessionId) ?? resume : void 0, groupId: group.id, groupLabel: group.label };
    this.ops.set(sessionId, op);
    this.setState(sessionId, { status: "loading", mode, original });
    let response;
    try {
      response = await this.api({ sessionId, text: original, groupId: group.id }, op.abort.signal);
    } catch (error) {
      if (this.ops.get(sessionId) !== op) return;
      this.ops.delete(sessionId);
      if (op.abort.signal.aborted || error?.name === "AbortError") return;
      this.setState(sessionId, {
        status: "error",
        mode,
        original,
        code: typeof error?.code === "string" ? error.code : "OPTIMIZE_FAILED",
        message: asMessage(error)
      });
      return;
    }
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return;
    const optimized = typeof response === "string" ? response : response?.optimizedText;
    const groupLabel = typeof response?.group?.label === "string" && response.group.label !== "" ? response.group.label : op.groupLabel;
    const groupId = typeof response?.group?.id === "string" && response.group.id !== "" ? response.group.id : op.groupId;
    if (typeof optimized !== "string" || optimized.trim() === "") {
      this.ops.delete(sessionId);
      this.setState(sessionId, { status: "error", mode, original, code: "EMPTY_RESPONSE", message: "模型未返回结果，原文未改动。" });
      return;
    }
    const live = this.readDraft(sessionId, op.actions);
    if (live === null) {
      this.ops.delete(sessionId);
      this.setState(sessionId, { status: "error", mode, original, code: "APPLY_FAILED", message: "无法定位输入框，原文未改动。" });
      return;
    }
    if (live !== original || !this.shellAllowsTextRefill(sessionId)) {
      this.ops.delete(sessionId);
      this.setState(sessionId, { status: "error", mode, original, code: "STALE", message: "内容已变化，未应用本次结果。" });
      return;
    }
    const changed = optimized !== original;
    if (changed) {
      try {
        if (!this.writeDraft(sessionId, optimized, op.actions)) throw new Error("no writable draft");
      } catch {
        this.ops.delete(sessionId);
        this.setState(sessionId, { status: "error", mode, original, code: "APPLY_FAILED", message: "无法回填结果，原文未改动。" });
        return;
      }
    }
    this.ops.delete(sessionId);
    const baseState = { mode, original, optimized, changed, groupId, groupLabel };
    const shouldAutoSend = mode === "auto" && typeof op.resume === "function";
    if (shouldAutoSend) {
      try {
        op.resume();
        this.autoResume.delete(sessionId);
        this.setState(sessionId, { ...baseState, status: "auto-sent" });
        return;
      } catch {
        this.autoResume.delete(sessionId);
        this.setState(sessionId, { ...baseState, status: "success", sendDeferred: true });
        return;
      }
    }
    this.autoResume.delete(sessionId);
    this.setState(sessionId, { ...baseState, status: "success" });
  }
  /** Abort one in-flight request. The draft is never touched by cancellation. */
  cancel(sessionId) {
    const op = this.ops.get(sessionId);
    if (op === void 0) return false;
    this.ops.delete(sessionId);
    this.autoResume.delete(sessionId);
    op.abort.abort();
    this.setState(sessionId, IDLE_STATE);
    return true;
  }
  /** Retry the failed optimization for the current draft, preserving auto-send when selected. */
  async retry(sessionId, actions) {
    const state = this.states.get(sessionId);
    if (this.disposed || state?.status !== "error" || this.ops.has(sessionId)) return;
    const mode = state.mode === "auto" && this.autoEnabled ? "auto" : "manual";
    const resume = mode === "auto" ? this.autoResume.get(sessionId) : void 0;
    await this.optimize(sessionId, { mode, actions, resume });
  }
  /** Restore the draft captured before a reviewable successful optimization. */
  undo(sessionId, actions) {
    if (this.disposed || this.ops.has(sessionId)) return false;
    const state = this.states.get(sessionId);
    if (state?.status !== "success" || state.changed !== true) return false;
    const live = this.readDraft(sessionId, actions);
    if (live !== state.optimized || !this.shellAllowsTextRefill(sessionId)) return false;
    try {
      if (!this.writeDraft(sessionId, state.original, actions)) return false;
    } catch {
      return false;
    }
    this.setState(sessionId, {
      status: "undone",
      original: state.original,
      bypassDraft: state.original,
      message: "已恢复原文。"
    });
    return true;
  }
  /**
   * Hide a finished notice without erasing the optimization record. The record keeps
   * the manual optimize button locked and Ctrl+Z undo available after the notice fades.
   * In-flight work can only be cancelled, never dismissed.
   */
  dismiss(sessionId) {
    if (this.ops.has(sessionId)) return false;
    const state = this.states.get(sessionId);
    if (state === void 0) return false;
    if (state.noticeHidden === true) return true;
    this.states.set(sessionId, Object.freeze({ ...state, noticeHidden: true }));
    this.notify();
    return true;
  }
  /** Decide what a native composer submit should do right now. */
  beforeSubmit(shell) {
    if (this.disposed) return { action: "pass", clear: false };
    const sessionId = this.shellSessions.get(shell);
    if (sessionId === void 0) return { action: "pass", clear: false };
    const state = this.states.get(sessionId);
    if (this.ops.has(sessionId) || state?.status === "loading") return { action: "block", clear: false };
    let snapshot;
    try {
      snapshot = shell.state.getSnapshot();
    } catch {
      return { action: "pass", clear: false };
    }
    const draft = snapshot?.draft;
    const transient = state !== void 0 && state.status !== "idle";
    if (snapshot?.phase !== "plain" || typeof draft !== "string" || draft.trim() === "" || (snapshot.occurrences?.length ?? 0) > 0 || draft.trimStart().startsWith("/")) {
      return { action: "pass", clear: transient || state?.bypassDraft !== void 0 };
    }
    if (state?.status === "success") return { action: "pass", clear: true };
    if (state?.status === "auto-sent" && draft === state.optimized) return { action: "pass", clear: true };
    if (!this.autoEnabled) return { action: "pass", clear: transient || state?.bypassDraft !== void 0 };
    if (typeof state?.bypassDraft === "string" && state.bypassDraft === draft) return { action: "pass", clear: true };
    return { action: "optimize", clear: false };
  }
  clearOnSubmit(shell) {
    const sessionId = this.shellSessions.get(shell);
    if (sessionId === void 0) return;
    if (this.states.delete(sessionId)) this.notify();
  }
  attachShell(shell, sessionId) {
    if (shell === null || shell === void 0 || sessionId === void 0) return;
    this.shellSessions.set(shell, sessionId);
    const proto = Object.getPrototypeOf(shell);
    if (proto === null || this.patchedProtos.has(proto)) return;
    const originalSubmit = proto.submit;
    if (typeof originalSubmit !== "function") return;
    const controller = this;
    const wrappedSubmit = function wrappedOptimizerSubmit() {
      const decision = controller.beforeSubmit(this);
      if (decision.action === "block") return void 0;
      if (decision.action === "optimize") {
        const id = controller.shellSessions.get(this);
        const nativeSubmit = () => originalSubmit.apply(this, arguments);
        void controller.optimize(id, { mode: "auto", resume: nativeSubmit }).catch(() => {
        });
        return void 0;
      }
      if (decision.clear) controller.clearOnSubmit(this);
      return originalSubmit.apply(this, arguments);
    };
    proto.submit = wrappedSubmit;
    this.patchedProtos.set(proto, originalSubmit);
    this.uninstallers.push(() => {
      if (proto.submit === wrappedSubmit) proto.submit = originalSubmit;
    });
  }
  /** Wrap InputHub.shellFor and the shared SessionInputShell.submit prototype. */
  installGate() {
    const input = this.ctx?.conversation?.input;
    const hubProto = input === void 0 ? void 0 : Object.getPrototypeOf(input);
    if (hubProto === void 0 || typeof hubProto.shellFor !== "function") return;
    const originalShellFor = hubProto.shellFor;
    const controller = this;
    const wrappedShellFor = function wrappedOptimizerShellFor(binding) {
      const shell = originalShellFor.call(this, binding);
      controller.attachShell(shell, binding?.sessionId);
      return shell;
    };
    hubProto.shellFor = wrappedShellFor;
    this.uninstallers.push(() => {
      if (hubProto.shellFor === wrappedShellFor) hubProto.shellFor = originalShellFor;
    });
    try {
      const list = this.ctx?.sessions?.list?.getSnapshot?.();
      const ids = /* @__PURE__ */ new Set([...list?.ids ?? [], ...Object.keys(list?.byId ?? {})]);
      for (const id of ids) {
        const binding = this.ctx.sessions.binding?.(id);
        if (binding !== void 0) input.shellFor(binding);
      }
    } catch {
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const op of [...this.ops.values()]) op.abort.abort();
    this.ops.clear();
    this.autoResume.clear();
    this.states.clear();
    this.unsubscribeConfig?.();
    for (const uninstall of this.uninstallers.reverse()) {
      try {
        uninstall();
      } catch {
      }
    }
    this.uninstallers.length = 0;
    this.patchedProtos.clear();
    this.listeners.clear();
  }
};

// src/client/components.jsx
var import_react = require("react");

// src/client/undo-shortcut.js
function isUndoOptimizationShortcut(event) {
  if (event === null || typeof event !== "object" || event.defaultPrevented || event.isComposing) return false;
  if (!(event.ctrlKey === true || event.metaKey === true) || event.altKey === true || event.shiftKey === true) return false;
  return typeof event.key === "string" && event.key.toLowerCase() === "z";
}
function isComposerUndoContext(target) {
  if (target === null || target === void 0 || typeof target.closest !== "function") return false;
  if (target.closest('[data-dsh-prompt-optimizer="toolbar"]') !== null) return true;
  const editable = target.closest('[contenteditable="true"]');
  if (editable === null) return false;
  return editable.getAttribute("data-lexical-editor") === "true" || editable.getAttribute("role") === "textbox" || editable.getAttribute("aria-multiline") === "true";
}

// src/client/components.jsx
function SparklesIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M11 3l1.65 4.85L17.5 9.5l-4.85 1.65L11 16l-1.65-4.85L4.5 9.5l4.85-1.65L11 3Z" }), /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M18.5 14.5l.85 2.15L21.5 17.5l-2.15.85-.85 2.15-.85-2.15L15.5 17.5l2.15-.85.85-2.15Z" }));
}
function CheckIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M5 12.5l4.2 4.2L19 7" }));
}
function AlertIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M12 7.5v5.5" }), /* @__PURE__ */ (0, import_react.createElement)("circle", { cx: "12", cy: "16.7", r: "0.9", fill: "currentColor", stroke: "none" }));
}
function UndoIcon({ size = 13 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M9 7L4.5 11.5 9 16" }), /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M5 11.5h8.5a5 5 0 010 10H11", transform: "translate(0 -3)" }));
}
function CloseIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M6 6l12 12M18 6L6 18" }));
}
function Spinner() {
  return /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-spinner", "aria-hidden": "true" });
}
function useFormSnapshot(form) {
  const subscribe = (0, import_react.useCallback)((listener) => form.subscribe(listener), [form]);
  const getSnapshot = (0, import_react.useCallback)(() => form.getSnapshot(), [form]);
  return (0, import_react.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
}
function useOptimizerState(controller, sessionId) {
  const subscribe = (0, import_react.useCallback)((listener) => controller.subscribe(listener), [controller]);
  const getSnapshot = (0, import_react.useCallback)(() => controller.getSessionState(sessionId), [controller, sessionId]);
  return (0, import_react.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
}
function PromptOptimizeToolbar({ controller, form, sessionId, useInput, inputActions }) {
  const input = useInput((value) => value);
  const config = useFormSnapshot(form);
  const state = useOptimizerState(controller, sessionId);
  const [pendingGroup, setPendingGroup] = (0, import_react.useState)(null);
  const [settingError, setSettingError] = (0, import_react.useState)("");
  const draftRef = (0, import_react.useRef)("");
  const draft = typeof input?.draft === "string" ? input.draft : "";
  draftRef.current = draft;
  const phase = input?.phase ?? "plain";
  const ready = config.status === "ready" && config.value !== void 0 && typeof inputActions?.setDraft === "function";
  const writable = config.status === "ready" && config.writable === true;
  const loading = state.status === "loading";
  const groups = parsePromptGroups(config.status === "ready" ? config.value?.groupsJson : void 0);
  const configuredGroupId = config.status === "ready" && typeof config.value?.selectedGroupId === "string" && config.value.selectedGroupId !== "" ? config.value.selectedGroupId : SMART_GROUP_ID;
  const selectedGroup = resolveSelectedGroup(groups, configuredGroupId);
  const smartSelected = isSmartGroupId(selectedGroup.id);
  const displayedGroupId = pendingGroup ?? selectedGroup.id;
  const hasReferences = (input?.occurrences?.length ?? 0) > 0;
  const isCommand = draft.trimStart().startsWith("/");
  const empty = draft.trim() === "";
  const optimizedUnchanged = (state.status === "success" || state.status === "auto-sent") && typeof state.optimized === "string" && draft === state.optimized;
  const canOptimize = ready && !loading && !optimizedUnchanged && !empty && phase === "plain" && !hasReferences && !isCommand;
  const canUndo = state.status === "success" && state.changed === true && phase === "plain" && draft === state.optimized;
  let reason = "";
  if (!ready) reason = "配置未就绪";
  else if (loading) reason = "优化中";
  else if (optimizedUnchanged) reason = "已优化，修改内容后可再次优化";
  else if (empty) reason = "先输入内容";
  else if (phase !== "plain") reason = "正在提交";
  else if (hasReferences) reason = "含引用时暂不可优化";
  else if (isCommand) reason = "命令不支持优化";
  const readActions = (0, import_react.useCallback)(() => ({
    getDraft: () => draftRef.current,
    setDraft: (text) => inputActions.setDraft(text)
  }), [inputActions]);
  const handleManual = (0, import_react.useCallback)(() => {
    if (!canOptimize) return;
    void controller.optimize(sessionId, { mode: "manual", text: draftRef.current, actions: readActions() }).catch(() => {
    });
  }, [canOptimize, controller, readActions, sessionId]);
  (0, import_react.useEffect)(() => {
    if (!canUndo || typeof window === "undefined" || typeof document === "undefined") return void 0;
    const onKeyDown = (event) => {
      if (!isUndoOptimizationShortcut(event)) return;
      const focused = document.activeElement;
      const target = event.target !== null && event.target !== void 0 && event.target.nodeType === 1 ? event.target : focused;
      const rootFocus = target === document.body || target === document.documentElement || target === document || focused === null || focused === document.body || focused === document.documentElement;
      if (!isComposerUndoContext(target) && !isComposerUndoContext(focused) && !rootFocus) return;
      if (!controller.undo(sessionId, readActions())) return;
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [canUndo, controller, readActions, sessionId]);
  const handleGroup = (0, import_react.useCallback)(async (event) => {
    const next = event.target.value;
    if (pendingGroup !== null || next === selectedGroup.id) return;
    setPendingGroup(next);
    setSettingError("");
    try {
      await controller.setGroup(next);
    } catch (error) {
      setSettingError(typeof error?.message === "string" ? error.message : "分组保存失败");
    } finally {
      setPendingGroup(null);
    }
  }, [controller, pendingGroup, selectedGroup.id]);
  const manualTitle = canOptimize ? "优化提示词" : `优化提示词（${reason}）`;
  return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-toolbar", "data-dsh-prompt-optimizer": "toolbar" }, /* @__PURE__ */ (0, import_react.createElement)(
    "select",
    {
      className: "dsh-po-group",
      value: displayedGroupId,
      onChange: (event) => {
        void handleGroup(event);
      },
      disabled: !ready || !writable || loading || pendingGroup !== null,
      title: smartSelected ? `提示词分组：${SMART_GROUP_LABEL}（根据草稿自动选择最合适的提示词）` : `提示词分组：${selectedGroup.label}`,
      "aria-label": "提示词分组",
      "data-dsh-po-action": "group"
    },
    /* @__PURE__ */ (0, import_react.createElement)("option", { value: SMART_GROUP_ID }, SMART_GROUP_LABEL),
    groups.map((group) => /* @__PURE__ */ (0, import_react.createElement)("option", { key: group.id, value: group.id }, group.label))
  ), /* @__PURE__ */ (0, import_react.createElement)(
    "button",
    {
      type: "button",
      className: "dsh-po-action",
      onClick: handleManual,
      disabled: !canOptimize,
      title: manualTitle,
      "aria-label": "优化提示词",
      "aria-busy": loading ? "true" : "false",
      "data-dsh-po-action": "manual"
    },
    loading ? /* @__PURE__ */ (0, import_react.createElement)(Spinner, null) : /* @__PURE__ */ (0, import_react.createElement)(SparklesIcon, null)
  ), settingError !== "" ? /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-toolbar-error", role: "alert", title: settingError, "aria-label": settingError }, "!") : null);
}
function PromptOptimizeDock({ controller, form, sessionId, useInput, inputActions }) {
  const input = useInput((value) => value);
  const config = useFormSnapshot(form);
  const state = useOptimizerState(controller, sessionId);
  const [actionError, setActionError] = (0, import_react.useState)("");
  const draftRef = (0, import_react.useRef)("");
  const actionsRef = (0, import_react.useRef)(inputActions);
  const draft = typeof input?.draft === "string" ? input.draft : "";
  const phase = input?.phase ?? "plain";
  draftRef.current = draft;
  actionsRef.current = inputActions;
  const noticeDurationMs = normalizeNoticeDurationMs(config.status === "ready" ? config.value?.noticeDurationMs : DEFAULT_NOTICE_DURATION_MS);
  (0, import_react.useEffect)(() => {
    setActionError("");
  }, [state.status, state.optimized, state.original, sessionId]);
  const noticeStatus = state.status;
  const noticeHidden = state.noticeHidden === true;
  (0, import_react.useEffect)(() => {
    if (noticeHidden) return void 0;
    if (noticeStatus !== "success" && noticeStatus !== "error" && noticeStatus !== "undone" && noticeStatus !== "auto-sent") return void 0;
    if (noticeDurationMs <= 0) return void 0;
    const timer = setTimeout(() => {
      const current = controller.getSessionState(sessionId);
      if (current.status === noticeStatus && current.noticeHidden !== true) controller.dismiss(sessionId);
    }, noticeDurationMs);
    return () => clearTimeout(timer);
  }, [controller, noticeDurationMs, noticeHidden, noticeStatus, sessionId]);
  const actions = (0, import_react.useCallback)(() => ({
    getDraft: () => draftRef.current,
    setDraft: (text) => actionsRef.current.setDraft(text)
  }), []);
  const handleUndo = (0, import_react.useCallback)(() => {
    setActionError("");
    if (!controller.undo(sessionId, actions())) {
      setActionError("无法撤销：内容已变化");
    }
  }, [actions, controller, sessionId]);
  const handleRetry = (0, import_react.useCallback)(() => {
    setActionError("");
    void controller.retry(sessionId, actions()).catch(() => {
      setActionError("重试失败，原文未改动");
    });
  }, [actions, controller, sessionId]);
  if (state.status === "idle" || noticeHidden) return null;
  if (state.status === "loading") {
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-dock", role: "status", "aria-live": "polite", "data-dsh-prompt-optimizer": "status", "data-status": "loading" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-status is-info" }, /* @__PURE__ */ (0, import_react.createElement)(Spinner, null), /* @__PURE__ */ (0, import_react.createElement)("span", null, state.mode === "auto" ? "正在自动优化…" : "正在优化…")), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-dock-link", onClick: () => {
      controller.cancel(sessionId);
    }, "data-dsh-po-action": "cancel" }, "取消"));
  }
  if (state.status === "success") {
    const canUndo = state.changed === true && phase === "plain" && draft === state.optimized;
    const groupSuffix = typeof state.groupLabel === "string" && state.groupLabel !== "" ? ` · ${state.groupLabel}` : "";
    const label = state.changed !== true ? "内容已足够清晰，未改动" : state.mode === "auto" ? `已自动优化并回填${groupSuffix}` : `已优化并回填${groupSuffix}`;
    const hint = state.sendDeferred === true ? "自动发送未完成，请检查后再次发送" : state.changed !== true ? "未对输入框做任何修改" : state.mode === "auto" ? "检查后再次发送即可" : "可继续编辑，或撤销恢复原文";
    const undoTitle = canUndo ? "恢复为优化前的原始文本" : "输入内容已修改，无法安全撤销";
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-dock", role: "status", "aria-live": "polite", title: hint, "data-dsh-prompt-optimizer": "status", "data-status": "success" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-status is-success" }, /* @__PURE__ */ (0, import_react.createElement)(CheckIcon, { size: 12 }), /* @__PURE__ */ (0, import_react.createElement)("span", null, label)), state.changed === true ? /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-dock-link is-primary", onClick: handleUndo, disabled: !canUndo, title: undoTitle, "data-dsh-po-action": "undo" }, /* @__PURE__ */ (0, import_react.createElement)(UndoIcon, { size: 12 }), "撤销优化") : null, state.changed === true && !canUndo && actionError === "" ? /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-note" }, "内容已编辑") : null, actionError !== "" ? /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-error", role: "alert" }, actionError) : null, /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-icon-btn", onClick: () => {
      controller.dismiss(sessionId);
    }, title: "关闭提示", "aria-label": "关闭提示" }, /* @__PURE__ */ (0, import_react.createElement)(CloseIcon, { size: 12 })));
  }
  if (state.status === "auto-sent") {
    const groupSuffix = typeof state.groupLabel === "string" && state.groupLabel !== "" ? state.groupLabel : "";
    const label = state.changed === true ? groupSuffix !== "" ? `已按「${groupSuffix}」优化并发送` : "已优化并发送" : "内容已足够清晰，已发送";
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-dock", role: "status", "aria-live": "polite", title: "优化后的消息已提交发送", "data-dsh-prompt-optimizer": "status", "data-status": "auto-sent" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-status is-success" }, /* @__PURE__ */ (0, import_react.createElement)(CheckIcon, { size: 12 }), /* @__PURE__ */ (0, import_react.createElement)("span", null, label)), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-icon-btn", onClick: () => {
      controller.dismiss(sessionId);
    }, title: "关闭提示", "aria-label": "关闭提示" }, /* @__PURE__ */ (0, import_react.createElement)(CloseIcon, { size: 12 })));
  }
  if (state.status === "error") {
    const unchanged = /原文未改动|原文已保留|当前输入已保留|原始文本未改动/.test(state.message);
    const retryTitle = state.mode === "auto" ? "重新优化当前输入；成功后按自动发送设置处理" : "重新优化当前输入";
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-dock", role: "alert", "data-dsh-prompt-optimizer": "status", "data-status": "error" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-status is-error" }, /* @__PURE__ */ (0, import_react.createElement)(AlertIcon, { size: 13 }), /* @__PURE__ */ (0, import_react.createElement)("span", null, state.message)), !unchanged ? /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-note" }, "原文未改动") : null, actionError !== "" ? /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-error" }, actionError) : null, /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-dock-link", onClick: handleRetry, disabled: draft.trim() === "", title: retryTitle, "data-dsh-po-action": "retry" }, "重试"), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-icon-btn", onClick: () => {
      controller.dismiss(sessionId);
    }, title: "关闭提示", "aria-label": "关闭提示" }, /* @__PURE__ */ (0, import_react.createElement)(CloseIcon, { size: 12 })));
  }
  if (state.status === "undone") {
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-dock", role: "status", "aria-live": "polite", title: state.message, "data-dsh-prompt-optimizer": "status", "data-status": "undone" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-dock-status is-info" }, /* @__PURE__ */ (0, import_react.createElement)(UndoIcon, { size: 12 }), /* @__PURE__ */ (0, import_react.createElement)("span", null, "已恢复原文")), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-icon-btn", onClick: () => {
      controller.dismiss(sessionId);
    }, title: "关闭提示", "aria-label": "关闭提示" }, /* @__PURE__ */ (0, import_react.createElement)(CloseIcon, { size: 12 })));
  }
  return null;
}
function newGroupId() {
  const random = typeof globalThis.crypto?.randomUUID === "function" ? globalThis.crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `custom-${random}`;
}
function PromptGroupsManager({ controller, form, config, writable }) {
  const initialGroups = parsePromptGroups(config.value?.groupsJson ?? "");
  const initialSelectedId = typeof config.value?.selectedGroupId === "string" && config.value.selectedGroupId !== "" ? config.value.selectedGroupId : SMART_GROUP_ID;
  const initialGroup = initialGroups.find((group) => group.id === initialSelectedId) ?? initialGroups.find((group) => group.id === "general") ?? initialGroups[0];
  const [editingId, setEditingId] = (0, import_react.useState)(initialGroup.id);
  const [creating, setCreating] = (0, import_react.useState)(false);
  const [label, setLabel] = (0, import_react.useState)(initialGroup.label);
  const [description, setDescription] = (0, import_react.useState)(initialGroup.description ?? "");
  const [prompt, setPrompt] = (0, import_react.useState)(initialGroup.prompt);
  const [dirty, setDirty] = (0, import_react.useState)(false);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [confirmReset, setConfirmReset] = (0, import_react.useState)(false);
  const [localFeedback, setLocalFeedback] = (0, import_react.useState)(null);
  const groups = parsePromptGroups(config.value?.groupsJson ?? "");
  const selectedGroupId = typeof config.value?.selectedGroupId === "string" && config.value.selectedGroupId !== "" ? config.value.selectedGroupId : SMART_GROUP_ID;
  const groupsJson = config.value?.groupsJson ?? "";
  (0, import_react.useEffect)(() => {
    if (dirty || creating) return;
    const nextGroups = parsePromptGroups(groupsJson);
    const next = nextGroups.find((group) => group.id === editingId) ?? nextGroups.find((group) => group.id === "general") ?? nextGroups[0];
    if (next === void 0) return;
    setEditingId(next.id);
    setLabel(next.label);
    setDescription(next.description ?? "");
    setPrompt(next.prompt);
  }, [groupsJson, editingId, creating, dirty]);
  const applyGroup = (group) => {
    setEditingId(group.id);
    setLabel(group.label);
    setDescription(group.description ?? "");
    setPrompt(group.prompt);
  };
  const startCreate = (0, import_react.useCallback)(() => {
    if (busy || !writable || groups.length >= MAX_PROMPT_GROUPS) return;
    setCreating(true);
    setEditingId("");
    setLabel("");
    setDescription("");
    setPrompt("");
    setDirty(false);
    setConfirmReset(false);
    setLocalFeedback(null);
  }, [busy, groups.length, writable]);
  const handleSelect = (0, import_react.useCallback)((event) => {
    const id = event.target.value;
    if (id === "__new__") return;
    const next = groups.find((group) => group.id === id) ?? groups.find((group) => group.id === "general") ?? groups[0];
    if (next === void 0) return;
    setCreating(false);
    applyGroup(next);
    setDirty(false);
    setConfirmReset(false);
    setLocalFeedback(null);
  }, [groups]);
  const markEdited = (setter) => (event) => {
    setter(event.target.value);
    setDirty(true);
    setConfirmReset(false);
    setLocalFeedback(null);
  };
  const trimmedLabel = label.trim();
  const trimmedDescription = description.trim();
  const trimmedPrompt = prompt.trim();
  const labelEmpty = trimmedLabel === "";
  const labelTooLong = trimmedLabel.length > MAX_GROUP_LABEL_CHARS;
  const promptEmpty = trimmedPrompt === "";
  const promptTooLong = trimmedPrompt.length > MAX_GROUP_PROMPT_CHARS;
  const descriptionTooLong = trimmedDescription.length > MAX_GROUP_DESCRIPTION_CHARS;
  const duplicateLabel = !labelEmpty && groups.some((group) => group.label === trimmedLabel && group.id !== editingId);
  const activeGroup = groups.find((group) => group.id === editingId);
  const changedFromActive = creating || activeGroup === void 0 || trimmedLabel !== activeGroup.label || trimmedPrompt !== activeGroup.prompt || trimmedDescription !== (activeGroup.description ?? "");
  const canSaveGroup = writable && !busy && !labelEmpty && !labelTooLong && !promptEmpty && !promptTooLong && !descriptionTooLong && !duplicateLabel && changedFromActive;
  const builtinIds = new Set(DEFAULT_PROMPT_GROUPS.map((group) => group.id));
  const handleSaveGroup = (0, import_react.useCallback)(async () => {
    if (!canSaveGroup || busy) return;
    setBusy(true);
    setLocalFeedback(null);
    const wasCreating = creating;
    const id = wasCreating ? newGroupId() : editingId;
    const record = { id, label: trimmedLabel, description: trimmedDescription, prompt: trimmedPrompt };
    const nextGroups = wasCreating ? [...groups, record] : groups.map((group) => group.id === id ? record : group);
    try {
      const accepted = await form.set("groupsJson", serializePromptGroups(nextGroups));
      if (!accepted) {
        setLocalFeedback({ tone: "error", text: "保存分组失败：配置被拒绝或版本已变化，请重试。" });
        return;
      }
      let selected = true;
      if (wasCreating) {
        try {
          await controller.setGroup(id);
        } catch {
          selected = false;
        }
      }
      setCreating(false);
      setEditingId(id);
      setLabel(trimmedLabel);
      setDescription(trimmedDescription);
      setPrompt(trimmedPrompt);
      setDirty(false);
      setConfirmReset(false);
      setLocalFeedback({
        tone: selected ? "success" : "error",
        text: selected ? wasCreating ? `已新建分组「${trimmedLabel}」并设为当前分组。` : `已保存分组「${trimmedLabel}」。` : "分组已保存，但设为当前分组失败，请在输入框左侧下拉框手动选择。"
      });
    } catch (error) {
      setLocalFeedback({ tone: "error", text: `保存分组失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setBusy(false);
    }
  }, [busy, canSaveGroup, controller, creating, editingId, form, groups, trimmedDescription, trimmedLabel, trimmedPrompt]);
  const handleDeleteGroup = (0, import_react.useCallback)(async () => {
    if (busy || !writable || creating || activeGroup === void 0) return;
    if (groups.length <= 1) {
      setLocalFeedback({ tone: "error", text: "至少保留一个提示词分组。" });
      return;
    }
    setBusy(true);
    setLocalFeedback(null);
    const nextGroups = groups.filter((group) => group.id !== editingId);
    const target = nextGroups.find((group) => group.id === "general") ?? nextGroups[0];
    try {
      const accepted = await form.set("groupsJson", serializePromptGroups(nextGroups));
      if (!accepted) {
        setLocalFeedback({ tone: "error", text: "删除分组失败：配置被拒绝或版本已变化，请重试。" });
        return;
      }
      let selectionOk = true;
      const smartMode = isSmartGroupId(selectedGroupId);
      const selectionPreserved = nextGroups.some((group) => group.id === selectedGroupId);
      if (!smartMode && (selectedGroupId === editingId || !selectionPreserved)) {
        try {
          await controller.setGroup(target.id);
        } catch {
          selectionOk = false;
        }
      }
      applyGroup(target);
      setCreating(false);
      setDirty(false);
      setConfirmReset(false);
      const selectionText = smartMode ? "当前优化模式仍为「智能优化」。" : selectionPreserved ? `当前选中的固定分组仍为「${nextGroups.find((group) => group.id === selectedGroupId)?.label ?? target.label}」。` : `当前分组为「${target.label}」。`;
      setLocalFeedback({
        tone: selectionOk ? "success" : "error",
        text: selectionOk ? `已删除分组「${trimmedLabel}」；${selectionText}` : `已删除分组，但当前分组保存失败，请在输入框左侧下拉框手动选择。`
      });
    } catch (error) {
      setLocalFeedback({ tone: "error", text: `删除分组失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setBusy(false);
    }
  }, [activeGroup, busy, controller, creating, editingId, form, groups, selectedGroupId, trimmedLabel, writable]);
  const handleRestoreGroups = (0, import_react.useCallback)(async () => {
    if (busy || !writable) return;
    if (!confirmReset) {
      setConfirmReset(true);
      setLocalFeedback({ tone: "info", text: "再次点击“确认恢复”将移除自定义分组，并还原内置分组提示词。" });
      return;
    }
    setBusy(true);
    setLocalFeedback(null);
    const defaults = getBuiltinPromptGroups();
    try {
      const accepted = await form.set("groupsJson", serializePromptGroups(defaults));
      if (!accepted) {
        setLocalFeedback({ tone: "error", text: "恢复内置分组失败：配置被拒绝或版本已变化，请重试。" });
        return;
      }
      let selectionOk = true;
      try {
        await controller.setGroup(SMART_GROUP_ID);
      } catch {
        selectionOk = false;
      }
      const general = defaults.find((group) => group.id === "general") ?? defaults[0];
      applyGroup(general);
      setCreating(false);
      setDirty(false);
      setConfirmReset(false);
      setLocalFeedback({
        tone: selectionOk ? "success" : "error",
        text: selectionOk ? "已恢复内置分组，当前优化模式恢复为「智能优化」（自动选择分组），编辑区显示「日常问答」。" : "内置分组已恢复，但当前分组保存失败，请在输入框左侧下拉框手动选择。"
      });
    } catch (error) {
      setLocalFeedback({ tone: "error", text: `恢复内置分组失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setBusy(false);
    }
  }, [busy, confirmReset, controller, form, writable]);
  return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-card", "data-dsh-po-section": "prompt-groups" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-text" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-title" }, "提示词分组 ", /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, groups.length, " / ", MAX_PROMPT_GROUPS)), /* @__PURE__ */ (0, import_react.createElement)("p", null, "每个分组代表一种场景或能力，其提示词会追加到基础提示词后。输入框左侧默认「智能优化」：优化模型会根据原始内容自行选择合适场景；选择具体分组后，会在原始输入前明确要求使用该场景。全程只发送一次优化请求。可新建、编辑、删除分组，或恢复内置默认。当前选择：", isSmartGroupId(selectedGroupId) ? "智能优化（由优化模型按内容判断）" : `指定「${groups.find((group) => group.id === selectedGroupId)?.label ?? selectedGroupId}」场景`, "。")), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn", onClick: startCreate, disabled: !writable || busy || groups.length >= MAX_PROMPT_GROUPS, "data-dsh-po-action": "new-group" }, "＋ 新建分组")), /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-group-manager" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "编辑分组")), /* @__PURE__ */ (0, import_react.createElement)("select", { id: "dsh-po-group-manager", className: "dsh-po-settings-select", value: creating ? "__new__" : editingId, onChange: handleSelect, disabled: busy || !writable }, creating ? /* @__PURE__ */ (0, import_react.createElement)("option", { value: "__new__" }, "新分组（未保存）") : null, groups.map((group) => /* @__PURE__ */ (0, import_react.createElement)("option", { key: group.id, value: group.id }, group.label, group.id === selectedGroupId ? "（当前）" : "", builtinIds.has(group.id) ? "" : " · 自定义"))), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-grid" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-field" }, /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-group-label" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "分组名称"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, label.length, " / ", MAX_GROUP_LABEL_CHARS)), /* @__PURE__ */ (0, import_react.createElement)("input", { id: "dsh-po-group-label", className: "dsh-po-settings-input", value: label, onChange: markEdited(setLabel), disabled: busy || !writable, placeholder: "例如：学术写作", "aria-invalid": labelTooLong || duplicateLabel ? "true" : "false", "data-dsh-po-field": "groupLabel" })), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-field" }, /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-group-description" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "说明（可选）"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, description.length, " / ", MAX_GROUP_DESCRIPTION_CHARS)), /* @__PURE__ */ (0, import_react.createElement)("input", { id: "dsh-po-group-description", className: "dsh-po-settings-input", value: description, onChange: markEdited(setDescription), disabled: busy || !writable, placeholder: "这个分组适合什么场景", "aria-invalid": descriptionTooLong ? "true" : "false", "data-dsh-po-field": "groupDescription" }))), /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-group-prompt" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "分组提示词"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, prompt.length, " / ", MAX_GROUP_PROMPT_CHARS)), /* @__PURE__ */ (0, import_react.createElement)("textarea", { id: "dsh-po-group-prompt", className: "dsh-po-settings-textarea is-compact", value: prompt, onChange: markEdited(setPrompt), disabled: busy || !writable, spellCheck: false, placeholder: "描述该分组关注的信息、输出标准与不要过度扩写的边界", "aria-invalid": promptTooLong ? "true" : "false", "data-dsh-po-field": "groupPrompt" }), labelTooLong ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "分组名称不能超过 ", MAX_GROUP_LABEL_CHARS, " 个字符。") : null, duplicateLabel ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "已有同名分组，请换一个名称。") : null, descriptionTooLong ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "分组说明不能超过 ", MAX_GROUP_DESCRIPTION_CHARS, " 个字符。") : null, promptTooLong ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "分组提示词不能超过 ", MAX_GROUP_PROMPT_CHARS, " 个字符。") : null, !creating && groups.length <= 1 ? /* @__PURE__ */ (0, import_react.createElement)("p", { className: "dsh-po-settings-placeholder" }, "至少保留一个分组。") : null, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-actions" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-dirty" }, creating ? "正在新建分组（未保存）" : changedFromActive ? "有未保存的分组更改" : "分组已同步"), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-buttons" }, creating ? /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn", onClick: () => {
    const fallback = groups.find((group) => group.id === editingId) ?? groups.find((group) => group.id === "general") ?? groups[0];
    if (fallback) {
      applyGroup(fallback);
      setCreating(false);
      setDirty(false);
      setLocalFeedback(null);
    }
  }, disabled: busy, "data-dsh-po-action": "cancel-new-group" }, "取消新建") : /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn is-danger", onClick: () => {
    void handleDeleteGroup();
  }, disabled: !writable || busy || groups.length <= 1, "data-dsh-po-action": "delete-group" }, "删除分组"), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: `dsh-po-settings-btn${confirmReset ? " is-danger" : ""}`, onClick: () => {
    void handleRestoreGroups();
  }, disabled: !writable || busy, "data-dsh-po-action": "restore-groups" }, confirmReset ? "确认恢复内置" : "恢复内置分组"), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn is-primary", onClick: () => {
    void handleSaveGroup();
  }, disabled: !canSaveGroup, "aria-busy": busy ? "true" : "false", "data-dsh-po-action": "save-group" }, busy ? "保存中…" : creating ? "创建分组" : "保存分组")), localFeedback !== null ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: localFeedback.tone === "error" ? "alert" : "status", className: `dsh-po-settings-feedback is-${localFeedback.tone}`, "data-dsh-po-group-feedback": localFeedback.tone }, localFeedback.text) : null));
}
function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot(form);
  const ready = config.status === "ready" && config.value !== void 0;
  const acceptedPrompt = ready ? resolveStoredSystemPrompt(config.value.systemPrompt) : DEFAULT_SYSTEM_PROMPT;
  const acceptedAuto = ready && config.value.optimizeBeforeSend === true;
  const acceptedNotice = normalizeNoticeDurationMs(config.value?.noticeDurationMs ?? DEFAULT_NOTICE_DURATION_MS);
  const writable = ready && config.writable === true;
  const [draft, setDraft] = (0, import_react.useState)(acceptedPrompt);
  const [dirtyState, setDirtyState] = (0, import_react.useState)(false);
  const [saving, setSaving] = (0, import_react.useState)(false);
  const [pendingAuto, setPendingAuto] = (0, import_react.useState)(false);
  const [pendingSetting, setPendingSetting] = (0, import_react.useState)(null);
  const [feedback, setFeedback] = (0, import_react.useState)(null);
  const acceptedRef = (0, import_react.useRef)(acceptedPrompt);
  (0, import_react.useEffect)(() => {
    const changed2 = acceptedRef.current !== acceptedPrompt;
    acceptedRef.current = acceptedPrompt;
    if (changed2 && !dirtyState) setDraft(acceptedPrompt);
  }, [acceptedPrompt, dirtyState]);
  const normalized = normalizeSystemPrompt(draft);
  const invalid = normalized === "";
  const tooLong = normalized.length > MAX_SYSTEM_PROMPT_CHARS;
  const changed = normalized !== acceptedPrompt;
  const canSave = writable && !saving && !invalid && !tooLong && changed;
  const canReset = writable && !saving && (acceptedPrompt !== DEFAULT_SYSTEM_PROMPT || normalized !== DEFAULT_SYSTEM_PROMPT);
  const handleDraft = (0, import_react.useCallback)((event) => {
    const next = event.target.value;
    setDraft(next);
    setDirtyState(normalizeSystemPrompt(next) !== acceptedPrompt);
    setFeedback(null);
  }, [acceptedPrompt]);
  const handleSave = (0, import_react.useCallback)(async () => {
    if (!canSave) return;
    setSaving(true);
    setFeedback(null);
    try {
      const accepted = await form.set("systemPrompt", normalized);
      if (!accepted) {
        setFeedback({ tone: "error", text: "保存失败：配置被拒绝或版本已变化，请检查草稿后重试。" });
        return;
      }
      setDraft(normalized);
      setDirtyState(false);
      acceptedRef.current = normalized;
      setFeedback({ tone: "success", text: "已保存通用标准，后续优化将使用新配置。" });
    } catch (error) {
      setFeedback({ tone: "error", text: `保存失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setSaving(false);
    }
  }, [canSave, form, normalized]);
  const handleReset = (0, import_react.useCallback)(async () => {
    if (!canReset) return;
    setSaving(true);
    setFeedback(null);
    try {
      const accepted = await form.set("systemPrompt", DEFAULT_SYSTEM_PROMPT);
      if (!accepted) {
        setFeedback({ tone: "error", text: "恢复默认失败：配置被拒绝或版本已变化，请重试。" });
        return;
      }
      setDraft(DEFAULT_SYSTEM_PROMPT);
      setDirtyState(false);
      acceptedRef.current = DEFAULT_SYSTEM_PROMPT;
      setFeedback({ tone: "success", text: "已恢复默认通用标准。" });
    } catch (error) {
      setFeedback({ tone: "error", text: `恢复默认失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setSaving(false);
    }
  }, [canReset, form]);
  const handleAuto = (0, import_react.useCallback)(async () => {
    if (pendingAuto || !writable) return;
    setPendingAuto(true);
    setFeedback(null);
    try {
      await controller.setAuto(!acceptedAuto);
      setFeedback({ tone: "success", text: acceptedAuto ? "已关闭发送前优化：发送消息前不再自动优化。" : "已开启发送前优化：发送前会自动优化并直接发送优化后的消息；手动优化仍只回填。" });
    } catch (error) {
      setFeedback({ tone: "error", text: typeof error?.message === "string" ? error.message : "发送前优化开关保存失败。" });
    } finally {
      setPendingAuto(false);
    }
  }, [acceptedAuto, controller, pendingAuto, writable]);
  const commitSetting = (0, import_react.useCallback)(async (field, value, successText) => {
    if (!writable || pendingSetting !== null) return;
    setPendingSetting(field);
    setFeedback(null);
    try {
      const accepted = await form.set(field, value);
      if (!accepted) {
        setFeedback({ tone: "error", text: "设置保存失败：配置被拒绝或版本已变化，请重试。" });
        return;
      }
      setFeedback({ tone: "success", text: successText });
    } catch (error) {
      setFeedback({ tone: "error", text: `设置保存失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setPendingSetting(null);
    }
  }, [form, pendingSetting, writable]);
  const noticeOptions = [3e3, 5e3, 1e4, 2e4, 3e4, 6e4, 0];
  if (!noticeOptions.includes(acceptedNotice)) noticeOptions.splice(noticeOptions.length - 1, 0, acceptedNotice);
  const noticeLabel = (ms) => ms === 0 ? "不自动消失" : `${Math.round(ms / 1e3)} 秒`;
  if (config.status === "loading") {
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, /* @__PURE__ */ (0, import_react.createElement)("p", { className: "dsh-po-settings-placeholder" }, "正在读取提示词优化插件配置…"));
  }
  if (!ready) {
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "无法读取提示词优化插件配置：请确认插件 Host 半边已启用，并刷新页面后重试。"));
  }
  return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, /* @__PURE__ */ (0, import_react.createElement)("div", null, /* @__PURE__ */ (0, import_react.createElement)("h3", null, "提示词优化"), /* @__PURE__ */ (0, import_react.createElement)("p", null, "目标是让 AI 更准确地理解需求，而不是把提示词写得更长。优化默认只补必要信息，不编造事实、不过度扩写；只有点击“保存”后相应设置才会生效。")), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-card", "data-dsh-po-section": "behavior" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-text" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-title" }, "发送前优化"), /* @__PURE__ */ (0, import_react.createElement)("p", null, acceptedAuto ? "已开启：发送消息前自动优化提示词，并直接发送优化后的消息。手动点击优化图标仍只回填、不自动发送。" : "已关闭：发送前不会自动优化，只有点击输入框的优化图标时才会优化并回填。")), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", role: "switch", "aria-checked": acceptedAuto, "aria-label": "发送前优化", className: `dsh-po-auto dsh-po-settings-switch${acceptedAuto ? " is-on" : ""}`, onClick: () => {
    void handleAuto();
  }, disabled: !writable || pendingAuto, "data-dsh-po-action": "settings-auto" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-auto-track", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-auto-thumb" })), /* @__PURE__ */ (0, import_react.createElement)("span", null, pendingAuto ? "保存中…" : acceptedAuto ? "已开启" : "已关闭"))), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-text" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-title" }, "操作提示自动消失"), /* @__PURE__ */ (0, import_react.createElement)("p", null, "优化成功、失败和撤销等提示默认停留约 10 秒后自动关闭；加载中的提示不会提前消失。选择“不自动消失”则需手动关闭。")), /* @__PURE__ */ (0, import_react.createElement)("select", { className: "dsh-po-settings-select is-inline", value: acceptedNotice, onChange: (event) => {
    const ms = Number(event.target.value);
    void commitSetting("noticeDurationMs", ms, ms === 0 ? "操作提示将保持到手动关闭。" : `操作提示将在约 ${Math.round(ms / 1e3)} 秒后自动消失。`);
  }, disabled: !writable || pendingSetting !== null, "aria-label": "操作提示自动消失时间", "data-dsh-po-setting": "noticeDurationMs" }, noticeOptions.map((ms) => /* @__PURE__ */ (0, import_react.createElement)("option", { key: ms, value: ms }, noticeLabel(ms)))))), /* @__PURE__ */ (0, import_react.createElement)(PromptGroupsManager, { controller, form, config, writable }), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-card", "data-dsh-po-section": "standard" }, /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-system-prompt" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "通用提示词标准（所有分组共用）"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, draft.length, " / ", MAX_SYSTEM_PROMPT_CHARS)), /* @__PURE__ */ (0, import_react.createElement)("p", null, "这是所有场景共用的基础提示词，规定角色边界、改写原则、篇幅与输出要求。实际请求会把基础提示词、全部场景能力以及原始输入前的场景选择说明合并到一次优化调用；不再追加补充力度。"), /* @__PURE__ */ (0, import_react.createElement)("textarea", { id: "dsh-po-system-prompt", className: "dsh-po-settings-textarea", value: draft, onChange: handleDraft, disabled: !writable || saving, spellCheck: false, "aria-invalid": invalid || tooLong ? "true" : "false", "aria-describedby": "dsh-po-system-prompt-help", "data-dsh-po-field": "systemPrompt" }), /* @__PURE__ */ (0, import_react.createElement)("p", { id: "dsh-po-system-prompt-help" }, "修改不会影响各分组已保存的提示词；保存后仅用于后续新请求。不要删除“只输出优化后的提示词正文”等输出约束，除非你确实想改变输出行为。"), invalid ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "通用提示词标准不能为空；可以填写自己的规则，或点击“恢复默认”。") : null, tooLong ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "通用提示词标准不能超过 ", MAX_SYSTEM_PROMPT_CHARS, " 个字符。") : null), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-actions" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-dirty" }, changed ? "有未保存的通用标准更改" : "通用标准已同步"), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-buttons" }, /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn", onClick: () => {
    void handleReset();
  }, disabled: !canReset, title: "把通用提示词标准恢复为插件内置默认内容", "data-dsh-po-action": "reset-prompt" }, "恢复默认"), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn is-primary", onClick: () => {
    void handleSave();
  }, disabled: !canSave, "aria-busy": saving ? "true" : "false", "data-dsh-po-action": "save-prompt" }, saving ? "保存中…" : "保存")), feedback !== null ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: feedback.tone === "error" ? "alert" : "status", className: `dsh-po-settings-feedback is-${feedback.tone}`, "data-dsh-po-feedback": feedback.tone }, feedback.text) : null));
}

// src/client/styles.js
var CSS = "/* All rules are scoped under dsh-po-* and consume DSH theme tokens with light/dark-safe fallbacks. */\n.dsh-po-toolbar{display:inline-flex;align-items:center;gap:2px;flex:none;min-width:0}\n.dsh-po-action,.dsh-po-auto{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;line-height:20px;font-weight:500;height:28px;padding:0 8px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease}\n.dsh-po-action:focus-visible,.dsh-po-auto:focus-visible,.dsh-po-group:focus-visible,.dsh-po-dock-link:focus-visible,.dsh-po-icon-btn:focus-visible,.dsh-po-settings button:focus-visible,.dsh-po-settings textarea:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}\n@media (hover:hover){.dsh-po-action:not(:disabled):hover,.dsh-po-auto:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}}\n.dsh-po-action:disabled,.dsh-po-auto:disabled,.dsh-po-dock-link:disabled,.dsh-po-icon-btn:disabled,.dsh-po-settings button:disabled{opacity:.45;cursor:not-allowed}\n.dsh-po-action svg,.dsh-po-auto svg,.dsh-po-dock svg{display:block;flex:none}\n.dsh-po-auto-track{position:relative;display:inline-block;flex:none;width:24px;height:14px;border-radius:999px;background:var(--dsw-alias-border-l3,rgba(127,127,127,.38));transition:background .16s ease}\n.dsh-po-auto-thumb{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.22);transition:transform .16s ease}\n.dsh-po-auto.is-on{color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-auto.is-on .dsh-po-auto-track{background:var(--dsw-alias-state-business-primary,#4d6bfe)}\n.dsh-po-auto.is-on .dsh-po-auto-thumb{transform:translateX(10px)}\n.dsh-po-toolbar-error{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none;border-radius:50%;background:var(--dsw-alias-state-error-primary,#dc2626);color:#fff;font-size:11px;font-weight:700;line-height:16px}\n.dsh-po-spinner{display:inline-block;flex:none;width:13px;height:13px;box-sizing:border-box;border:1.8px solid currentColor;border-right-color:transparent;border-radius:50%;animation:dsh-po-spin .8s linear infinite;vertical-align:-2px}\n@keyframes dsh-po-spin{to{transform:rotate(360deg)}}\n@media (prefers-reduced-motion:reduce){.dsh-po-spinner{animation-duration:1.8s}.dsh-po-auto-track,.dsh-po-auto-thumb,.dsh-po-action,.dsh-po-auto{transition:none}}\n.dsh-po-settings-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 11px;border-radius:8px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:var(--dsw-alias-bg-layer-1,transparent);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer;transition:background .15s ease,border-color .15s ease,opacity .15s ease}\n.dsh-po-settings-btn.is-primary{border-color:transparent;background:var(--dsw-alias-state-business-primary,#4d6bfe);color:#fff}\n@media (hover:hover){.dsh-po-settings-btn:not(:disabled):not(.is-primary):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15))}.dsh-po-settings-btn.is-primary:not(:disabled):hover{filter:brightness(1.08)}}\n.dsh-po-dock{box-sizing:border-box;width:calc(100% - var(--dsh-composer-side-clearance,24px) * 2);max-width:var(--dsh-composer-card-max-width,820px);margin:0 auto 2px;padding:0 2px 0 8px;display:flex;align-items:center;justify-content:flex-end;gap:4px 6px;min-height:24px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#8b8f98);background:transparent;border:0;box-shadow:none}\n.dsh-po-dock-status{display:inline-flex;align-items:center;gap:5px;min-width:0;color:var(--dsw-alias-label-secondary,#6b7280)}\n.dsh-po-dock-status>span{overflow-wrap:anywhere}\n.dsh-po-dock-status.is-success svg{color:var(--dsw-alias-state-success-primary,#16a34a)}\n.dsh-po-dock-status.is-error{color:var(--dsw-alias-state-error-primary,#dc2626)}\n.dsh-po-dock-status.is-info svg{color:var(--dsw-alias-state-business-primary,#4d6bfe)}\n.dsh-po-dock-note,.dsh-po-dock-error{flex:none;white-space:nowrap;color:var(--dsw-alias-label-tertiary,#8b8f98)}\n.dsh-po-dock-error{color:var(--dsw-alias-state-error-primary,#dc2626)}\n.dsh-po-dock-link{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:4px;flex:none;height:22px;padding:0 6px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease}\n.dsh-po-dock-link.is-primary{color:var(--dsw-alias-state-business-primary,#4d6bfe)}\n@media (hover:hover){.dsh-po-dock-link:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}}\n.dsh-po-dock-link:disabled{opacity:.4;cursor:not-allowed}\n.dsh-po-dock .dsh-po-spinner{width:10px;height:10px;border-width:1.5px}\n.dsh-po-icon-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-tertiary,#8b8f98);cursor:pointer;transition:background .15s ease,color .15s ease}\n@media (hover:hover){.dsh-po-icon-btn:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}}\n.dsh-po-settings{display:flex;flex-direction:column;gap:14px;width:100%;max-width:760px;color:var(--dsw-alias-label-primary,inherit);font-size:13px;line-height:20px}\n.dsh-po-settings h3{margin:0;font-size:15px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-settings p{margin:0;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary,#6b7280)}\n.dsh-po-settings-card{display:flex;flex-direction:column;gap:8px;padding:12px;border:0.5px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24));border-radius:var(--dsw-radius-lg,12px);background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.045))}\n.dsh-po-settings-row{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}\n.dsh-po-settings-row-text{display:flex;flex-direction:column;gap:2px;min-width:0}\n.dsh-po-settings-row-title{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-settings-switch{flex:none;height:30px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:var(--dsw-alias-bg-base,transparent);padding:0 10px}\n.dsh-po-settings-label{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-settings-count{font-size:11.5px;font-weight:400;color:var(--dsw-alias-label-tertiary,#8b8f98);font-variant-numeric:tabular-nums}\n.dsh-po-settings-textarea{box-sizing:border-box;display:block;width:100%;min-height:280px;resize:vertical;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-base,#16161a);color:var(--dsw-alias-label-primary,inherit);font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12.5px;line-height:1.65;outline:none;tab-size:2}\n.dsh-po-settings-textarea:focus{border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}\n.dsh-po-settings-textarea:disabled{opacity:.65;cursor:not-allowed}\n.dsh-po-settings-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}\n.dsh-po-settings-buttons{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.dsh-po-settings-dirty{font-size:12px;color:var(--dsw-alias-label-tertiary,#8b8f98)}\n.dsh-po-settings-feedback{flex:1 1 100%;min-height:0;font-size:12px;line-height:18px;overflow-wrap:anywhere}\n.dsh-po-settings-feedback.is-success{color:var(--dsw-alias-state-success-primary,#16a34a)}\n.dsh-po-settings-feedback.is-error{color:var(--dsw-alias-state-error-primary,#dc2626)}\n.dsh-po-settings-feedback.is-info{color:var(--dsw-alias-label-secondary,#6b7280)}\n.dsh-po-settings-placeholder{font-size:12.5px;color:var(--dsw-alias-label-secondary,#6b7280)}\n.dsh-po-action{width:28px;height:28px;padding:0;flex:none}\n.dsh-po-group{appearance:auto;-webkit-appearance:auto;box-sizing:border-box;flex:none;max-width:104px;height:28px;margin:0;padding:0 2px;border:0;border-radius:7px;background-color:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;font-weight:500;line-height:20px;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease;color-scheme:inherit}\n.dsh-po-group:disabled{opacity:.45;cursor:not-allowed}\n@media (hover:hover){.dsh-po-group:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}}\n.dsh-po-group option,.dsh-po-settings-select option{background-color:var(--dsw-alias-bg-base,#1f1f24);color:var(--dsw-alias-label-primary,#eee)}\n.dsh-po-settings-select{box-sizing:border-box;height:32px;min-width:0;padding:0 9px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:8px;background-color:var(--dsw-alias-bg-base,#16161a);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12.5px;line-height:20px;outline:none;cursor:pointer;color-scheme:inherit}\n.dsh-po-settings-select.is-inline{flex:none;min-width:148px;max-width:230px}\n.dsh-po-settings-select:focus-visible,.dsh-po-settings-input:focus-visible{border-color:var(--dsw-alias-state-business-primary,#4d6bfe);outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:1px}\n.dsh-po-settings-select:disabled,.dsh-po-settings-input:disabled{opacity:.6;cursor:not-allowed}\n.dsh-po-settings-input{box-sizing:border-box;display:block;width:100%;height:32px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:8px;background:var(--dsw-alias-bg-base,#16161a);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12.5px;line-height:20px;outline:none}\n.dsh-po-settings-input::placeholder,.dsh-po-settings-textarea::placeholder{color:var(--dsw-alias-label-tertiary,#8b8f98);opacity:.8}\n.dsh-po-settings-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:10px}\n.dsh-po-settings-field{display:flex;flex-direction:column;gap:5px;min-width:0}\n.dsh-po-settings-textarea.is-compact{min-height:150px;font-family:inherit;font-size:12.5px;line-height:1.65}\n.dsh-po-settings-row .dsh-po-settings-btn{flex:none}\n.dsh-po-settings-btn.is-danger{color:var(--dsw-alias-state-error-primary,#dc2626);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 35%,transparent)}\n@media (hover:hover){.dsh-po-settings-btn.is-danger:not(:disabled):hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 10%,transparent)}}\n@media (max-width:640px){.dsh-po-settings-row{flex-wrap:wrap}.dsh-po-settings-grid{grid-template-columns:minmax(0,1fr)}.dsh-po-settings-select.is-inline{max-width:100%}}\n";

// src/client/index.jsx
var inject = ["slots", "configForms", "conversation", "sessions"];
function apply(ctx) {
  const form = ctx.configForms.get(SETTINGS_ENTRY_ID);
  const controller = new PromptOptimizerController({ ctx, form });
  ctx.effect(() => () => {
    controller.dispose();
  }, "prompt-optimizer: controller and submit gate");
  ctx.effect(() => {
    if (typeof document === "undefined") return () => {
    };
    for (const stale of document.querySelectorAll("style[data-dsh-prompt-optimizer]")) stale.remove();
    const style = document.createElement("style");
    style.setAttribute("data-dsh-prompt-optimizer", "styles");
    style.textContent = CSS;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, "prompt-optimizer: scoped stylesheet");
  const ToolbarEntry = (props) => (0, import_react2.createElement)(PromptOptimizeToolbar, { ...props, controller, form });
  const DockEntry = (props) => (0, import_react2.createElement)(PromptOptimizeDock, { ...props, controller, form });
  const SettingsEntry = (props) => (0, import_react2.createElement)(PromptOptimizerSettings, { ...props, controller, form });
  ctx.slots.inject("conversation.input.right", () => ctx.slots.register({
    name: "conversation.input.right",
    id: "prompt-optimizer",
    order: 20
  }, ToolbarEntry));
  ctx.slots.inject("conversation.input.dock", () => ctx.slots.register({
    name: "conversation.input.dock",
    id: "prompt-optimizer",
    order: 20
  }, DockEntry));
  ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
    name: "plugins.bundle.config",
    key: SETTINGS_ENTRY_ID
  }, SettingsEntry));
}

    })(module, exports, require);
    return module.exports;
  },
});
