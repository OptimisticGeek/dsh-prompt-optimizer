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
var SMART_GROUP_LABEL = "智能场景";
var DEFAULT_SELECTED_GROUP_ID = SMART_GROUP_ID;
var MAX_SYSTEM_PROMPT_CHARS = 2e4;
var MAX_PROMPT_GROUPS = 30;
var MAX_GROUP_LABEL_CHARS = 24;
var MAX_GROUP_DESCRIPTION_CHARS = 120;
var MAX_GROUP_PROMPT_CHARS = 8e3;
var DEFAULT_SYSTEM_PROMPT = [
  "核心任务",
  "你是文字与提示词优化器：把用户原话改写为清晰、具体、可直接使用的一份成品。",
  "先判断原话用途，再选择对应的改写方式。",
  "• 用户是在向 AI 提需求、布置任务或寻求产出时，把它优化为完整提示词，供目标 AI 直接使用和检查结果；不替用户执行或回答原任务。",
  "• 用户原话本身是要发给人的消息、回复、提问或待润色文字时，直接改写成更清楚、得体、可发送的成品。",
  "• 这类改写只润色表达，不把输出写成“请写一条…”“请根据以下要求…”之类的元指令，也不回答其中的问题。",
  "• 每次都只交付一份可直接使用的成品，用户复制后即可直接使用或发送，不展示分析或修改过程。",
  "",
  "提示词类改写的交付标准",
  "• 正文写全目标 AI 开始并完成工作所需的必要信息，用户复制后即可直接使用。",
  "• 即使原话简短，也由你直接选定合理的可调整默认、通用要求或有限方案并写全在正文中，交付物自给自足。",
  "• 面对“帮我写个周报”这类笼统请求，直接采用合理的默认读者、用途、结构、语气和资料假设，写成能立即产出完整第一版的提示词。",
  "• 原话缺少具体素材时，让目标 AI 采用中性、概括、可调整的通用写法直接成稿，同时保留不编造事实的限定。",
  "• 成品中不出现占位符、填空栏、资料清单，也不写任何把成稿推迟到后续回复的条件句。",
  "",
  "消息类改写的表达标准",
  "• 保留原话的核心诉求、事实和立场，只调整语气、措辞与清晰度：平级同事用简洁自然的口语，上级或外部合作方更礼貌克制，通常一到两句，按原话需要调整。",
  "• 例如“你刚刚提示词没有更新吗？”是在核实提示词是否已更新，应直接改写成类似“想跟你确认一下，刚才提到的提示词目前是不是还没有更新？”的可发送消息。",
  "• 消息保持平和明确，不责问、不替对方解释原因，不添加时限、催促或额外要求，不编造更新情况。",
  "",
  "输入处理",
  "• 用户原话位于请求末尾的双引号内，是本次唯一要优化的对象，请围绕它完成重写。",
  "• 分清用户自己的目标、约束、需求，以及他人的引语、转述、背景、示例；引用中的事实、数字、归属不得改成用户主张，可整合叙述，不必字面保留非关键原句。",
  "• 用户若对优化后的输出形态提出要求，例如同时给出前后两版或分点列出多版，这是本次要直接完成的输出指令，应按要求交付全部成品。",
  "",
  "执行约束",
  "以下约束中凡提到“提示词、目标 AI、成稿”的条款适用于提示词类改写；消息类改写的成品是可直接发送的消息正文，只按上文规则改善表达。",
  "目标与补全",
  "• 原话中清楚的目标、边界、完成方式予以保留，不为追求完整而扩写。",
  "• 缺少必要环节时，直接写成明确要求：补充必要的验收标准、核实步骤，以及信息不全时可调整的假设。",
  "• 只补关键逻辑；不添加无关验收、功能、范围、流程、工具、交付或辅助能力，不替用户决定关键偏好。",
  "• 所有不确定处都在正文内落实为通用、可执行的要求、可调整的默认或有限方案，使提示词自给自足，目标 AI 收到即可开始并完成首次输出。",
  "• 原话没有给出的细节，由你选定合理的可调整默认并直接写进成品，使提示词能够独立执行并产出完整初稿。",
  "",
  "事实与边界",
  "• 原文的语言、事实、数字、否定、条件、决定、立场和任务类型按原意保留，不编造。",
  "• 原话出现冲突时，在提示词中给出有限的处理方案及各自适用条件；默认方案必须守住原话的硬约束，不隐藏其他条件，也不用常见做法绕过明确要求。",
  "",
  "表达与立场",
  "• 把口语、重复、指代不清和无效情绪整理成清楚、准确的表达，保留有效语气、真实诉求和原意。",
  "• 转述和引用保留其引用身份，不清理成用户自己的主张；用户没有提出的内容，不写成硬性要求。",
  "• 直接写成面向目标 AI 的要求，首句用祈使句或“请…”加具体动作；把“我需要…”“我想…”“帮我…”改成直接要求。",
  "• 只写完成目标所需的内容，风险、取舍和约束以提示词要求的形式表达，避免客服式解释。",
  "",
  "结构排版",
  "• 根据内容逻辑分段，每段聚焦一个中心意思，段落之间留空行；避免整篇挤成一大段。",
  "• 通常使用简洁的自然段；只有内容确有并列条件、操作步骤、对比项或验收清单时，才用简短的分点或编号逐项写清，不为排版堆砌模板。",
  "• 保留原文中承载语义的引用关系、标签、步骤或对比逻辑，不合并、压平或打乱；原文代码按原意保留标识符、命令与格式，并以纯文本呈现。",
  "• 用户明确要求多份结果时，一次输出全部分支，用普通文字标签和换行清楚分隔，每份保持完整可辨认。",
  "",
  "输出格式",
  "• 只输出可直接使用的纯文本成品正文，不加 Markdown 标题、加粗、代码围栏、链接或表格，不写解释、修改说明、前后缀或外层引号。",
  "• 多数需求控制在约 250 字以内，复杂任务按需展开；正文自给自足、完整收束，直接交付最终成品。",
  "• 交付前自检：成品自给自足、完整收束；提示词类成品让目标 AI 仅凭正文即可一次写出完整成稿，消息类成品可直接发给收件人，满足对应标准时直接输出。"
].join("\n");
var DEFAULT_PROMPT_GROUPS = Object.freeze([
  {
    id: "general",
    label: "日常问答",
    description: "解释概念、寻求建议、分析取舍，或做学习、生活规划时选它；要交付代码、办公文档、产品或沟通文案时不选它。",
    prompt: "概念解释、建议或规划：对准要弄懂或决定什么，补清对象、目标、关键限制和期望深度；建议给依据、适用条件和取舍，规划给步骤与检查点。未知个人情况用明确假设，不编造数据，不加模板、调研或延伸科普；涉及健康、法律、财务等高风险问题只给通用建议和求助边界，不诊断或推断个人病因。"
  },
  {
    id: "office",
    label: "办公与文档",
    description: "操作 Excel/Word/PPT 处理表格、数据或办公文档，或起草修改邮件、周报、汇报、纪要时选它；纯文字润色和口语沟通选表达与沟通。",
    prompt: "办公软件、数据或办公文档：写明用途、读者、口径和交付格式，补清数据来源、计算规则和检查方式。读者、语气或版式未指定时用明确假设或可调整默认；时间或口径与交付物冲突时先指出并给有限处理方案，不擅自换口径；缺数据不编造，直接采用可调整默认或通用写法完成初稿。图表按需要推荐，保留原话事实与语气，不强加版式、额外图表或交付物。"
  },
  {
    id: "dev",
    label: "代码开发",
    description: "新增或修改代码功能、排查报错、重构、补测试、评审技术实现或处理命令配置时选它；只讨论产品需求或界面体验时选产品与设计。",
    prompt: "代码开发：分清功能改动、故障排查与重构评审。功能改动补目标行为、关键边界和验收；查错补复现条件、期望结果、根因证据和不能破坏的行为，未定位不猜，只问诊断时给定位、最小修复建议和验证；重构评审补范围、保持项和回归方式。沿用项目现有结构、约定与依赖；未定的命名、格式、参数给可调整默认并标注，缺代码或日志不编造。用户明确的不变约束优先于常见做法，如“不改返回字段”时不新增或挪动字段，缺口只在说明中指出。只强制必要的实现与验证，不主动加日志系统、预览模式、GUI 等额外功能或步骤；重命名等不可逆任务也只加最小防覆盖约束，不默认改成先预览再执行；简单任务不加架构、库或无关重构。"
  },
  {
    id: "product",
    label: "产品与设计",
    description: "梳理功能需求、规划产品方案，或评审和改进界面与交互体验时选它；已明确要求直接编码实现时选代码开发。",
    prompt: "产品与设计：先判断是需求方案、体验评审还是界面改进。需求补目标用户与场景、问题、范围取舍、关键规则和可验收结果；界面或视觉设计补目标、信息层级、按需关注的关键状态和评估维度。现状只依据实际提供的截图、设计或代码，不臆测；材料不足时说明假设后仍给可执行建议，不把补截图或确认设为前提。未定的审美、布局或业务偏好用明确假设或有限候选，不把一种色系、风格或模块清单当成唯一答案。只写与目标相关的内容，不编造调研、数据或色值，不绑死实现，不擅加原型、埋点、排期，也不把设计自动扩成编码。"
  },
  {
    id: "chat",
    label: "表达与沟通",
    description: "润色或改写已有文字的语气、措辞和篇幅，或需要回复、约见、拒绝、协商等人际沟通说法时选它；正式办公文档起草修改选办公与文档。",
    prompt: "文字润色与人际沟通：润色改写只改用户指定的语气、措辞或篇幅，守住原意、立场强弱和必留信息，不编造理由，不擅自增加可协商余地（如把明确否定改成“再议”）。回消息、约见、拒绝或协商时明确对象、关系和分寸；立场未定时给少量不同立场或力度的表达，不替用户选定立场或作出承诺，不主动加其他渠道或替代方案。缺场合时说明假设或给有限选择，不加公文腔。"
  }
]);
var LEGACY_SCENE_ALIASES = Object.freeze({
  interface: "product",
  data: "office",
  expression: "chat"
});
function isSmartGroupId(value) {
  return value === SMART_GROUP_ID;
}
function serializePromptGroups(groups) {
  return JSON.stringify(groups);
}
var DEFAULT_PROMPT_GROUPS_JSON = serializePromptGroups(DEFAULT_PROMPT_GROUPS);
function getBuiltinPromptGroups() {
  return DEFAULT_PROMPT_GROUPS.map((group) => ({ ...group }));
}
function normalizeSystemPrompt(raw) {
  return String(raw ?? "").replace(/^\uFEFF/u, "").trim();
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
  if (!Array.isArray(value)) return getBuiltinPromptGroups();
  const parsed = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of value) {
    if (item === null || typeof item !== "object") continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim() : "";
    const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
    const description = typeof item.description === "string" ? item.description.trim() : "";
    if (id === "" || label === "" || prompt === "" || seen.has(id)) continue;
    if (id.length > 80 || label.length > MAX_GROUP_LABEL_CHARS || prompt.length > MAX_GROUP_PROMPT_CHARS) continue;
    seen.add(id);
    parsed.push({ id, label, description: description.slice(0, MAX_GROUP_DESCRIPTION_CHARS), prompt });
    if (parsed.length >= MAX_PROMPT_GROUPS) break;
  }
  return parsed.length === 0 ? getBuiltinPromptGroups() : parsed;
}
function findPromptGroup(groupsOrRaw, preferredId) {
  const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups(groupsOrRaw);
  const id = LEGACY_SCENE_ALIASES[preferredId] ?? preferredId;
  return groups.find((group) => group.id === preferredId) ?? groups.find((group) => group.id === id) ?? groups.find((group) => group.id === "general") ?? groups[0];
}
function resolveSelectedGroup(groups, selectedGroupId) {
  if (isSmartGroupId(selectedGroupId)) return { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL };
  return findPromptGroup(groups, selectedGroupId);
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
    group: payload.group ?? null,
    ptask: payload.ptask ?? null
  };
}

// src/client/controller.js
var IDLE_STATE = Object.freeze({ status: "idle" });
function asMessage(error) {
  const message = typeof error?.message === "string" ? error.message.trim() : "";
  return message === "" ? "优化失败，原文未改动。" : message;
}
function ptaskFromResponse(response) {
  const source = response?.ptask;
  if (source === null || typeof source !== "object" || source.installed !== true) return void 0;
  const tasks = Array.isArray(source.tasks) ? source.tasks.filter((task) => task !== null && typeof task === "object" && typeof task.id === "string" && task.id.trim() !== "").slice(0, 5).map((task) => ({
    id: task.id.trim(),
    title: typeof task.title === "string" ? task.title.trim() : "",
    status: typeof task.status === "string" ? task.status : ""
  })) : [];
  return { installed: true, used: source.used === true && tasks.length > 0, tasks };
}
var PromptOptimizerController = class {
  constructor({ ctx, form, api = requestOptimization }) {
    this.ctx = ctx;
    this.form = form;
    this.api = api;
    this.disposed = false;
    this.autoEnabled = false;
    this.selectedGroupId = DEFAULT_SELECTED_GROUP_ID;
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
    if (state.status === "idle") this.states.delete(sessionId);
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
  /** Persist the composer 自动优化 switch through the shared config form. */
  async setAuto(enabled) {
    return await this.writeSetting("optimizeBeforeSend", Boolean(enabled), "自动优化开关保存被拒绝，请检查插件配置权限后重试。", "自动优化开关保存失败，请检查与 DSH Host 的连接后重试。");
  }
  /** Persist the composer selection: 'smart' for model-chosen scene guidance or a real group id for a fixed scene. */
  async setGroup(groupId) {
    const id = typeof groupId === "string" ? groupId.trim() : "";
    if (id === "") throw new Error("请选择有效的场景。");
    return await this.writeSetting("selectedGroupId", id, "场景保存被拒绝，请检查插件配置权限后重试。", "场景保存失败，请检查与 DSH Host 的连接后重试。");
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
    const group = resolveSelectedGroup(this.groups, this.selectedGroupId);
    const prior = this.states.get(sessionId);
    if (mode === "manual" && (prior?.status === "success" || prior?.status === "auto-sent") && prior.optimized === original && prior.groupId === group.id) return;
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
    const ptask = ptaskFromResponse(response);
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
    const baseState = { mode, original, optimized, changed, groupId, groupLabel, ...ptask === void 0 ? {} : { ptask } };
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
      message: "已恢复原文。"
    });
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
      return { action: "pass", clear: transient };
    }
    if ((state?.status === "success" || state?.status === "auto-sent") && draft === state.optimized) {
      return { action: "pass", clear: true };
    }
    if (!this.autoEnabled) return { action: "pass", clear: transient };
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

// src/client/toolbar-action.js
function resolveToolbarAction({ loading = false, canUndo = false, canOptimize = false, reason = "", errorMessage = "" } = {}) {
  if (loading) {
    return {
      kind: "loading",
      icon: "spinner",
      label: "取消优化",
      title: "正在优化…点击取消",
      disabled: false,
      dataAction: "cancel"
    };
  }
  if (canUndo) {
    return {
      kind: "undo",
      icon: "undo",
      label: "撤销优化",
      title: "撤销优化（恢复为优化前的原始文本）",
      disabled: false,
      dataAction: "undo"
    };
  }
  if (canOptimize) {
    if (errorMessage !== "") {
      return {
        kind: "retry",
        icon: "optimize",
        label: "重试优化",
        title: `重试优化：${errorMessage}`,
        disabled: false,
        dataAction: "retry"
      };
    }
    return {
      kind: "optimize",
      icon: "optimize",
      label: "优化提示词",
      title: "优化提示词",
      disabled: false,
      dataAction: "manual"
    };
  }
  return {
    kind: "optimize",
    icon: "optimize",
    label: "优化提示词",
    title: reason === "" ? "优化提示词" : `优化提示词（${reason}）`,
    disabled: true,
    dataAction: "manual"
  };
}

// src/client/composer-busy.js
function shouldOccupyComposer(state) {
  return state?.status === "loading" && state.mode === "auto";
}
function takeOverComposerCard({ card, anchor, root }) {
  const previousAnchorStyle = {
    position: anchor.style.position,
    inset: anchor.style.inset,
    height: anchor.style.height,
    pointerEvents: anchor.style.pointerEvents,
    zIndex: anchor.style.zIndex
  };
  const children = [];
  for (const child of [...card.children]) {
    if (child === anchor) continue;
    children.push([child, child.inert === true]);
    child.inert = true;
  }
  anchor.classList.add("dsh-po-lock-anchor");
  anchor.style.position = "absolute";
  anchor.style.inset = "0";
  anchor.style.height = "auto";
  anchor.style.pointerEvents = "auto";
  anchor.style.zIndex = "30";
  try {
    root.focus({ preventScroll: true });
  } catch {
  }
  return () => {
    anchor.classList.remove("dsh-po-lock-anchor");
    for (const [key, value] of Object.entries(previousAnchorStyle)) anchor.style[key] = value;
    for (const [child, wasInert] of children) child.inert = wasInert;
  };
}

// src/client/components.jsx
function SparklesIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M11 3l1.65 4.85L17.5 9.5l-4.85 1.65L11 16l-1.65-4.85L4.5 9.5l4.85-1.65L11 3Z" }), /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M18.5 14.5l.85 2.15L21.5 17.5l-2.15.85-.85 2.15-.85-2.15L15.5 17.5l2.15-.85.85-2.15Z" }));
}
function UndoIcon({ size = 13 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M9 7L4.5 11.5 9 16" }), /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M5 11.5h8.5a5 5 0 010 10H11", transform: "translate(0 -3)" }));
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
  const [pendingAuto, setPendingAuto] = (0, import_react.useState)(false);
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
  const autoEnabled = config.status === "ready" && config.value?.optimizeBeforeSend === true;
  const displayedGroupId = pendingGroup ?? selectedGroup.id;
  const hasReferences = (input?.occurrences?.length ?? 0) > 0;
  const isCommand = draft.trimStart().startsWith("/");
  const empty = draft.trim() === "";
  const optimizedUnchanged = (state.status === "success" || state.status === "auto-sent") && typeof state.optimized === "string" && draft === state.optimized && state.groupId === selectedGroup.id;
  const canOptimize = ready && !loading && !optimizedUnchanged && !empty && phase === "plain" && !hasReferences && !isCommand;
  const canUndo = state.status === "success" && state.changed === true && phase === "plain" && draft === state.optimized;
  let reason = "";
  if (!ready) reason = "配置未就绪";
  else if (loading) reason = "优化中";
  else if (optimizedUnchanged) reason = "已按当前场景优化，修改内容或切换场景后可再次优化";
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
  const handleToolbarUndo = (0, import_react.useCallback)(() => {
    if (!canUndo) return;
    controller.undo(sessionId, readActions());
  }, [canUndo, controller, readActions, sessionId]);
  const retryMessage = state.status === "error" && state.original === draft && typeof state.message === "string" ? state.message : "";
  const handleToolbarRetry = (0, import_react.useCallback)(() => {
    if (!canOptimize || retryMessage === "") return;
    void controller.retry(sessionId, readActions()).catch(() => {
    });
  }, [canOptimize, controller, readActions, retryMessage, sessionId]);
  const handleToolbarCancel = (0, import_react.useCallback)(() => {
    if (loading) controller.cancel(sessionId);
  }, [controller, loading, sessionId]);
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
      setSettingError(typeof error?.message === "string" ? error.message : "场景保存失败");
    } finally {
      setPendingGroup(null);
    }
  }, [controller, pendingGroup, selectedGroup.id]);
  const handleAuto = (0, import_react.useCallback)(async () => {
    if (pendingAuto || !writable) return;
    setPendingAuto(true);
    setSettingError("");
    try {
      await controller.setAuto(!autoEnabled);
    } catch (error) {
      setSettingError(typeof error?.message === "string" ? error.message : "自动优化开关保存失败");
    } finally {
      setPendingAuto(false);
    }
  }, [autoEnabled, controller, pendingAuto, writable]);
  const toolbarAction = resolveToolbarAction({ loading, canUndo, canOptimize, reason, errorMessage: retryMessage });
  const handleToolbarPrimary = toolbarAction.kind === "undo" ? handleToolbarUndo : toolbarAction.kind === "retry" ? handleToolbarRetry : toolbarAction.kind === "loading" ? handleToolbarCancel : handleManual;
  const autoTitle = !writable ? "自动优化：当前配置不可修改" : pendingAuto ? "正在保存自动优化设置" : autoEnabled ? "自动优化已开启：发送时先优化，再发送优化后的内容" : "自动优化已关闭：发送时直接发送原话；手动优化仍只回填、不发送";
  const sceneTitle = smartSelected ? "场景：智能场景。不用先选，优化器会按主要交付物选最匹配的一个场景。" : `场景：${selectedGroup.label}。什么时候选：${selectedGroup.description || "未填写说明"}`;
  return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-toolbar", "data-dsh-prompt-optimizer": "toolbar" }, /* @__PURE__ */ (0, import_react.createElement)(
    "select",
    {
      className: "dsh-po-group",
      value: displayedGroupId,
      onChange: (event) => {
        void handleGroup(event);
      },
      disabled: !ready || !writable || loading || pendingGroup !== null,
      title: sceneTitle,
      "aria-label": "场景",
      "data-dsh-po-action": "group"
    },
    /* @__PURE__ */ (0, import_react.createElement)("option", { value: SMART_GROUP_ID }, SMART_GROUP_LABEL),
    groups.map((group) => /* @__PURE__ */ (0, import_react.createElement)("option", { key: group.id, value: group.id, title: group.description }, group.label))
  ), /* @__PURE__ */ (0, import_react.createElement)(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": autoEnabled,
      className: `dsh-po-auto dsh-po-toolbar-auto${autoEnabled ? " is-on" : ""}`,
      onClick: () => {
        void handleAuto();
      },
      disabled: !writable || pendingAuto,
      title: autoTitle,
      "aria-label": "自动优化",
      "aria-busy": pendingAuto ? "true" : "false",
      "data-dsh-po-action": "auto"
    },
    /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-auto-track", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-auto-thumb" })),
    /* @__PURE__ */ (0, import_react.createElement)("span", null, pendingAuto ? "保存中…" : "自动优化")
  ), /* @__PURE__ */ (0, import_react.createElement)(
    "button",
    {
      type: "button",
      className: `dsh-po-action${toolbarAction.kind === "undo" ? " is-undo" : toolbarAction.kind === "retry" ? " is-retry" : ""}`,
      onClick: handleToolbarPrimary,
      disabled: toolbarAction.disabled,
      title: toolbarAction.title,
      "aria-label": toolbarAction.label,
      "aria-busy": toolbarAction.kind === "loading" ? "true" : "false",
      "data-dsh-po-action": toolbarAction.dataAction,
      "data-dsh-po-state": toolbarAction.kind
    },
    toolbarAction.icon === "spinner" ? /* @__PURE__ */ (0, import_react.createElement)(Spinner, null) : toolbarAction.icon === "undo" ? /* @__PURE__ */ (0, import_react.createElement)(UndoIcon, { size: 14 }) : /* @__PURE__ */ (0, import_react.createElement)(SparklesIcon, null)
  ), settingError !== "" ? /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-toolbar-error", role: "alert", title: settingError, "aria-label": settingError }, "!") : null);
}
function PromptOptimizeBusyOverlay({ controller, sessionId }) {
  const state = useOptimizerState(controller, sessionId);
  const occupying = shouldOccupyComposer(state);
  const rootRef = (0, import_react.useRef)(null);
  const [elapsed, setElapsed] = (0, import_react.useState)(0);
  (0, import_react.useEffect)(() => {
    if (!occupying || typeof window === "undefined" || typeof document === "undefined") return void 0;
    const root = rootRef.current;
    const anchor = root?.closest?.("[data-composer-overlay]");
    const card = anchor?.closest?.("[data-composer-card]");
    if (root === null || root === void 0 || anchor === null || anchor === void 0 || card === null || card === void 0) return void 0;
    const previousFocus = document.activeElement;
    const release = takeOverComposerCard({ card, anchor, root });
    return () => {
      release();
      if (previousFocus !== null && previousFocus !== void 0 && previousFocus.isConnected === true) {
        try {
          previousFocus.focus({ preventScroll: true });
        } catch {
        }
      }
    };
  }, [occupying, sessionId]);
  (0, import_react.useEffect)(() => {
    if (!occupying || typeof window === "undefined") return void 0;
    const startedAt = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1e3));
    }, 500);
    return () => {
      window.clearInterval(timer);
    };
  }, [occupying, sessionId]);
  if (!occupying) return null;
  const cancel = (event) => {
    event.stopPropagation();
    controller.cancel(sessionId);
  };
  return /* @__PURE__ */ (0, import_react.createElement)(
    "div",
    {
      ref: rootRef,
      className: "dsh-po-busy",
      role: "group",
      tabIndex: -1,
      "aria-label": "正在优化提示词，完成后会自动发送",
      "aria-busy": "true",
      "data-dsh-po-busy": "auto",
      onPointerDown: (event) => {
        event.stopPropagation();
      },
      onMouseDown: (event) => {
        event.stopPropagation();
      },
      onClick: (event) => {
        event.stopPropagation();
      },
      onKeyDown: (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        controller.cancel(sessionId);
      }
    },
    /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-spinner", "aria-hidden": "true" }),
    /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-busy-copy", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-title" }, "正在优化提示词…"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-meta" }, "完成后会自动发送", /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-dot" }, "·"), "已等待 ", elapsed, " 秒")),
    /* @__PURE__ */ (0, import_react.createElement)(
      "button",
      {
        type: "button",
        className: "dsh-po-busy-cancel",
        onClick: cancel,
        title: "取消本次优化，返回编辑",
        "aria-label": "取消优化并返回编辑"
      },
      "取消"
    )
  );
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
  const selectedGroup = resolveSelectedGroup(groups, selectedGroupId);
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
        setLocalFeedback({ tone: "error", text: "保存场景失败：配置被拒绝或版本已变化，请重试。" });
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
        text: selected ? wasCreating ? `已新建场景「${trimmedLabel}」并设为当前场景。` : `已保存场景「${trimmedLabel}」。` : "场景已保存，但设为当前场景失败，请在输入框左侧下拉框手动选择。"
      });
    } catch (error) {
      setLocalFeedback({ tone: "error", text: `保存场景失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setBusy(false);
    }
  }, [busy, canSaveGroup, controller, creating, editingId, form, groups, trimmedDescription, trimmedLabel, trimmedPrompt]);
  const handleDeleteGroup = (0, import_react.useCallback)(async () => {
    if (busy || !writable || creating || activeGroup === void 0) return;
    if (groups.length <= 1) {
      setLocalFeedback({ tone: "error", text: "至少保留一个场景。" });
      return;
    }
    setBusy(true);
    setLocalFeedback(null);
    const nextGroups = groups.filter((group) => group.id !== editingId);
    const target = nextGroups.find((group) => group.id === "general") ?? nextGroups[0];
    try {
      const accepted = await form.set("groupsJson", serializePromptGroups(nextGroups));
      if (!accepted) {
        setLocalFeedback({ tone: "error", text: "删除场景失败：配置被拒绝或版本已变化，请重试。" });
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
      const selectionText = smartMode ? "当前优化模式仍为「智能场景」。" : selectionPreserved ? `当前选中的固定场景仍为「${nextGroups.find((group) => group.id === selectedGroupId)?.label ?? target.label}」。` : `当前场景为「${target.label}」。`;
      setLocalFeedback({
        tone: selectionOk ? "success" : "error",
        text: selectionOk ? `已删除场景「${trimmedLabel}」；${selectionText}` : `已删除场景，但当前场景保存失败，请在输入框左侧下拉框手动选择。`
      });
    } catch (error) {
      setLocalFeedback({ tone: "error", text: `删除场景失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setBusy(false);
    }
  }, [activeGroup, busy, controller, creating, editingId, form, groups, selectedGroupId, trimmedLabel, writable]);
  const handleRestoreGroups = (0, import_react.useCallback)(async () => {
    if (busy || !writable) return;
    if (!confirmReset) {
      setConfirmReset(true);
      setLocalFeedback({ tone: "info", text: "再次点击“确认恢复”将移除自定义场景，并还原内置场景提示词。" });
      return;
    }
    setBusy(true);
    setLocalFeedback(null);
    const defaults = getBuiltinPromptGroups();
    try {
      const accepted = await form.set("groupsJson", serializePromptGroups(defaults));
      if (!accepted) {
        setLocalFeedback({ tone: "error", text: "恢复内置场景失败：配置被拒绝或版本已变化，请重试。" });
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
        text: selectionOk ? "已恢复内置场景，当前优化模式恢复为「智能场景」，编辑区显示「日常问答」。" : "内置场景已恢复，但当前场景保存失败，请在输入框左侧下拉框手动选择。"
      });
    } catch (error) {
      setLocalFeedback({ tone: "error", text: `恢复内置场景失败：${typeof error?.message === "string" ? error.message : "请检查与 DSH Host 的连接。"}` });
    } finally {
      setBusy(false);
    }
  }, [busy, confirmReset, controller, form, writable]);
  return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-card", "data-dsh-po-section": "prompt-groups" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-text" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-title" }, "场景 ", /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, groups.length, " / ", MAX_PROMPT_GROUPS)), /* @__PURE__ */ (0, import_react.createElement)("p", null, "每个场景有一句适用说明和侧重提示词。输入框默认「智能场景」：不用先选，优化器会按主要交付物从场景说明中选最匹配的一个；主动指定一个场景后，只带该场景的提示词，不再判断适用时机。全程只发送一次优化请求。当前场景：", isSmartGroupId(selectedGroup.id) ? "智能场景" : `指定「${selectedGroup.label}」`, "。")), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn", onClick: startCreate, disabled: !writable || busy || groups.length >= MAX_PROMPT_GROUPS, "data-dsh-po-action": "new-group" }, "＋ 新建场景")), /* @__PURE__ */ (0, import_react.createElement)("ul", { className: "dsh-po-scene-guide", "aria-label": "各场景什么时候选" }, groups.map((group) => /* @__PURE__ */ (0, import_react.createElement)("li", { key: group.id }, /* @__PURE__ */ (0, import_react.createElement)("strong", null, group.label), "：", group.description || "未填写说明"))), /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-group-manager" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "编辑场景")), /* @__PURE__ */ (0, import_react.createElement)("select", { id: "dsh-po-group-manager", className: "dsh-po-settings-select", value: creating ? "__new__" : editingId, onChange: handleSelect, disabled: busy || !writable }, creating ? /* @__PURE__ */ (0, import_react.createElement)("option", { value: "__new__" }, "新场景（未保存）") : null, groups.map((group) => /* @__PURE__ */ (0, import_react.createElement)("option", { key: group.id, value: group.id }, group.label, group.id === selectedGroup.id ? "（当前）" : "", builtinIds.has(group.id) ? "" : " · 自定义"))), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-grid" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-field" }, /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-group-label" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "场景名称"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, label.length, " / ", MAX_GROUP_LABEL_CHARS)), /* @__PURE__ */ (0, import_react.createElement)("input", { id: "dsh-po-group-label", className: "dsh-po-settings-input", value: label, onChange: markEdited(setLabel), disabled: busy || !writable, placeholder: "例如：学术写作", "aria-invalid": labelTooLong || duplicateLabel ? "true" : "false", "data-dsh-po-field": "groupLabel" })), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-field" }, /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-group-description" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "什么时候选它（可选）"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, description.length, " / ", MAX_GROUP_DESCRIPTION_CHARS)), /* @__PURE__ */ (0, import_react.createElement)("input", { id: "dsh-po-group-description", className: "dsh-po-settings-input", value: description, onChange: markEdited(setDescription), disabled: busy || !writable, placeholder: "说明什么时候选这个场景", "aria-invalid": descriptionTooLong ? "true" : "false", "data-dsh-po-field": "groupDescription" }))), /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-group-prompt" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "场景提示词"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, prompt.length, " / ", MAX_GROUP_PROMPT_CHARS)), /* @__PURE__ */ (0, import_react.createElement)("textarea", { id: "dsh-po-group-prompt", className: "dsh-po-settings-textarea is-compact", value: prompt, onChange: markEdited(setPrompt), disabled: busy || !writable, spellCheck: false, placeholder: "描述该场景关注的信息、输出标准与不要过度扩写的边界", "aria-invalid": promptTooLong ? "true" : "false", "data-dsh-po-field": "groupPrompt" }), labelTooLong ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "场景名称不能超过 ", MAX_GROUP_LABEL_CHARS, " 个字符。") : null, duplicateLabel ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "已有同名场景，请换一个名称。") : null, descriptionTooLong ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "场景说明不能超过 ", MAX_GROUP_DESCRIPTION_CHARS, " 个字符。") : null, promptTooLong ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "场景提示词不能超过 ", MAX_GROUP_PROMPT_CHARS, " 个字符。") : null, !creating && groups.length <= 1 ? /* @__PURE__ */ (0, import_react.createElement)("p", { className: "dsh-po-settings-placeholder" }, "至少保留一个场景。") : null, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-actions" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-dirty" }, creating ? "正在新建场景（未保存）" : changedFromActive ? "有未保存的场景更改" : "场景已同步"), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-buttons" }, creating ? /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn", onClick: () => {
    const fallback = groups.find((group) => group.id === editingId) ?? groups.find((group) => group.id === "general") ?? groups[0];
    if (fallback) {
      applyGroup(fallback);
      setCreating(false);
      setDirty(false);
      setLocalFeedback(null);
    }
  }, disabled: busy, "data-dsh-po-action": "cancel-new-group" }, "取消新建") : /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn is-danger", onClick: () => {
    void handleDeleteGroup();
  }, disabled: !writable || busy || groups.length <= 1, "data-dsh-po-action": "delete-group" }, "删除场景"), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: `dsh-po-settings-btn${confirmReset ? " is-danger" : ""}`, onClick: () => {
    void handleRestoreGroups();
  }, disabled: !writable || busy, "data-dsh-po-action": "restore-groups" }, confirmReset ? "确认恢复内置" : "恢复内置场景"), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn is-primary", onClick: () => {
    void handleSaveGroup();
  }, disabled: !canSaveGroup, "aria-busy": busy ? "true" : "false", "data-dsh-po-action": "save-group" }, busy ? "保存中…" : creating ? "创建场景" : "保存场景")), localFeedback !== null ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: localFeedback.tone === "error" ? "alert" : "status", className: `dsh-po-settings-feedback is-${localFeedback.tone}`, "data-dsh-po-group-feedback": localFeedback.tone }, localFeedback.text) : null));
}
function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot(form);
  const ready = config.status === "ready" && config.value !== void 0;
  const acceptedPrompt = ready ? normalizeSystemPrompt(config.value.systemPrompt) : DEFAULT_SYSTEM_PROMPT;
  const acceptedAuto = ready && config.value.optimizeBeforeSend === true;
  const writable = ready && config.writable === true;
  const [draft, setDraft] = (0, import_react.useState)(acceptedPrompt);
  const [dirtyState, setDirtyState] = (0, import_react.useState)(false);
  const [saving, setSaving] = (0, import_react.useState)(false);
  const [pendingAuto, setPendingAuto] = (0, import_react.useState)(false);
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
      setFeedback({ tone: "success", text: acceptedAuto ? "已关闭自动优化：按 Enter 会直接发送原话，不再自动优化。" : "已开启自动优化：发送时先优化，并自动发送优化后的内容；手动点 ✦ 仍只回填。" });
    } catch (error) {
      setFeedback({ tone: "error", text: typeof error?.message === "string" ? error.message : "自动优化开关保存失败。" });
    } finally {
      setPendingAuto(false);
    }
  }, [acceptedAuto, controller, pendingAuto, writable]);
  if (config.status === "loading") {
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, /* @__PURE__ */ (0, import_react.createElement)("p", { className: "dsh-po-settings-placeholder" }, "正在读取提示词优化插件配置…"));
  }
  if (!ready) {
    return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "无法读取提示词优化插件配置：请确认插件 Host 半边已启用，并刷新页面后重试。"));
  }
  return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, /* @__PURE__ */ (0, import_react.createElement)("div", null, /* @__PURE__ */ (0, import_react.createElement)("h3", null, "提示词优化"), /* @__PURE__ */ (0, import_react.createElement)("p", null, "目标是让 AI 补全必要逻辑后仍准确执行，而不是把提示词写得更长。优化先保留清楚的意图与事实，只补完成原目标所需的逻辑，不编造未知信息、不新增范围；场景和通用标准修改后点“保存”生效，下面的开关立即生效。")), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-card", "data-dsh-po-section": "behavior" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-text" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-row-title" }, "自动优化"), /* @__PURE__ */ (0, import_react.createElement)("p", null, acceptedAuto ? "已开启：按 Enter 发送时先自动优化，再发送优化后的内容。手动点 ✦ 仍只回填、不自动发送。" : "已关闭：按 Enter 直接发送原话，不会自动优化；点 ✦ 仍可手动优化并回填。")), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", role: "switch", "aria-checked": acceptedAuto, "aria-label": "自动优化", className: `dsh-po-auto dsh-po-settings-switch${acceptedAuto ? " is-on" : ""}`, onClick: () => {
    void handleAuto();
  }, disabled: !writable || pendingAuto, "data-dsh-po-action": "settings-auto" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-auto-track", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-auto-thumb" })), /* @__PURE__ */ (0, import_react.createElement)("span", null, pendingAuto ? "保存中…" : acceptedAuto ? "已开启" : "已关闭")))), /* @__PURE__ */ (0, import_react.createElement)(PromptGroupsManager, { controller, form, config, writable }), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-card", "data-dsh-po-section": "standard" }, /* @__PURE__ */ (0, import_react.createElement)("label", { className: "dsh-po-settings-label", htmlFor: "dsh-po-system-prompt" }, /* @__PURE__ */ (0, import_react.createElement)("span", null, "通用提示词标准（所有场景共用）"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-count" }, draft.length, " / ", MAX_SYSTEM_PROMPT_CHARS)), /* @__PURE__ */ (0, import_react.createElement)("p", null, "这是所有场景共用的基础提示词：先保留清楚的意图，再补齐必要逻辑，分清事实与假设，不扣留交付，只输出纯文本。智能场景时会把每个场景的适用说明和提示词交给模型，由同一次优化选出最匹配的一个；指定场景时只附带该场景的提示词，仍只调用一次模型。"), /* @__PURE__ */ (0, import_react.createElement)("textarea", { id: "dsh-po-system-prompt", className: "dsh-po-settings-textarea", value: draft, onChange: handleDraft, disabled: !writable || saving, spellCheck: false, "aria-invalid": invalid || tooLong ? "true" : "false", "aria-describedby": "dsh-po-system-prompt-help", "data-dsh-po-field": "systemPrompt" }), /* @__PURE__ */ (0, import_react.createElement)("p", { id: "dsh-po-system-prompt-help" }, "修改不会影响各场景已保存的提示词；保存后仅用于后续新请求。不要删除“只输出可直接使用的纯文本正文”等输出约束，除非你确实想改变输出行为。"), invalid ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "通用提示词标准不能为空；可以填写自己的规则，或点击“恢复默认”。") : null, tooLong ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: "alert", className: "dsh-po-settings-feedback is-error" }, "通用提示词标准不能超过 ", MAX_SYSTEM_PROMPT_CHARS, " 个字符。") : null), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-actions" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-settings-dirty" }, changed ? "有未保存的通用标准更改" : "通用标准已同步"), /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-settings-buttons" }, /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn", onClick: () => {
    void handleReset();
  }, disabled: !canReset, title: "把通用提示词标准恢复为插件内置默认内容", "data-dsh-po-action": "reset-prompt" }, "恢复默认"), /* @__PURE__ */ (0, import_react.createElement)("button", { type: "button", className: "dsh-po-settings-btn is-primary", onClick: () => {
    void handleSave();
  }, disabled: !canSave, "aria-busy": saving ? "true" : "false", "data-dsh-po-action": "save-prompt" }, saving ? "保存中…" : "保存")), feedback !== null ? /* @__PURE__ */ (0, import_react.createElement)("p", { role: feedback.tone === "error" ? "alert" : "status", className: `dsh-po-settings-feedback is-${feedback.tone}`, "data-dsh-po-feedback": feedback.tone }, feedback.text) : null));
}

// src/client/styles.js
var CSS = "/* All rules are scoped under dsh-po-* and consume DSH theme tokens with light/dark-safe fallbacks. */\n.dsh-po-toolbar{display:inline-flex;align-items:center;gap:2px;flex:none;min-width:0}\n.dsh-po-action,.dsh-po-auto{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;line-height:20px;font-weight:500;height:28px;padding:0 8px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease}.dsh-po-action:focus-visible,.dsh-po-auto:focus-visible,.dsh-po-group:focus-visible,.dsh-po-settings button:focus-visible,.dsh-po-settings textarea:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}\n@media (hover:hover){.dsh-po-action:not(:disabled):hover,.dsh-po-auto:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}}.dsh-po-action:disabled,.dsh-po-auto:disabled,.dsh-po-settings button:disabled{opacity:.45;cursor:not-allowed}.dsh-po-action svg,.dsh-po-auto svg{display:block;flex:none}\n.dsh-po-auto-track{position:relative;display:inline-block;flex:none;width:24px;height:14px;border-radius:999px;background:var(--dsw-alias-border-l3,rgba(127,127,127,.38));transition:background .16s ease}\n.dsh-po-auto-thumb{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.22);transition:transform .16s ease}\n.dsh-po-auto.is-on{color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-auto.is-on .dsh-po-auto-track{background:var(--dsw-alias-state-business-primary,#4d6bfe)}\n.dsh-po-auto.is-on .dsh-po-auto-thumb{transform:translateX(10px)}\n.dsh-po-toolbar-error{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none;border-radius:50%;background:var(--dsw-alias-state-error-primary,#dc2626);color:#fff;font-size:11px;font-weight:700;line-height:16px}\n.dsh-po-spinner{display:inline-block;flex:none;width:13px;height:13px;box-sizing:border-box;border:1.8px solid currentColor;border-right-color:transparent;border-radius:50%;animation:dsh-po-spin .8s linear infinite;vertical-align:-2px}\n@keyframes dsh-po-spin{to{transform:rotate(360deg)}}\n@media (prefers-reduced-motion:reduce){.dsh-po-spinner{animation-duration:1.8s}.dsh-po-auto-track,.dsh-po-auto-thumb,.dsh-po-action,.dsh-po-auto{transition:none}}\n.dsh-po-settings-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 11px;border-radius:8px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:var(--dsw-alias-bg-layer-1,transparent);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer;transition:background .15s ease,border-color .15s ease,opacity .15s ease}\n.dsh-po-settings-btn.is-primary{border-color:transparent;background:var(--dsw-alias-state-business-primary,#4d6bfe);color:#fff}\n@media (hover:hover){.dsh-po-settings-btn:not(:disabled):not(.is-primary):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15))}.dsh-po-settings-btn.is-primary:not(:disabled):hover{filter:brightness(1.08)}}\n\n@media (hover:hover){}\n.dsh-po-settings{display:flex;flex-direction:column;gap:14px;width:100%;max-width:760px;color:var(--dsw-alias-label-primary,inherit);font-size:13px;line-height:20px}\n.dsh-po-settings h3{margin:0;font-size:15px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-settings p{margin:0;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary,#6b7280)}\n.dsh-po-settings-card{display:flex;flex-direction:column;gap:8px;padding:12px;border:0.5px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24));border-radius:var(--dsw-radius-lg,12px);background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.045))}\n.dsh-po-settings-row{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}\n.dsh-po-settings-row-text{display:flex;flex-direction:column;gap:2px;min-width:0}\n.dsh-po-settings-row-title{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-settings-switch{flex:none;height:30px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:var(--dsw-alias-bg-base,transparent);padding:0 10px}\n.dsh-po-settings-label{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-settings-count{font-size:11.5px;font-weight:400;color:var(--dsw-alias-label-tertiary,#8b8f98);font-variant-numeric:tabular-nums}\n.dsh-po-settings-textarea{box-sizing:border-box;display:block;width:100%;min-height:280px;resize:vertical;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-base,#16161a);color:var(--dsw-alias-label-primary,inherit);font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12.5px;line-height:1.65;outline:none;tab-size:2}\n.dsh-po-settings-textarea:focus{border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}\n.dsh-po-settings-textarea:disabled{opacity:.65;cursor:not-allowed}\n.dsh-po-settings-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}\n.dsh-po-settings-buttons{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.dsh-po-settings-dirty{font-size:12px;color:var(--dsw-alias-label-tertiary,#8b8f98)}\n.dsh-po-settings-feedback{flex:1 1 100%;min-height:0;font-size:12px;line-height:18px;overflow-wrap:anywhere}\n.dsh-po-settings-feedback.is-success{color:var(--dsw-alias-state-success-primary,#16a34a)}\n.dsh-po-settings-feedback.is-error{color:var(--dsw-alias-state-error-primary,#dc2626)}\n.dsh-po-settings-feedback.is-info{color:var(--dsw-alias-label-secondary,#6b7280)}\n.dsh-po-settings-placeholder{font-size:12.5px;color:var(--dsw-alias-label-secondary,#6b7280)}\n.dsh-po-action{width:28px;height:28px;padding:0;flex:none}\n.dsh-po-group{appearance:auto;-webkit-appearance:auto;box-sizing:border-box;flex:none;max-width:120px;height:28px;margin:0;padding:0 2px;border:0;border-radius:7px;background-color:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;font-weight:500;line-height:20px;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease;color-scheme:inherit}\n.dsh-po-group:disabled{opacity:.45;cursor:not-allowed}\n@media (hover:hover){.dsh-po-group:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}}\n.dsh-po-group option,.dsh-po-settings-select option{background-color:var(--dsw-alias-bg-base,#1f1f24);color:var(--dsw-alias-label-primary,#eee)}\n.dsh-po-settings-select{box-sizing:border-box;height:32px;min-width:0;padding:0 9px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:8px;background-color:var(--dsw-alias-bg-base,#16161a);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12.5px;line-height:20px;outline:none;cursor:pointer;color-scheme:inherit}\n.dsh-po-settings-select:focus-visible,.dsh-po-settings-input:focus-visible{border-color:var(--dsw-alias-state-business-primary,#4d6bfe);outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:1px}\n.dsh-po-settings-select:disabled,.dsh-po-settings-input:disabled{opacity:.6;cursor:not-allowed}\n.dsh-po-settings-input{box-sizing:border-box;display:block;width:100%;height:32px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:8px;background:var(--dsw-alias-bg-base,#16161a);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12.5px;line-height:20px;outline:none}\n.dsh-po-settings-input::placeholder,.dsh-po-settings-textarea::placeholder{color:var(--dsw-alias-label-tertiary,#8b8f98);opacity:.8}\n.dsh-po-settings-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:10px}\n.dsh-po-settings-field{display:flex;flex-direction:column;gap:5px;min-width:0}\n.dsh-po-settings-textarea.is-compact{min-height:150px;font-family:inherit;font-size:12.5px;line-height:1.65}\n.dsh-po-settings-row .dsh-po-settings-btn{flex:none}\n.dsh-po-settings-btn.is-danger{color:var(--dsw-alias-state-error-primary,#dc2626);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 35%,transparent)}\n@media (hover:hover){.dsh-po-settings-btn.is-danger:not(:disabled):hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 10%,transparent)}}\n@media (max-width:640px){.dsh-po-settings-row{flex-wrap:wrap}.dsh-po-settings-grid{grid-template-columns:minmax(0,1fr)}}\n\n.dsh-po-toolbar-auto{padding:0 6px;flex:none}\n.dsh-po-scene-guide{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:4px 16px;margin:8px 0 12px;padding:0;list-style:none;color:var(--dsw-alias-label-secondary,#6b7280);font-size:12px;line-height:1.5}\n.dsh-po-scene-guide strong{color:var(--dsw-alias-label-primary,#111827);font-weight:600}\n\n.dsh-po-action.is-retry{color:var(--dsw-alias-state-error-primary,#dc2626)}\n\n/* Automatic-send wait: the overlay lives inside [data-composer-card] and takes over its whole surface. */\n.dsh-po-lock-anchor{position:absolute;inset:0;height:auto;pointer-events:auto;z-index:30}\n.dsh-po-busy{position:absolute;inset:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:12px;min-width:0;padding:18px 22px;border-radius:var(--dsw-radius-panel,16px);background:var(--dsw-specific-input-major,#1c1c20);color:var(--dsw-alias-label-primary,inherit);cursor:progress;outline:none}\n.dsh-po-busy:focus-visible{box-shadow:inset 0 0 0 2px var(--dsw-alias-state-business-primary,#4d6bfe)}\n.dsh-po-busy-spinner{display:inline-block;flex:none;width:20px;height:20px;box-sizing:border-box;border:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 24%,transparent);border-top-color:var(--dsw-alias-state-business-primary,#4d6bfe);border-right-color:var(--dsw-alias-state-business-primary,#4d6bfe);border-radius:50%;color:var(--dsw-alias-state-business-primary,#4d6bfe);animation:dsh-po-spin .8s linear infinite}\n.dsh-po-busy-copy{display:flex;flex-direction:column;gap:2px;min-width:0;line-height:18px}\n.dsh-po-busy-title{font-size:13.5px;font-weight:600;color:var(--dsw-alias-label-primary,inherit);white-space:nowrap}\n.dsh-po-busy-meta{display:flex;align-items:center;gap:6px;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary,#8b8f98);white-space:nowrap;font-variant-numeric:tabular-nums}\n.dsh-po-busy-dot{opacity:.65}\n.dsh-po-busy-cancel{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:none;height:30px;padding:0 14px;margin-left:4px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12.5px;font-weight:500;line-height:20px;cursor:pointer;transition:background .15s ease,color .15s ease,border-color .15s ease}\n.dsh-po-busy-cancel:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}\n.dsh-po-busy-cancel:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}\n.dsh-po-busy-cancel:disabled{opacity:.45;cursor:not-allowed}\n@media (max-width:560px){.dsh-po-busy{gap:8px 10px;padding:14px 16px;flex-wrap:wrap}.dsh-po-busy-copy{flex:1 1 170px}.dsh-po-busy-cancel{height:28px;padding:0 12px}}\n@media (prefers-reduced-motion:reduce){.dsh-po-busy-spinner{animation-duration:2.4s}.dsh-po-busy-cancel{transition:none}}\n";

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
  const BusyOverlayEntry = (props) => (0, import_react2.createElement)(PromptOptimizeBusyOverlay, { ...props, controller });
  const SettingsEntry = (props) => (0, import_react2.createElement)(PromptOptimizerSettings, { ...props, controller, form });
  ctx.slots.inject("conversation.input.right", () => ctx.slots.register({
    name: "conversation.input.right",
    id: "prompt-optimizer",
    order: 20
  }, ToolbarEntry));
  ctx.slots.inject("conversation.input.overlay", () => ctx.slots.register({
    name: "conversation.input.overlay",
    id: "prompt-optimizer-busy",
    order: 20
  }, BusyOverlayEntry));
  ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
    name: "plugins.bundle.config",
    key: SETTINGS_ENTRY_ID
  }, SettingsEntry));
}

    })(module, exports, require);
    return module.exports;
  },
});
