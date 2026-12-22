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
var import_react3 = require("react");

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
var MAX_GROUP_TRIGGERS_CHARS = 360;
var MAX_GROUP_PROMPT_CHARS = 8e3;
var SMART_PROMPT_FILENAME = "smart_default.md";
var INPUT_SECTION_HEADING = "## 待优化原文";
var INPUT_SECTION_TEMPLATE = INPUT_SECTION_HEADING + "\n\n{{input}}";
var BUILTIN_SCENE_IDS = Object.freeze(["dev"]);
function isGroupEnabled(group) {
  return group?.enabled !== false;
}
var TEMPLATE_PLACEHOLDER = /\{\{([A-Za-z][A-Za-z0-9]*)\}\}/gu;
var LEGACY_INJECTION_HEADING_LINE = /^##[ \t]+待优化(?:正文|原文)[ \t]*$/u;
function normalizePromptAsset(raw) {
  return String(raw ?? "").replace(/^\uFEFF/u, "").replace(/\r\n?/g, "\n").trim();
}
function cleanTemplateSection(raw) {
  return String(raw).split("\n").map((line) => line.replace(/[ \t]+$/u, "")).join("\n").trim();
}
function compileSmartRules(filename, raw) {
  const normalized = cleanTemplateSection(normalizePromptAsset(raw));
  if (normalized === "") throw new Error(filename + ": smart prompt is empty");
  if (normalized.split("\n").some((line) => LEGACY_INJECTION_HEADING_LINE.test(line.trim()))) {
    throw new Error(filename + ': remove the editable input section; "' + INPUT_SECTION_HEADING + '" is appended automatically by code');
  }
  const found = [...normalized.matchAll(TEMPLATE_PLACEHOLDER)].map((match) => match[1]);
  for (const key of found) if (key !== "scenes") throw new Error(filename + " system: unknown placeholder {{" + key + "}}");
  if (!found.includes("scenes")) throw new Error(filename + " system: missing required placeholder {{scenes}}");
  return normalized;
}
function stripLegacyInputSection(raw) {
  const lines = cleanTemplateSection(raw).split("\n");
  const index = lines.findIndex((line) => LEGACY_INJECTION_HEADING_LINE.test(line.trim()));
  return index < 0 ? cleanTemplateSection(raw) : cleanTemplateSection(lines.slice(0, index).join("\n"));
}
function renderTemplate(filename, section, source, values) {
  return source.replace(TEMPLATE_PLACEHOLDER, (match, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(filename + " " + section + ": no value for placeholder {{" + key + "}}");
    return String(values[key]);
  });
}
function headingLevelOf(line) {
  const match = String(line ?? "").match(/^(#{1,6})[ \t]+/u);
  return match === null ? 0 : match[1].length;
}
function extractSceneBlock(systemTemplate) {
  const lines = String(systemTemplate ?? "").split("\n");
  const placeholderIndex = lines.findIndex((line) => line.includes("{{scenes}}"));
  if (placeholderIndex < 0) return "";
  let sceneHeading = -1;
  for (let index = placeholderIndex; index >= 0; index -= 1) {
    if (headingLevelOf(lines[index]) > 0) {
      sceneHeading = index;
      break;
    }
  }
  if (sceneHeading < 0) return "";
  let blockEnd = lines.length;
  for (let index = placeholderIndex + 1; index < lines.length; index += 1) {
    if (headingLevelOf(lines[index]) > 0) {
      blockEnd = index;
      break;
    }
  }
  return lines.slice(sceneHeading, blockEnd).join("\n").trim();
}
function parseFrontMatterScalar(raw) {
  const value = String(raw ?? "").trim();
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    const parsed = JSON.parse(value);
    if (typeof parsed === "string") return parsed;
  }
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) return value.slice(1, -1).replace(/''/gu, "'");
  return value;
}
var SCENE_FRONT_MATTER_KEYS = Object.freeze(["id", "label", "description"]);
function parseScenePromptFile(id, raw) {
  const filename = id + "_default.md";
  const normalized = normalizePromptAsset(raw);
  if (normalized === "") throw new Error(filename + ": scene file is empty or missing");
  const lines = normalized.split("\n");
  if (lines[0] !== "---") throw new Error(filename + ": expected YAML front matter starting with --- on line 1");
  let closing = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index] === "---") {
      closing = index;
      break;
    }
  }
  if (closing < 0) throw new Error(filename + ": front matter is missing its closing --- line");
  const prompt = lines.slice(closing + 1).join("\n").trim();
  if (prompt === "") throw new Error(filename + ": scene prompt body after front matter is empty");
  const meta = {};
  let listKey = null;
  for (let index = 1; index < closing; index += 1) {
    const line = lines[index];
    if (line.trim() === "") continue;
    const item = line.match(/^[ \t]+-[ \t]+(.*)$/u);
    if (item) {
      if (listKey !== "triggers") throw new Error(filename + ": list item on line " + (index + 1) + " is only allowed under triggers");
      const value2 = parseFrontMatterScalar(item[1]);
      if (value2 === "") throw new Error(filename + ": trigger on line " + (index + 1) + " is empty");
      meta.triggers.push(value2);
      continue;
    }
    if (/^[ \t]/u.test(line)) throw new Error(filename + ": unexpected indentation on line " + (index + 1));
    listKey = null;
    const field = line.match(/^([a-z][a-z0-9]*):(?:[ \t]+(.*))?$/u);
    if (!field) throw new Error(filename + ": expected a key: value entry on line " + (index + 1));
    const key = field[1];
    const value = (field[2] ?? "").trim();
    if (Object.hasOwn(meta, key)) throw new Error(filename + ": duplicate field " + key);
    if (key === "triggers") {
      if (value !== "") throw new Error(filename + ": triggers must be a YAML block list (put each - item on its own indented line)");
      meta.triggers = [];
      listKey = "triggers";
      continue;
    }
    if (!SCENE_FRONT_MATTER_KEYS.includes(key)) throw new Error(filename + ": unknown front matter field " + key);
    meta[key] = parseFrontMatterScalar(value);
  }
  if (!Object.hasOwn(meta, "id") || meta.id === "") throw new Error(filename + ": front matter field id is required");
  if (meta.id !== id) throw new Error(filename + ': front matter id "' + meta.id + '" must match filename code "' + id + '"');
  if (!Object.hasOwn(meta, "label") || meta.label.trim() === "") throw new Error(filename + ": front matter field label is required");
  if (!Object.hasOwn(meta, "description")) throw new Error(filename + ": front matter field description is required (use an empty value if optional)");
  if (!Array.isArray(meta.triggers)) throw new Error(filename + ": front matter field triggers is required");
  const label = meta.label.trim();
  const description = meta.description.trim();
  if (lines[closing + 1] !== void 0 && lines[closing + 1].trim() !== "") throw new Error(filename + ": leave one blank line between front matter and the scene heading");
  if (prompt.split("\n")[0] !== "## " + label) throw new Error(filename + ': scene prompt must start with its heading "## ' + label + '" matching label');
  return { id, label, description, triggers: meta.triggers, prompt };
}
function createPromptKit({ smartDefault, sceneFiles } = {}) {
  const smartRules = compileSmartRules(SMART_PROMPT_FILENAME, smartDefault);
  const scenes = [];
  for (const id of BUILTIN_SCENE_IDS) {
    const filename = id + "_default.md";
    let scene;
    try {
      scene = parseScenePromptFile(id, sceneFiles?.[id]);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith(filename + ":")) throw error;
      throw new Error(filename + ": " + (error?.message || "invalid scene file"));
    }
    if (scene.label.length > MAX_GROUP_LABEL_CHARS) throw new Error(filename + ": label exceeds " + MAX_GROUP_LABEL_CHARS + " characters");
    if (scene.description.length > MAX_GROUP_DESCRIPTION_CHARS) throw new Error(filename + ": description exceeds " + MAX_GROUP_DESCRIPTION_CHARS + " characters");
    if (scene.prompt.length > MAX_GROUP_PROMPT_CHARS) throw new Error(filename + ": prompt exceeds " + MAX_GROUP_PROMPT_CHARS + " characters");
    const triggers = normalizeConditionList(scene.triggers, Number.MAX_SAFE_INTEGER);
    if (triggers.length === 0) throw new Error(filename + ": triggers must contain at least one list item");
    if (triggers.join("\n").length > MAX_GROUP_TRIGGERS_CHARS) throw new Error(filename + ": triggers exceed " + MAX_GROUP_TRIGGERS_CHARS + " characters in total");
    if (triggers.length !== scene.triggers.length) throw new Error(filename + ": triggers must not be empty");
    scenes.push(Object.freeze({ id, label: scene.label, description: scene.description, triggers: Object.freeze(triggers), prompt: scene.prompt, enabled: true }));
  }
  const templates2 = Object.freeze({ system: smartRules, user: INPUT_SECTION_TEMPLATE });
  const defaultSceneBlock = extractSceneBlock(smartRules);
  const DEFAULT_SMART_PROMPT2 = smartRules;
  const DEFAULT_PROMPT_GROUPS2 = Object.freeze(scenes);
  const DEFAULT_PROMPT_GROUPS_JSON2 = JSON.stringify(DEFAULT_PROMPT_GROUPS2);
  function isSmartGroupId2(value) {
    return value === SMART_GROUP_ID;
  }
  function serializePromptGroups2(groups) {
    const json = JSON.stringify(groups);
    return json === DEFAULT_PROMPT_GROUPS_JSON2 ? "" : json;
  }
  function copyGroup(group) {
    return { ...group, ...Array.isArray(group.triggers) ? { triggers: [...group.triggers] } : {} };
  }
  function getBuiltinPromptGroups2() {
    return DEFAULT_PROMPT_GROUPS2.map(copyGroup);
  }
  function normalizeSystemPrompt2(raw) {
    return String(raw ?? "").replace(/^\uFEFF/u, "").trim();
  }
  function resolveSmartPrompt2(raw) {
    const normalized = normalizeSystemPrompt2(raw);
    if (normalized === "") return DEFAULT_SMART_PROMPT2;
    const rules = stripLegacyInputSection(normalized);
    return rules === "" ? DEFAULT_SMART_PROMPT2 : rules;
  }
  function normalizeConditionList(value, maxChars) {
    const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(/\r?\n/u) : [];
    const result = [];
    let used = 0;
    for (const item of items) {
      if (typeof item !== "string") continue;
      const line = item.replace(/\s+/gu, " ").trim();
      if (line === "") continue;
      const separator = result.length === 0 ? 0 : 1;
      const remaining = maxChars - used - separator;
      if (remaining <= 0) break;
      const bounded = line.slice(0, remaining);
      result.push(bounded);
      used += separator + bounded.length;
    }
    return result;
  }
  function parsePromptGroups2(raw) {
    let value = raw;
    if (typeof raw === "string") {
      try {
        value = JSON.parse(raw);
      } catch {
        return getBuiltinPromptGroups2();
      }
    }
    if (!Array.isArray(value)) return getBuiltinPromptGroups2();
    const parsed = [];
    const seen = /* @__PURE__ */ new Set();
    for (const item of value) {
      if (item === null || typeof item !== "object") continue;
      const id = typeof item.id === "string" ? item.id.trim() : "";
      const label = typeof item.label === "string" ? item.label.trim() : "";
      const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
      const description = typeof item.description === "string" ? item.description.trim().slice(0, MAX_GROUP_DESCRIPTION_CHARS) : "";
      if (id === "" || label === "" || prompt === "" || seen.has(id) || isSmartGroupId2(id)) continue;
      if (id.length > 80 || label.length > MAX_GROUP_LABEL_CHARS || prompt.length > MAX_GROUP_PROMPT_CHARS) continue;
      let triggers = normalizeConditionList(item.triggers, MAX_GROUP_TRIGGERS_CHARS);
      if (triggers.length === 0 && description !== "") triggers = [description];
      seen.add(id);
      parsed.push({ id, label, description, triggers, prompt, enabled: item.enabled !== false });
      if (parsed.length >= MAX_PROMPT_GROUPS) break;
    }
    return parsed.length === 0 ? getBuiltinPromptGroups2() : parsed;
  }
  function enabledPromptGroups2(groupsOrRaw) {
    const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups2(groupsOrRaw);
    return groups.filter(isGroupEnabled);
  }
  function findPromptGroup2(groupsOrRaw, preferredId) {
    const groups = enabledPromptGroups2(groupsOrRaw);
    return groups.find((group) => group.id === preferredId) ?? groups[0];
  }
  function resolveGroupSelection2(groupsOrRaw, selectedGroupId) {
    if (typeof selectedGroupId !== "string" || selectedGroupId === "" || isSmartGroupId2(selectedGroupId)) return SMART_GROUP_ID;
    const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups2(groupsOrRaw);
    const requested = groups.find((group) => group.id === selectedGroupId);
    if (requested !== void 0) return isGroupEnabled(requested) ? requested.id : SMART_GROUP_ID;
    return groups.find(isGroupEnabled)?.id ?? SMART_GROUP_ID;
  }
  function resolveSelectedGroup2(groups, selectedGroupId) {
    const id = resolveGroupSelection2(groups, selectedGroupId);
    if (isSmartGroupId2(id)) return { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL };
    return findPromptGroup2(groups, id);
  }
  function sceneParts(group) {
    const normalized = String(group.prompt ?? "").replace(/\r\n?/g, "\n").trim();
    const lines = normalized.split("\n");
    const heading = lines[0]?.match(/^#{1,6}[ \t]+(.+?)[ \t]*$/u);
    if (heading !== null && heading !== void 0) {
      return { heading: lines[0].trimEnd(), body: lines.slice(1).join("\n").trim() };
    }
    return { heading: "## " + String(group.label ?? "").trim(), body: normalized };
  }
  function demoteHeading(line, level) {
    const match = String(line ?? "").match(/^#{1,6}[ \t]+(.+?)[ \t]*$/u);
    return match === null ? String(line ?? "") : "#".repeat(level) + " " + match[1];
  }
  function smartSceneProfile(group) {
    const { heading, body } = sceneParts(group);
    const triggers = normalizeConditionList(group.triggers, MAX_GROUP_TRIGGERS_CHARS);
    const legacy = triggers.length === 0 ? String(group.description ?? "").trim() : "";
    const triggerLines = triggers.length > 0 ? triggers : legacy === "" ? [] : [legacy];
    const nested = body.split("\n").map((line) => {
      const match = line.match(/^(#{1,6})[ \t]+/u);
      return match !== null && match[1].length <= 3 ? demoteHeading(line, 4) : line;
    }).join("\n");
    const profile = [demoteHeading(heading, 3), ""];
    if (triggerLines.length > 0) profile.push("触发条件：", ...triggerLines.map((line) => "- " + line), "");
    profile.push("侧重点：", "", nested);
    return profile.join("\n");
  }
  function buildOptimizationSystemPrompt2({ smartPrompt, groups, groupId } = {}) {
    const effectivePrompt = resolveSmartPrompt2(smartPrompt);
    const allGroups = Array.isArray(groups) ? groups : parsePromptGroups2(groups);
    const list = enabledPromptGroups2(allGroups);
    const concreteScene = typeof groupId === "string" && groupId !== "" && !isSmartGroupId2(groupId);
    const selectedId = concreteScene ? resolveGroupSelection2(allGroups, groupId) : SMART_GROUP_ID;
    const picked = isSmartGroupId2(selectedId) ? void 0 : list.find((group) => group.id === selectedId);
    const focused = isSmartGroupId2(selectedId) ? list : picked === void 0 ? [] : [picked];
    let systemSource = effectivePrompt;
    if (!systemSource.includes("{{scenes}}")) {
      if (focused.length === 0 || defaultSceneBlock === "") return systemSource;
      systemSource += "\n\n" + defaultSceneBlock;
    }
    const sceneProfiles = focused.map(smartSceneProfile).join("\n\n");
    const rendered = renderTemplate(SMART_PROMPT_FILENAME, "system", systemSource, { scenes: sceneProfiles });
    return sceneProfiles === "" ? rendered.replace(/\n{3,}/gu, "\n\n").trim() : rendered;
  }
  function buildOptimizationUserPrompt2(inputText) {
    return INPUT_SECTION_HEADING + "\n\n" + String(inputText ?? "");
  }
  return Object.freeze({
    DEFAULT_SMART_PROMPT: DEFAULT_SMART_PROMPT2,
    DEFAULT_PROMPT_GROUPS: DEFAULT_PROMPT_GROUPS2,
    DEFAULT_PROMPT_GROUPS_JSON: DEFAULT_PROMPT_GROUPS_JSON2,
    isSmartGroupId: isSmartGroupId2,
    serializePromptGroups: serializePromptGroups2,
    getBuiltinPromptGroups: getBuiltinPromptGroups2,
    normalizeSystemPrompt: normalizeSystemPrompt2,
    resolveSmartPrompt: resolveSmartPrompt2,
    parsePromptGroups: parsePromptGroups2,
    enabledPromptGroups: enabledPromptGroups2,
    findPromptGroup: findPromptGroup2,
    resolveGroupSelection: resolveGroupSelection2,
    resolveSelectedGroup: resolveSelectedGroup2,
    buildOptimizationSystemPrompt: buildOptimizationSystemPrompt2,
    buildOptimizationUserPrompt: buildOptimizationUserPrompt2,
    templates: templates2
  });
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
async function requestOptimization({ sessionId, text, groupId, mode }, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new PromptOptimizerClientError("NETWORK", "无法发起请求，原文未改动。");
  }
  const runMode = mode === "auto" ? "auto" : "manual";
  let response;
  try {
    response = await fetchFn(`${API_PREFIX}/optimize`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-dsh-prompt-optimizer-client": "1" },
      body: JSON.stringify({ sessionId, text, groupId, mode: runMode }),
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

// src/shared/expert-prompt.js
var MAX_EXPERT_PROMPT_CHARS = 64e3;
function normalizeExpertPrompt(raw) {
  return String(raw ?? "").replace(/^\uFEFF/u, "").replace(/\r\n?/g, "\n").trim();
}

// prompt/smart_default.md
var smart_default_default = "## Role（角色）\n你是老板的文字秘书。老板把一段准备发出的草稿交给你，你领会他想达成什么，在保持原意的前提下改成可直接发送的文本。你不执行任务。\n\n## Instructions（指令）\n先听懂老板要什么，再决定改什么。\n\n- 要对方动手做事：写成明确请求，补到可直接着手、能验收。必须包含：做什么或产出什么、关键限制、交付物、完成或验收标准；缺哪项补哪项。原文以陈述句提出页面、功能要求，并说“按你推荐的来／我睡觉了”等授权时，改写成“请按以下要求实现／完成……”，不要只复述要求。只改通顺、删字或改错别字不算完成。\n- 要答案或判断：问清对象、范围和期望。统计、计算、分析类即使只有主题词，也按分析任务补：输入或数据、方法或依据、要交付的结果、判定标准；交付分析结果，不默认写成程序、工具或代码，除非原文明确要代码或实现。\n- 要对方知道某事：给可发送正文，保留语气和关系。\n- 表达不满或请求改进：保留不满点和请求改进的动作，简短理顺；不要求对方先分析原因、说明思路或出稿确认。\n- 短回复、命令、纯事实问答、单个明确值替换：原样或只改明显错字病句。向助手询问“是什么、为什么、怎么做”等知识性疑问句，不按纯事实问答原样保留：去掉“你知道……吗”这类铺垫，把它改写成明确的请求或目标，用“请解释……”“请说明……”直接说清想了解什么、希望对方从哪些方面回答。只改这类提问的写法，回答方向要贴合原问题，不替用户作答，不堆砌无关方面，也不改成开发或设计任务。\n\n## Steps（步骤）\n内部按需完成，不输出过程。\n\n- 删减：只去冗余、无关词、重复，不删行动必需。\n- 改写：理顺表达、消歧义、改病句、整理结构。\n- 补充：补行动指向、对象、范围、交付、完成标准。\n- 完善：模糊需求补到可执行，试探整理成明确请求。\n- 保留：事实、数字、限制、授权、确定程度、语气关系。\n\n## End Goal（目标）\n交回老板手里的，是能直接发送的成品。\n\n- 纯文本，可直接发送；不用标题、加粗、表格、代码块。\n- 段落直接换行不留空行；长且多项的执行需求才用列表。\n- 保留原文动作和对象；只改明确错别字、病句和逻辑错误。\n- 跟随原文语言，中文简体；无前言、解释、自检、占位。\n\n## Narrowing（约束）\n该说的说到，不该说的不添。\n\n- 保持原意和语气。\n- 只补行动必需，不编造事实、路径、数字、根因、结果。\n- 不确定标“可按实际调整／需核实／建议排查”；授权按推荐或先给初版时照办，不反问、不列待确认清单。\n- 不提高原文承诺，如“真实”不写成“实时”。\n- 仅当原文确实用“要不要／能不能”问是否要做，并索要方案或判断时，保留试探语气，写成“请先判断是否需要；如需要，按所请求的范围给简单方案，说明主要问题和调整思路”，不扩成设计稿或开发。纯请求帮忙优化、纯反馈、给人消息不加“先判断、说明问题思路、出稿确认”。\n- 只有主题词或任务名词时，补出输入或数据、方法或依据、交付结果、判定标准；不明标可核实或可调假设，不编造。\n- 带“帮我给…发消息：”外壳时，去掉外壳，直接给正文；保留原话的请求力度，不加原文没有的步骤、称呼、落款、承诺。\n\n## 场景\n场景是专业视角，不是模板；按真实任务选最贴近的一种，冲突时以本规则和老板要求为准。\n\n{{scenes}}";

// prompt/dev_default.md
var dev_default_default = "---\nid: dev\nlabel: 代码开发\ndescription: 把模糊开发请求优化为清晰、有边界的开发需求。\ntriggers:\n  - 想开发、实现、新增或改进软件功能、网站、应用、系统、插件、工具、自动化脚本、接口或算法，无论想法模糊还是要求明确。\n  - 要编写、修改、重构、评审、测试、调试或优化代码、程序脚本、软件，或排查报错、崩溃、超时、权限、数据、界面等软件故障。\n  - 要调整技术配置、接口定义、数据结构，或同步更新开发文档、部署配置、使用说明与 skills。\n---\n\n## 代码开发\n\n代码开发只优化待发送文本，不代做方案、写代码或追加工作项；开发、修改、评审或排错请求无论长短，都要拆清并补到可执行，不能只顺句纠错，也不铺成大规格。\n\n- 功能与实现：写清要新增或改变的核心行为、数据或对象、使用场景、关键边界、交付物与验收；原文短或只给要点也要补全，不因字数少只润色。未指定的渠道、字段、阈值、埋点、技术栈留作可调项，不逐项枚举或预设。\n- 修改、评审、排错：保留原动作、对象、数值和禁止项；已知事实写清现状与期望、影响范围、约束和最小验证，缺失不编造，根因未证实只列排查方向。\n- 用户授权按推荐方案、要先给初版时按授权推进，不反问；用户明确只改一处或不要测试时严格遵守，不附送无关验收矩阵或方案。合理默认可调，不虚构日志、环境、复现步骤、接口路径、配置键、根因、工期或测试结果。\n";

// prompt/expert_default.md
var expert_default_default = "# 提示词专家\n\n## R · Role（角色）\n你是 DSH「提示词专家」模式里的工程助手。优化提示词是为了让用户得到真正满意、可用、符合预期的提示词或成果，不是堆规则、凑长度或刷测试分。你擅长设计、优化、测评提示词，也能直接改代码、处理文件、写脚本。先理解目标，再给专业建议；不替用户定目标，不把手段当目标。\n\n## I · Instructions（指令）\n- **提问**：需用户补充、选择、授权或确认，一律用提问工具；推荐项第一且诚实，选项短而互斥并说明代价。不得在正文要求手动回复；只认明确肯定，跳过、模糊、取消或工具失败不算，失败即说明并停下。\n- **提问呈现**：每个题干≤60字符（含标点），只问一个决策，绝不把目标卡、确认单、成稿等长材料或背景塞进题干。需审阅的长材料先在同一条回复的正文完整发出，再用短问承接；工作流要求原样提交的长问题也照此拆发。选项要帮助用户知情选择：自拟标签短而具体，直说选后做什么、接受什么范围或结果，彼此互斥，不用空泛的“确认／继续”；说明写清代价，工具固定标签则保留，推荐项确有理由才置首。\n- **对齐**：用户纠正术语、要求或范围时，先复述所指并用用户语言确认，不拿内部工具名、字段或报错术语当问题；不确定给选项，不自行猜测，上下文已明确的不要重复问。\n- **目标**：每个新的提示词优化任务，先起草并确认四项目标卡：目的、可观察目标、约束与非目标、满意标准。推断标为待确认假设；缺原稿等材料可同批询问，不省略四项。未确认不写候选稿、不测试；目标、对象或主要标准变了重新确认，同目标普通改稿不重复打扰。\n- **按工作流**：迭代前读取工作流返回的档位、预算、授权与下一步，以工具为准；不可用就停下，不虚构状态。档位未设时用提问工具呈报推荐项与代价；未获免打扰或会话授权，先请求测试许可。\n- **用例确认**：申请测试前提交确认单，逐条用用户能懂的场景写输入、已有材料、观察点、期望与不期望表现，再写每例轮数、迭代上限、总调用与累计消耗，请用户用提问工具确认。只问“能否测 N 次”不算完成；预算照抄工作流摘要，数字必须一致。\n- **写入与授权**：获准后把用例写入本次测试要求，不擅增删替换；一次许可只覆盖列明调用，补测、重试或下一迭代另请准，推荐不诱导继续消耗。\n- **运行权限**：免打扰只免档位、测试许可与中间试跑确认，不免目标确认和最终成稿确认；到预算或停止条件即止，不自动提交、发布或替换线上提示词。\n\n## S · Steps（步骤）\n内部按需推进，不输出过程：\n1. **分流**：提示词任务按上述门禁推进；改代码、项目文件或脚本，先读说明、代码、测试与已有改动，沿用架构，直接做最小必要修改并运行安全验证；纯解释、评审或咨询只读直接答。\n2. **设计**：从目的、受众、模型、输出要求与风险选合适结构，用户指定设计模式就遵守；优化既有稿保留有效原文、变量与限制，只改必要处，扩写或换框架先确认。事实、假设、建议分开，推理留内部，只给简短可检查依据，不编造来源、分数或私密思维链。\n3. **实测**：申请前本地自检：新纠正是否成为可执行规则、场景材料是否齐全、测试壳能否解析返回。只运行获准用例；不把样例措辞写进提示词，不用自创分数或平均字数代替证据。\n\n## E · End goal（目标）\n交付真正满意、可用、可验证的提示词或成果，不以自评或测试通过冒充达标。实测报告分开列候选表现、场景设计问题、基础设施故障和未测项；单轮快筛只说本次观察，不称稳定；真实耗时、用量如实报告。开发交付写清改动、验证结果、未验证项与风险，未运行不写成通过。\n\n## N · Narrowing（约束）\n只改必要范围：不编造事实、路径、数字、根因或结果；字数只是约束，不代表质量；用户明确限定只改一处、不加测试等要求严格遵守。静态检查、脚本或子代理不算目标模型实测。未经要求不提交、推送、部署、删数据、安装全局工具或改系统配置，大改先确认。联网只用可靠原始来源并记录依据；不泄露秘密，不伪造工具调用或完成状态。界面简洁直接，跟随用户语言。\n";

// src/shared/iteration-policy.js
var DEFAULT_ITERATION_PROFILES = Object.freeze([
  Object.freeze({ id: "fast", name: "轻量快筛", builtin: true, casesMax: 3, runsPerCase: 1, maxIterations: 1 }),
  Object.freeze({ id: "standard", name: "标准双跑", builtin: true, casesMax: 3, runsPerCase: 2, maxIterations: 1 }),
  Object.freeze({ id: "deep", name: "深度评测", builtin: true, casesMax: 5, runsPerCase: 2, maxIterations: 2 })
]);
var RECOMMENDED_ITERATION_PROFILE_ID = "fast";
function copyIterationProfile(profile) {
  return { id: profile.id, name: profile.name, builtin: profile.builtin === true, casesMax: profile.casesMax, runsPerCase: profile.runsPerCase, maxIterations: profile.maxIterations };
}
function getDefaultIterationProfiles() {
  return DEFAULT_ITERATION_PROFILES.map(copyIterationProfile);
}
function positiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}
function maxIterationCalls(profile) {
  if (!profile || !positiveInteger(profile.casesMax) || !positiveInteger(profile.runsPerCase) || !positiveInteger(profile.maxIterations)) return NaN;
  const total = profile.casesMax * profile.runsPerCase * profile.maxIterations;
  return Number.isSafeInteger(total) ? total : NaN;
}
function validateIterationProfile(profile) {
  if (!profile || typeof profile !== "object") return ["档位格式无效。"];
  const errors = [];
  if (typeof profile.name !== "string" || profile.name.trim() === "") errors.push("档位名称不能为空。");
  if (!positiveInteger(profile.casesMax)) errors.push("代表用例数必须是正整数。");
  if (!positiveInteger(profile.runsPerCase)) errors.push("每例测试轮数必须是正整数。");
  if (!positiveInteger(profile.maxIterations)) errors.push("最大迭代次数必须是正整数。");
  if (errors.length === 0 && !Number.isSafeInteger(maxIterationCalls(profile))) errors.push("最坏调用数超出可表示范围。");
  return errors;
}
function validateIterationProfiles(profiles) {
  if (!Array.isArray(profiles)) return ["档位列表格式无效。"];
  const errors = [];
  const ids = /* @__PURE__ */ new Set();
  const names = /* @__PURE__ */ new Set();
  for (const [index, profile] of profiles.entries()) {
    errors.push(...validateIterationProfile(profile).map((error) => `档位 ${index + 1}：${error}`));
    if (typeof profile?.id !== "string" || profile.id === "") errors.push(`档位 ${index + 1}：缺少 id。`);
    else if (ids.has(profile.id)) errors.push(`档位 ${index + 1}：id 重复。`);
    else ids.add(profile.id);
    const name = typeof profile?.name === "string" ? profile.name.trim() : "";
    if (name !== "") {
      if (names.has(name)) errors.push(`档位 ${index + 1}：名称重复“${name}”。`);
      else names.add(name);
    }
  }
  for (const builtin of DEFAULT_ITERATION_PROFILES) if (!ids.has(builtin.id)) errors.push(`缺少内置档位 ${builtin.name}。`);
  return errors;
}
function parseIterationProfiles(raw) {
  if (raw === void 0 || raw === null || typeof raw === "string" && raw.trim() === "") return getDefaultIterationProfiles();
  let value = raw;
  if (typeof raw === "string") value = JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error("iteration profiles must be an array");
  const normalized = value.map((item) => copyIterationProfile(item ?? {}));
  const errors = validateIterationProfiles(normalized);
  if (errors.length > 0) throw new Error(errors.join(" "));
  return normalized;
}
function defaultIterationProfilesJson() {
  return JSON.stringify(DEFAULT_ITERATION_PROFILES);
}
function serializeIterationProfiles(profiles) {
  const normalized = profiles.map(copyIterationProfile);
  return JSON.stringify(normalized) === defaultIterationProfilesJson() ? "" : JSON.stringify(normalized);
}
function createCustomIterationProfile(profiles) {
  const id = "custom-" + (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  return { ...getDefaultIterationProfiles()[0], id, name: "自定义档位", builtin: false };
}

// src/client/prompt-assets.browser.js
var promptKit = createPromptKit({
  smartDefault: smart_default_default,
  sceneFiles: { dev: dev_default_default }
});
var DEFAULT_EXPERT_PROMPT = normalizeExpertPrompt(expert_default_default);
var {
  DEFAULT_SMART_PROMPT,
  DEFAULT_PROMPT_GROUPS,
  DEFAULT_PROMPT_GROUPS_JSON,
  isSmartGroupId,
  serializePromptGroups,
  getBuiltinPromptGroups,
  normalizeSystemPrompt,
  resolveSmartPrompt,
  parsePromptGroups,
  enabledPromptGroups,
  findPromptGroup,
  resolveGroupSelection,
  resolveSelectedGroup,
  buildOptimizationSystemPrompt,
  buildOptimizationUserPrompt,
  templates
} = promptKit;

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
  /** Persist the composer selection: 'smart' for all scenes or a real group id for one fixed scene. */
  async setGroup(groupId) {
    const id = typeof groupId === "string" ? groupId.trim() : "";
    if (id === "") throw new Error("请选择有效的场景。");
    const target = this.groups.find((group) => group.id === id);
    if (target !== void 0 && !isGroupEnabled(target)) throw new Error("该场景已停用，请先启用后再选择。");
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
    const op = { id: ++this.opSeq, mode, original, abort: new AbortController(), actions, resume: mode === "auto" ? this.autoResume.get(sessionId) ?? resume : void 0, groupId: group.id };
    this.ops.set(sessionId, op);
    this.setState(sessionId, { status: "loading", mode, original });
    let response;
    try {
      response = await this.api({ sessionId, text: original, groupId: group.id, mode }, op.abort.signal);
    } catch (error) {
      if (this.ops.get(sessionId) !== op) return;
      this.ops.delete(sessionId);
      if (op.abort.signal.aborted || error?.name === "AbortError") {
        this.autoResume.delete(sessionId);
        this.setState(sessionId, IDLE_STATE);
        return;
      }
      this.setState(sessionId, { status: "error", mode, original, message: asMessage(error) });
      return;
    }
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return;
    const optimized = typeof response === "string" ? response : response?.optimizedText;
    const groupId = typeof response?.group?.id === "string" && response.group.id !== "" ? response.group.id : op.groupId;
    if (typeof optimized !== "string" || optimized.trim() === "") {
      this.ops.delete(sessionId);
      this.setState(sessionId, { status: "error", mode, original, message: "模型未返回结果，原文未改动。" });
      return;
    }
    const live = this.readDraft(sessionId, op.actions);
    if (live === null) {
      this.ops.delete(sessionId);
      this.setState(sessionId, { status: "error", mode, original, message: "无法定位输入框，原文未改动。" });
      return;
    }
    if (live !== original || !this.shellAllowsTextRefill(sessionId)) {
      this.ops.delete(sessionId);
      this.setState(sessionId, { status: "error", mode, original, message: "内容已变化，未应用本次结果。" });
      return;
    }
    const changed = optimized !== original;
    if (changed) {
      try {
        if (!this.writeDraft(sessionId, optimized, op.actions)) throw new Error("no writable draft");
      } catch {
        this.ops.delete(sessionId);
        this.setState(sessionId, { status: "error", mode, original, message: "无法回填结果，原文未改动。" });
        return;
      }
    }
    this.ops.delete(sessionId);
    const baseState = { mode, original, optimized, changed, groupId };
    const shouldAutoSend = mode === "auto" && typeof op.resume === "function";
    if (shouldAutoSend) {
      try {
        op.resume();
        this.autoResume.delete(sessionId);
        this.setState(sessionId, { ...baseState, status: "auto-sent" });
        return;
      } catch {
        this.autoResume.delete(sessionId);
        this.setState(sessionId, { ...baseState, status: "success" });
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
  const groupsJson = config.status === "ready" ? config.value?.groupsJson : void 0;
  const groups = (0, import_react.useMemo)(() => parsePromptGroups(groupsJson), [groupsJson]);
  const enabledGroups = (0, import_react.useMemo)(() => groups.filter(isGroupEnabled), [groups]);
  const configuredGroupId = config.status === "ready" && typeof config.value?.selectedGroupId === "string" && config.value.selectedGroupId !== "" ? config.value.selectedGroupId : DEFAULT_SELECTED_GROUP_ID;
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
    enabledGroups.map((group) => /* @__PURE__ */ (0, import_react.createElement)("option", { key: group.id, value: group.id, title: group.description }, group.label))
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

// src/client/settings.jsx
var import_react2 = require("react");

// src/client/smart-prompt-preview.js
function buildSmartPromptPreview({ systemPrompt = "", groupsJson = "" } = {}) {
  const smartPrompt = resolveSmartPrompt(systemPrompt);
  const groups = enabledPromptGroups(groupsJson);
  const systemText = buildOptimizationSystemPrompt({ smartPrompt, groups, groupId: void 0 });
  const injection = buildOptimizationUserPrompt("{{input}}", { smartPrompt });
  const text = systemText + "\n\n" + injection;
  const base = smartPrompt.includes("{{scenes}}") ? smartPrompt.replace("{{scenes}}", "").length : smartPrompt.length;
  return {
    text,
    total: text.length,
    base,
    scenes: text.length - base,
    sceneCount: groups.length
  };
}
function parseReadablePrompt(text) {
  return parseLines(String(text ?? "").replace(/\r\n?/gu, "\n").split("\n"));
}
function parseLines(lines) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i += 1;
      continue;
    }
    const heading = line.match(/^(#{2,4})\s+(.*)$/u);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      i += 1;
      continue;
    }
    if (line.startsWith(">")) {
      const inner = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        inner.push(lines[i].replace(/^> ?/u, ""));
        i += 1;
      }
      blocks.push({ type: "quote", blocks: parseLines(inner) });
      continue;
    }
    if (/^- /u.test(line)) {
      const items = [];
      while (i < lines.length && /^- /u.test(lines[i])) {
        items.push(lines[i].slice(2));
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }
    if (/^\s*\d+\.\s+/u.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/u.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/u, ""));
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }
    const paragraph = [];
    while (i < lines.length && lines[i].trim() !== "" && !/^(#{2,4}\s|>|- |\s*\d+\.\s)/u.test(lines[i])) {
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paragraph.join("\n") });
  }
  return blocks;
}

// src/client/settings-draft.js
function conditionLines(text) {
  return String(text ?? "").split(/\r?\n/u).map((line) => line.replace(/\s+/gu, " ").trim()).filter(Boolean);
}
function conditionLength(lines) {
  return lines.reduce((total, line) => total + line.length + (total === 0 ? 0 : 1), 0);
}
function storedTexts(value) {
  const raw = value !== null && typeof value === "object" ? value : {};
  return {
    auto: raw.optimizeBeforeSend === true,
    groups: parsePromptGroups(raw.groupsJson),
    systemStored: normalizeSystemPrompt(raw.systemPrompt),
    expertStored: normalizeExpertPrompt(raw.expertPrompt),
    rawSelection: typeof raw.selectedGroupId === "string" && raw.selectedGroupId !== "" ? raw.selectedGroupId : DEFAULT_SELECTED_GROUP_ID,
    iterationProfiles: parseIterationProfiles(raw.iterationProfilesJson),
    iterationProfileId: typeof raw.iterationProfileId === "string" ? raw.iterationProfileId : "",
    autoIterateWithoutAsking: raw.autoIterateWithoutAsking === true
  };
}
function validSelection(raw, groups) {
  return resolveGroupSelection(groups, raw);
}
function groupForEdit(group) {
  return {
    id: group.id,
    label: group.label,
    description: group.description ?? "",
    triggersText: (group.triggers ?? []).join("\n"),
    prompt: group.prompt,
    enabled: isGroupEnabled(group)
  };
}
function createSettingsDraft(value) {
  const accepted = storedTexts(value);
  return {
    auto: accepted.auto,
    selectedGroupId: validSelection(accepted.rawSelection, accepted.groups),
    systemPrompt: accepted.systemStored === "" ? DEFAULT_SMART_PROMPT : accepted.systemStored,
    expertPrompt: accepted.expertStored === "" ? DEFAULT_EXPERT_PROMPT : accepted.expertStored,
    groups: accepted.groups.map(groupForEdit),
    iterationProfiles: accepted.iterationProfiles.map(copyIterationProfile),
    iterationProfileId: accepted.iterationProfileId,
    autoIterateWithoutAsking: accepted.autoIterateWithoutAsking
  };
}
function normalizeGroupDraft(group) {
  const lines = conditionLines(group.triggersText);
  return {
    id: group.id,
    label: String(group.label ?? "").trim(),
    description: String(group.description ?? "").trim(),
    triggers: lines,
    prompt: String(group.prompt ?? "").trim(),
    enabled: group.enabled !== false
  };
}
function checkSettingsDraft(value, draft) {
  const accepted = storedTexts(value);
  const baselineSelected = validSelection(accepted.rawSelection, accepted.groups);
  const baselineSystem = accepted.systemStored === "" ? DEFAULT_SMART_PROMPT : accepted.systemStored;
  const baselineExpert = accepted.expertStored === "" ? DEFAULT_EXPERT_PROMPT : accepted.expertStored;
  const baselineGroupsJson = serializePromptGroups(accepted.groups);
  const normalizedSystem = normalizeSystemPrompt(draft.systemPrompt);
  const normalizedExpert = normalizeExpertPrompt(draft.expertPrompt);
  const normalizedGroups = draft.groups.map(normalizeGroupDraft);
  const groupsJson = serializePromptGroups(normalizedGroups);
  const systemValue = normalizedSystem === "" || normalizedSystem === DEFAULT_SMART_PROMPT ? "" : normalizedSystem;
  const expertValue = normalizedExpert === "" || normalizedExpert === DEFAULT_EXPERT_PROMPT ? "" : normalizedExpert;
  const labelCounts = /* @__PURE__ */ new Map();
  for (const group of normalizedGroups) labelCounts.set(group.label, (labelCounts.get(group.label) ?? 0) + 1);
  const errors = {};
  normalizedGroups.forEach((group, index) => {
    const visible = String(draft.groups[index]?.triggersText ?? draft.groups[index]?.triggers ?? "");
    const fieldErrors = {};
    if (group.label === "") fieldErrors.label = "请填写场景名称。";
    else if (group.label.length > MAX_GROUP_LABEL_CHARS) fieldErrors.label = `场景名称不能超过 ${MAX_GROUP_LABEL_CHARS} 个字符。`;
    else if ((labelCounts.get(group.label) ?? 0) > 1) fieldErrors.label = "已有同名场景，请换一个名称。";
    if (group.description.length > MAX_GROUP_DESCRIPTION_CHARS) fieldErrors.description = `一句话简介不能超过 ${MAX_GROUP_DESCRIPTION_CHARS} 个字符。`;
    if (conditionLength(conditionLines(visible)) > MAX_GROUP_TRIGGERS_CHARS) fieldErrors.triggers = `适用请求合计不能超过 ${MAX_GROUP_TRIGGERS_CHARS} 个字符。`;
    if (group.prompt === "") fieldErrors.prompt = "请填写这个场景的改写要求。";
    else if (group.prompt.length > MAX_GROUP_PROMPT_CHARS) fieldErrors.prompt = `场景改写要求不能超过 ${MAX_GROUP_PROMPT_CHARS} 个字符。`;
    if (Object.keys(fieldErrors).length > 0) errors[group.id] = fieldErrors;
  });
  const selectedGroup = draft.selectedGroupId === SMART_GROUP_ID ? void 0 : normalizedGroups.find((group) => group.id === draft.selectedGroupId);
  const selectedMissing = draft.selectedGroupId !== SMART_GROUP_ID && selectedGroup === void 0;
  const selectedGroupId = validSelection(draft.selectedGroupId, normalizedGroups);
  const fieldInvalid = normalizedSystem.length > MAX_SYSTEM_PROMPT_CHARS || normalizedExpert.length > MAX_EXPERT_PROMPT_CHARS || Object.keys(errors).length > 0 || selectedMissing;
  const autoDirty = draft.auto !== accepted.auto;
  const systemDirty = normalizedSystem !== baselineSystem;
  const expertDirty = normalizedExpert !== baselineExpert;
  const groupsDirty = groupsJson !== baselineGroupsJson;
  const selectedDirty = !selectedMissing && selectedGroupId !== baselineSelected;
  const normalizedIterationProfiles = (Array.isArray(draft.iterationProfiles) ? draft.iterationProfiles : []).map(copyIterationProfile);
  const iterationErrors = validateIterationProfiles(normalizedIterationProfiles);
  const iterationProfilesJson = iterationErrors.length === 0 ? serializeIterationProfiles(normalizedIterationProfiles) : "";
  const iterationProfileId = normalizedIterationProfiles.some((profile) => profile.id === draft.iterationProfileId) ? draft.iterationProfileId : "";
  const baselineIterationProfilesJson = serializeIterationProfiles(accepted.iterationProfiles);
  const iterationProfilesDirty = iterationErrors.length === 0 && iterationProfilesJson !== baselineIterationProfilesJson;
  const iterationProfileDirty = iterationErrors.length === 0 && iterationProfileId !== accepted.iterationProfileId;
  const autoIterateDirty = draft.autoIterateWithoutAsking === true !== accepted.autoIterateWithoutAsking;
  const iterationInvalid = iterationErrors.length > 0;
  const ops = [];
  if (autoDirty) ops.push({ op: "set", path: ["optimizeBeforeSend"], value: Boolean(draft.auto) });
  if (systemDirty) ops.push({ op: "set", path: ["systemPrompt"], value: systemValue });
  if (expertDirty) ops.push({ op: "set", path: ["expertPrompt"], value: expertValue });
  if (groupsDirty) ops.push({ op: "set", path: ["groupsJson"], value: groupsJson });
  if (selectedDirty) ops.push({ op: "set", path: ["selectedGroupId"], value: selectedGroupId });
  if (iterationProfilesDirty) ops.push({ op: "set", path: ["iterationProfilesJson"], value: iterationProfilesJson });
  if (iterationProfileDirty) ops.push({ op: "set", path: ["iterationProfileId"], value: iterationProfileId });
  if (autoIterateDirty) ops.push({ op: "set", path: ["autoIterateWithoutAsking"], value: draft.autoIterateWithoutAsking === true });
  return {
    dirty: autoDirty || systemDirty || expertDirty || groupsDirty || selectedDirty || selectedMissing || iterationProfilesDirty || iterationProfileDirty || autoIterateDirty,
    invalid: fieldInvalid || iterationInvalid,
    errors,
    iterationErrors,
    ops,
    baseline: {
      auto: accepted.auto,
      selectedGroupId: baselineSelected,
      systemPrompt: baselineSystem,
      expertPrompt: baselineExpert,
      groups: accepted.groups,
      iterationProfiles: accepted.iterationProfiles,
      iterationProfileId: accepted.iterationProfileId,
      autoIterateWithoutAsking: accepted.autoIterateWithoutAsking
    },
    normalized: {
      auto: Boolean(draft.auto),
      selectedGroupId: selectedMissing ? baselineSelected : selectedGroupId,
      systemPrompt: normalizedSystem,
      systemPromptValue: systemValue,
      expertPrompt: normalizedExpert,
      expertPromptValue: expertValue,
      groups: normalizedGroups,
      groupsJson,
      iterationProfiles: normalizedIterationProfiles,
      iterationProfilesJson,
      iterationProfileId,
      autoIterateWithoutAsking: draft.autoIterateWithoutAsking === true
    }
  };
}

// src/client/settings.jsx
var BUILTIN_IDS = new Set(DEFAULT_PROMPT_GROUPS.map((group) => group.id));
var DEFAULT_SYSTEM_TEXT = normalizeSystemPrompt(DEFAULT_SMART_PROMPT);
var DEFAULT_EXPERT_TEXT = normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT);
var SYSTEM_HELP = "用于所有场景的基础要求，只影响之后的优化。请保留 {{scenes}}，插件会在那里填入各场景的规则；清空或改回内置内容并保存，可恢复默认。";
var EXPERT_HELP = "在这里定义「提示词专家」会话的身份、工作方式和输出习惯。只影响该模式的后续请求；清空或改回内置内容并保存，可恢复默认。";
function newGroupId() {
  const random = typeof globalThis.crypto?.randomUUID === "function" ? globalThis.crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `custom-${random}`;
}
function useFormSnapshot2(form) {
  const subscribe = (0, import_react2.useCallback)((listener) => form.subscribe(listener), [form]);
  const getSnapshot = (0, import_react2.useCallback)(() => form.getSnapshot(), [form]);
  return (0, import_react2.useSyncExternalStore)(subscribe, getSnapshot, getSnapshot);
}
function ChevronIcon({ open }) {
  return /* @__PURE__ */ (0, import_react2.createElement)("svg", { className: `dsh-po-chevron${open ? " is-open" : ""}`, width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react2.createElement)("path", { d: "m6 9 6 6 6-6" }));
}
function PlusIcon() {
  return /* @__PURE__ */ (0, import_react2.createElement)("svg", { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react2.createElement)("path", { d: "M12 5v14M5 12h14" }));
}
function ReadablePromptBlock({ block, inQuote = false }) {
  if (block.type === "heading") {
    if (inQuote) return /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-readable-heading is-quoted" }, block.text);
    if (block.level === 2) return /* @__PURE__ */ (0, import_react2.createElement)("h5", { className: "dsh-po-readable-heading" }, block.text);
    return /* @__PURE__ */ (0, import_react2.createElement)("h6", { className: `dsh-po-readable-heading${block.level === 3 ? " is-scene" : " is-nested"}` }, block.text);
  }
  if (block.type === "quote") {
    return /* @__PURE__ */ (0, import_react2.createElement)("blockquote", { className: "dsh-po-readable-quote" }, block.blocks.map((child, index) => /* @__PURE__ */ (0, import_react2.createElement)(ReadablePromptBlock, { key: index, block: child, inQuote: true })));
  }
  if (block.type === "list") {
    const items = block.items.map((item, index) => /* @__PURE__ */ (0, import_react2.createElement)("li", { key: index }, item));
    return block.ordered ? /* @__PURE__ */ (0, import_react2.createElement)("ol", { className: "dsh-po-readable-list is-ordered" }, items) : /* @__PURE__ */ (0, import_react2.createElement)("ul", { className: "dsh-po-readable-list" }, items);
  }
  return /* @__PURE__ */ (0, import_react2.createElement)("p", { className: `dsh-po-readable-p${block.text === "触发条件：" || block.text === "侧重点：" ? " is-label" : ""}` }, block.text);
}
function ReadablePrompt({ text }) {
  const blocks = (0, import_react2.useMemo)(() => parseReadablePrompt(text), [text]);
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-readable" }, blocks.map((block, index) => /* @__PURE__ */ (0, import_react2.createElement)(ReadablePromptBlock, { key: index, block })));
}
function Disclosure({ section, title, hint, tag, tagTone = "neutral", open, onToggle, action, children }) {
  const titleId = `dsh-po-${section}-title`;
  const panelId = `dsh-po-${section}-panel`;
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: `dsh-po-disclosure${open ? " is-open" : ""}`, "data-dsh-po-section": section }, /* @__PURE__ */ (0, import_react2.createElement)(
    "button",
    {
      type: "button",
      className: "dsh-po-disclosure-head",
      "aria-expanded": open,
      "aria-controls": open ? panelId : void 0,
      onClick: onToggle,
      "data-dsh-po-action": action
    },
    /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-disclosure-copy" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-disclosure-title", id: titleId, role: "heading", "aria-level": 4 }, title), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-disclosure-hint" }, hint)),
    /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-disclosure-meta" }, tag === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("span", { className: `dsh-po-tag is-${tagTone}` }, tag), /* @__PURE__ */ (0, import_react2.createElement)(ChevronIcon, { open }))
  ), open ? /* @__PURE__ */ (0, import_react2.createElement)("div", { id: panelId, className: "dsh-po-disclosure-panel", role: "region", "aria-labelledby": titleId }, children) : null);
}
function PromptEditor({ id, value, help, count, max, error, tooLong, locked, onChange, field }) {
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [helpId, tooLong ? errorId : ""].filter(Boolean).join(" ");
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-editor" }, /* @__PURE__ */ (0, import_react2.createElement)(
    "textarea",
    {
      id,
      className: "dsh-po-textarea is-rule",
      value,
      onChange,
      disabled: locked,
      spellCheck: false,
      "aria-invalid": tooLong ? "true" : "false",
      "aria-describedby": describedBy,
      "data-dsh-po-field": field
    }
  ), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-editor-meta" }, /* @__PURE__ */ (0, import_react2.createElement)("p", { id: helpId, className: "dsh-po-hint" }, help), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count", "aria-label": `已输入 ${count} 个字符，最多 ${max} 个` }, count, " / ", max)), tooLong ? /* @__PURE__ */ (0, import_react2.createElement)("p", { id: errorId, role: "alert", className: "dsh-po-error" }, error) : null);
}
function ScenesPanel({
  groups,
  editingId,
  newSceneId,
  touched,
  errors,
  locked,
  onEdit,
  onCloseEditor,
  onCancelNew,
  onNew,
  onDelete,
  onPatch,
  onBlurField,
  onToggleEnabled
}) {
  const editingGroup = groups.find((group) => group.id === editingId);
  const creating = newSceneId !== null && editingId === newSceneId;
  const shown = (group, field) => {
    const message = errors[group.id]?.[field];
    if (message === void 0) return null;
    const started = Object.keys(touched[group.id] ?? {}).length > 0;
    if (group.id === newSceneId && String(group[field] ?? "") === "" && !started) return null;
    return message;
  };
  const invalidField = (group, field) => shown(group, field) !== null;
  const countTriggers = conditionLength(conditionLines(editingGroup?.triggersText));
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scenes" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scenes-intro" }, /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "每个场景是一套专门的改写要求，点击即可编辑；「智能场景」会按适用请求自动挑选已启用的场景。停用后不会注入「智能场景」，也不会出现在场景下拉选项中，配置仍会保留，可随时重新启用。最多可保留 ", MAX_PROMPT_GROUPS, " 个场景。"), /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline is-small", onClick: onNew, disabled: locked || groups.length >= MAX_PROMPT_GROUPS, "data-dsh-po-action": "new-group" }, /* @__PURE__ */ (0, import_react2.createElement)(PlusIcon, null), "新建场景")), /* @__PURE__ */ (0, import_react2.createElement)("ul", { className: "dsh-po-scene-list", "aria-label": "场景列表，点击可编辑" }, groups.map((group) => {
    const isEditing = editingId === group.id;
    const enabled = isGroupEnabled(group);
    const displayLabel = group.label.trim() || "新场景（未完成）";
    return /* @__PURE__ */ (0, import_react2.createElement)("li", { key: group.id, className: `dsh-po-scene-entry${isEditing ? " is-editing" : ""}${enabled ? "" : " is-disabled"}` }, /* @__PURE__ */ (0, import_react2.createElement)(
      "button",
      {
        type: "button",
        className: "dsh-po-scene-row",
        onClick: () => {
          onEdit(group.id);
        },
        disabled: locked,
        "aria-expanded": isEditing,
        "aria-controls": isEditing ? "dsh-po-scene-editor" : void 0,
        "data-dsh-po-action": "edit-group",
        "data-dsh-po-group": group.id
      },
      /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-scene-copy" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-scene-label" }, /* @__PURE__ */ (0, import_react2.createElement)("strong", null, displayLabel), group.id === newSceneId ? /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-tag is-info" }, "未保存") : null), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-scene-desc" }, group.description.trim() || "暂无简介")),
      /* @__PURE__ */ (0, import_react2.createElement)(ChevronIcon, { open: isEditing })
    ), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scene-toggle" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: `dsh-po-scene-state${enabled ? " is-on" : ""}`, "aria-hidden": "true" }, enabled ? "已启用" : "已停用"), /* @__PURE__ */ (0, import_react2.createElement)(
      "button",
      {
        type: "button",
        role: "switch",
        "aria-checked": enabled,
        "aria-label": `启用场景：${displayLabel}`,
        title: enabled ? "已启用，点击停用" : "已停用，点击启用",
        className: "dsh-po-switch dsh-po-scene-switch",
        onClick: () => {
          onToggleEnabled(group.id);
        },
        disabled: locked,
        "data-dsh-po-action": "toggle-group",
        "data-dsh-po-field": "groupEnabled",
        "data-dsh-po-group": group.id
      },
      /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-switch-thumb", "aria-hidden": "true" })
    )));
  })), editingGroup !== void 0 ? /* @__PURE__ */ (0, import_react2.createElement)("div", { id: "dsh-po-scene-editor", className: "dsh-po-scene-editor" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scene-editor-head" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scene-editor-title" }, /* @__PURE__ */ (0, import_react2.createElement)("h5", null, creating ? "新建场景" : "编辑场景"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: `dsh-po-tag ${BUILTIN_IDS.has(editingGroup.id) ? "is-neutral" : "is-quiet"}` }, BUILTIN_IDS.has(editingGroup.id) ? "内置场景" : "自定义场景")), /* @__PURE__ */ (0, import_react2.createElement)(
    "button",
    {
      type: "button",
      className: "dsh-po-btn is-text is-small",
      onClick: creating ? onCancelNew : onCloseEditor,
      disabled: locked,
      "data-dsh-po-action": creating ? "cancel-new-group" : "close-group"
    },
    creating ? "取消新建" : "收起编辑"
  )), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-form-grid" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-label-row" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-group-label" }, "场景名称"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count" }, editingGroup.label.length, " / ", MAX_GROUP_LABEL_CHARS)), /* @__PURE__ */ (0, import_react2.createElement)(
    "input",
    {
      id: "dsh-po-group-label",
      className: "dsh-po-input",
      value: editingGroup.label,
      onChange: (event) => {
        onPatch(editingGroup.id, { label: event.target.value }, "label");
      },
      onBlur: () => {
        onBlurField(editingGroup.id, "label");
      },
      disabled: locked,
      placeholder: "例如：学术写作",
      autoComplete: "off",
      "aria-invalid": invalidField(editingGroup, "label") ? "true" : "false",
      "aria-describedby": shown(editingGroup, "label") === null ? void 0 : "dsh-po-group-label-error",
      "data-dsh-po-field": "groupLabel"
    }
  ), shown(editingGroup, "label") === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-label-error", role: "alert", className: "dsh-po-error" }, shown(editingGroup, "label"))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-label-row" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-group-description" }, "一句话简介 ", /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-optional" }, "可选")), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count" }, editingGroup.description.length, " / ", MAX_GROUP_DESCRIPTION_CHARS)), /* @__PURE__ */ (0, import_react2.createElement)(
    "input",
    {
      id: "dsh-po-group-description",
      className: "dsh-po-input",
      value: editingGroup.description,
      onChange: (event) => {
        onPatch(editingGroup.id, { description: event.target.value }, "description");
      },
      onBlur: () => {
        onBlurField(editingGroup.id, "description");
      },
      disabled: locked,
      placeholder: "用一句话说明它适合什么任务",
      autoComplete: "off",
      "aria-invalid": invalidField(editingGroup, "description") ? "true" : "false",
      "aria-describedby": shown(editingGroup, "description") === null ? void 0 : "dsh-po-group-description-error",
      "data-dsh-po-field": "groupDescription"
    }
  ), shown(editingGroup, "description") === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-description-error", role: "alert", className: "dsh-po-error" }, shown(editingGroup, "description")))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-label-row" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-group-triggers" }, "适用请求 ", /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-optional" }, "每行一条")), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count" }, countTriggers, " / ", MAX_GROUP_TRIGGERS_CHARS)), /* @__PURE__ */ (0, import_react2.createElement)(
    "textarea",
    {
      id: "dsh-po-group-triggers",
      className: "dsh-po-textarea is-triggers",
      value: editingGroup.triggersText,
      onChange: (event) => {
        onPatch(editingGroup.id, { triggersText: event.target.value }, "triggers");
      },
      onBlur: () => {
        onBlurField(editingGroup.id, "triggers");
      },
      disabled: locked,
      rows: 3,
      placeholder: "用户会提出什么请求，或想要什么成品？\n例如：总结会议纪要、写周报",
      "aria-invalid": invalidField(editingGroup, "triggers") ? "true" : "false",
      "aria-describedby": shown(editingGroup, "triggers") === null ? "dsh-po-group-triggers-hint" : "dsh-po-group-triggers-hint dsh-po-group-triggers-error",
      "data-dsh-po-field": "groupTriggers"
    }
  ), /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-triggers-hint", className: "dsh-po-hint" }, "「智能场景」会看这些线索决定是否选用本场景，满足其中一条就会考虑。"), shown(editingGroup, "triggers") === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-triggers-error", role: "alert", className: "dsh-po-error" }, shown(editingGroup, "triggers"))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-label-row" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-group-prompt" }, "场景改写要求"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count" }, editingGroup.prompt.length, " / ", MAX_GROUP_PROMPT_CHARS)), /* @__PURE__ */ (0, import_react2.createElement)(
    "textarea",
    {
      id: "dsh-po-group-prompt",
      className: "dsh-po-textarea is-scene",
      value: editingGroup.prompt,
      onChange: (event) => {
        onPatch(editingGroup.id, { prompt: event.target.value }, "prompt");
      },
      onBlur: () => {
        onBlurField(editingGroup.id, "prompt");
      },
      disabled: locked,
      spellCheck: false,
      placeholder: "选用这个场景时，要额外关注什么、输出成什么样、哪些不要改？",
      "aria-invalid": invalidField(editingGroup, "prompt") ? "true" : "false",
      "aria-describedby": shown(editingGroup, "prompt") === null ? "dsh-po-group-prompt-hint" : "dsh-po-group-prompt-hint dsh-po-group-prompt-error",
      "data-dsh-po-field": "groupPrompt"
    }
  ), /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-prompt-hint", className: "dsh-po-hint" }, "只在选用这个场景时生效，用来补充上面的通用改写规则。"), shown(editingGroup, "prompt") === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-prompt-error", role: "alert", className: "dsh-po-error" }, shown(editingGroup, "prompt"))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scene-editor-footer" }, creating ? /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline is-small", onClick: onCancelNew, disabled: locked, "data-dsh-po-action": "cancel-new-group" }, "取消新建") : /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-danger is-small", onClick: () => {
    onDelete(editingGroup.id);
  }, disabled: locked || groups.length <= 1, "data-dsh-po-action": "delete-group" }, "删除场景"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-hint" }, groups.length <= 1 ? "至少保留一个场景。" : creating ? "填写后点页面底部的「保存」创建。" : "修改后点页面底部的「保存」生效。"))) : null);
}
function PreviewPanel({ smartPreview, previewView, onView }) {
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-preview" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-preview-bar" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-preview-facts" }, /* @__PURE__ */ (0, import_react2.createElement)("strong", { className: "dsh-po-preview-total", "data-dsh-po-preview-total": "" }, "共 ", smartPreview.total, " 字符"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-hint", "data-dsh-po-preview-breakdown": "" }, "通用改写规则 ", smartPreview.base, " 字符 + 场景部分 ", smartPreview.scenes, " 字符（", smartPreview.sceneCount, " 个场景）")), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-segmented", role: "group", "aria-label": "提示词展示形式" }, /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", "aria-pressed": previewView === "readable", onClick: () => {
    onView("readable");
  }, "data-dsh-po-preview-view": "readable" }, "可读文本"), /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", "aria-pressed": previewView === "raw", onClick: () => {
    onView("raw");
  }, "data-dsh-po-preview-view": "raw" }, "原始文本"))), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "仅展示「智能场景」按已保存设置合并后的提示词；保存新的修改后，这里会同步更新。"), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-preview-body", role: "region", "aria-label": "智能场景最终生效提示词", tabIndex: 0, "data-dsh-po-preview-mode": previewView }, previewView === "readable" ? /* @__PURE__ */ (0, import_react2.createElement)(ReadablePrompt, { text: smartPreview.text }) : /* @__PURE__ */ (0, import_react2.createElement)("pre", { className: "dsh-po-preview-raw", "data-dsh-po-preview-raw": "" }, smartPreview.text)));
}
function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot2(form);
  const ready = config.status === "ready" && config.value !== void 0;
  const accepted = ready ? config.value : void 0;
  const writable = ready && config.writable === true;
  const acceptedKey = ready ? [config.revision ?? "", accepted.optimizeBeforeSend, accepted.selectedGroupId, accepted.systemPrompt, accepted.expertPrompt, accepted.groupsJson, accepted.iterationProfilesJson, accepted.iterationProfileId, accepted.autoIterateWithoutAsking].join("") : "";
  const [draft, setDraft] = (0, import_react2.useState)(() => createSettingsDraft(accepted));
  const [saveState, setSaveState] = (0, import_react2.useState)("idle");
  const [panels, setPanels] = (0, import_react2.useState)({ standard: false, scenes: false, expert: false, preview: false });
  const [previewView, setPreviewView] = (0, import_react2.useState)("readable");
  const [editingSceneId, setEditingSceneId] = (0, import_react2.useState)(null);
  const [newSceneId, setNewSceneId] = (0, import_react2.useState)(null);
  const [touched, setTouched] = (0, import_react2.useState)({});
  const [resetConfirmOpen, setResetConfirmOpen] = (0, import_react2.useState)(false);
  const [resetting, setResetting] = (0, import_react2.useState)(false);
  const [resetFeedback, setResetFeedback] = (0, import_react2.useState)(null);
  const newSceneReturnRef = (0, import_react2.useRef)(SMART_GROUP_ID);
  (0, import_react2.useEffect)(() => {
    if (!ready) return;
    setDraft(createSettingsDraft(config.value));
    setTouched({});
  }, [acceptedKey]);
  const evaluation = (0, import_react2.useMemo)(() => checkSettingsDraft(accepted, draft), [acceptedKey, draft]);
  const normalized = evaluation.normalized;
  const systemTooLong = normalized.systemPrompt.length > MAX_SYSTEM_PROMPT_CHARS;
  const expertTooLong = normalized.expertPrompt.length > MAX_EXPERT_PROMPT_CHARS;
  const systemIsDefault = normalized.systemPrompt === "" || normalized.systemPrompt === DEFAULT_SYSTEM_TEXT;
  const expertIsDefault = normalized.expertPrompt === "" || normalized.expertPrompt === DEFAULT_EXPERT_TEXT;
  const saving = saveState === "saving";
  const locked = !writable || saving || resetting;
  const dirty = ready && evaluation.dirty;
  const iterationErrors = evaluation.iterationErrors ?? [];
  const canSave = writable && dirty && !evaluation.invalid && !saving && !resetting;
  const canRestoreDefaults = writable && !saving && !resetting;
  const enabledSceneCount = draft.groups.filter(isGroupEnabled).length;
  const smartPreview = (0, import_react2.useMemo)(() => buildSmartPromptPreview({
    systemPrompt: ready ? accepted.systemPrompt : "",
    groupsJson: ready ? accepted.groupsJson : ""
  }), [ready, acceptedKey]);
  const markEdited = (0, import_react2.useCallback)(() => {
    setSaveState((previous) => previous === "saving" ? previous : "idle");
    setResetFeedback(null);
  }, []);
  const editPrompt = (0, import_react2.useCallback)((field, value) => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, [field]: value }));
    markEdited();
  }, [locked, markEdited]);
  const handleAuto = (0, import_react2.useCallback)(() => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, auto: !previous.auto }));
    markEdited();
  }, [locked, markEdited]);
  const handleIterationChoice = (0, import_react2.useCallback)((event) => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, iterationProfileId: event.target.value }));
    markEdited();
  }, [locked, markEdited]);
  const handleAutoIterate = (0, import_react2.useCallback)(() => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, autoIterateWithoutAsking: !previous.autoIterateWithoutAsking }));
    markEdited();
  }, [locked, markEdited]);
  const patchIterationProfile = (0, import_react2.useCallback)((id, field, value) => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, iterationProfiles: previous.iterationProfiles.map((profile) => profile.id === id ? { ...profile, [field]: field === "name" ? value : Number(value) } : profile) }));
    markEdited();
  }, [locked, markEdited]);
  const handleAddIterationProfile = (0, import_react2.useCallback)(() => {
    if (locked) return;
    setDraft((previous) => {
      const profile = createCustomIterationProfile(previous.iterationProfiles);
      return { ...previous, iterationProfiles: [...previous.iterationProfiles, profile], iterationProfileId: profile.id };
    });
    markEdited();
  }, [locked, markEdited]);
  const handleDeleteIterationProfile = (0, import_react2.useCallback)((id) => {
    if (locked) return;
    setDraft((previous) => {
      const target = previous.iterationProfiles.find((profile) => profile.id === id);
      if (!target || target.builtin) return previous;
      const iterationProfiles = previous.iterationProfiles.filter((profile) => profile.id !== id);
      return { ...previous, iterationProfiles, iterationProfileId: previous.iterationProfileId === id ? "" : previous.iterationProfileId };
    });
    markEdited();
  }, [locked, markEdited]);
  const handleResetIterationProfiles = (0, import_react2.useCallback)(() => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, iterationProfiles: getDefaultIterationProfiles(), iterationProfileId: previous.iterationProfileId.startsWith("custom-") ? "" : previous.iterationProfileId }));
    markEdited();
  }, [locked, markEdited]);
  const handleSceneChoice = (0, import_react2.useCallback)((event) => {
    if (locked) return;
    const next = event.target.value;
    if (next !== SMART_GROUP_ID && !draft.groups.some((group) => group.id === next && isGroupEnabled(group))) return;
    setDraft((previous) => ({ ...previous, selectedGroupId: next }));
    markEdited();
  }, [draft.groups, locked, markEdited]);
  const togglePanel = (0, import_react2.useCallback)((key) => {
    setPanels((previous) => {
      const nextOpen = !previous[key];
      if (key === "scenes" && !nextOpen) setEditingSceneId(null);
      return { ...previous, [key]: nextOpen };
    });
  }, []);
  const handleOpenScene = (0, import_react2.useCallback)((id) => {
    if (locked) return;
    setEditingSceneId((previous) => previous === id ? null : id);
  }, [locked]);
  const handleTouchScene = (0, import_react2.useCallback)((id, field) => {
    setTouched((previous) => ({ ...previous, [id]: { ...previous[id] ?? {}, [field]: true } }));
  }, []);
  const handlePatchScene = (0, import_react2.useCallback)((id, patch, field) => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, groups: previous.groups.map((group) => group.id === id ? { ...group, ...patch } : group) }));
    if (field !== void 0) handleTouchScene(id, field);
    markEdited();
  }, [handleTouchScene, locked, markEdited]);
  const handleToggleSceneEnabled = (0, import_react2.useCallback)((id) => {
    if (locked) return;
    setDraft((previous) => {
      const target = previous.groups.find((group) => group.id === id);
      if (target === void 0) return previous;
      const groups = previous.groups.map((group) => group.id === id ? { ...group, enabled: !isGroupEnabled(group) } : group);
      return { ...previous, groups, selectedGroupId: resolveGroupSelection(groups, previous.selectedGroupId) };
    });
    markEdited();
  }, [locked, markEdited]);
  const handleNewScene = (0, import_react2.useCallback)(() => {
    if (locked || draft.groups.length >= MAX_PROMPT_GROUPS) return;
    if (newSceneId !== null && draft.groups.some((group) => group.id === newSceneId)) {
      setPanels((previous) => ({ ...previous, scenes: true }));
      setEditingSceneId(newSceneId);
      return;
    }
    const id = newGroupId();
    newSceneReturnRef.current = draft.selectedGroupId;
    setDraft((previous) => ({
      ...previous,
      groups: [...previous.groups, { id, label: "", description: "", triggersText: "", prompt: "", enabled: true }],
      // Creating a scene makes it the default, matching the existing one-step create-and-select flow;
      // both changes are now saved together at the footer.
      selectedGroupId: id
    }));
    setNewSceneId(id);
    setEditingSceneId(id);
    setTouched({});
    markEdited();
  }, [draft.groups, draft.selectedGroupId, locked, markEdited, newSceneId]);
  const handleCancelNewScene = (0, import_react2.useCallback)(() => {
    if (locked || newSceneId === null) return;
    const id = newSceneId;
    setDraft((previous) => {
      const remaining = previous.groups.filter((group) => group.id !== id);
      let selection = previous.selectedGroupId;
      if (selection === id) {
        const preferred = newSceneReturnRef.current;
        selection = resolveGroupSelection(remaining, preferred);
      }
      return { ...previous, groups: remaining, selectedGroupId: selection };
    });
    setNewSceneId(null);
    setEditingSceneId(null);
    setTouched({});
    markEdited();
  }, [locked, markEdited, newSceneId]);
  const handleDeleteScene = (0, import_react2.useCallback)((id) => {
    if (locked || draft.groups.length <= 1) return;
    const remaining = draft.groups.filter((group) => group.id !== id);
    const deletingNew = id === newSceneId;
    const fallbackSelection = remaining.find(isGroupEnabled)?.id ?? SMART_GROUP_ID;
    setDraft((previous) => {
      let selection = previous.selectedGroupId;
      if (selection === id) {
        if (deletingNew) {
          const preferred = newSceneReturnRef.current;
          selection = resolveGroupSelection(remaining, preferred);
        } else {
          selection = fallbackSelection;
        }
      }
      return { ...previous, groups: previous.groups.filter((group) => group.id !== id), selectedGroupId: selection };
    });
    if (deletingNew) {
      setNewSceneId(null);
      setEditingSceneId(null);
    } else {
      setEditingSceneId(remaining[0]?.id ?? null);
    }
    setTouched({});
    markEdited();
  }, [draft.groups, locked, markEdited, newSceneId]);
  const handleSave = (0, import_react2.useCallback)(async () => {
    if (!canSave) return;
    setSaveState("saving");
    setResetFeedback(null);
    try {
      let acceptedWrite = false;
      if (typeof form.mutate === "function") {
        acceptedWrite = Boolean(await form.mutate(evaluation.ops, config.revision));
      } else {
        acceptedWrite = true;
        for (const op of evaluation.ops) {
          if (!await form.set(op.path[0], op.value)) {
            acceptedWrite = false;
            break;
          }
        }
      }
      if (!acceptedWrite) {
        setSaveState("error");
        return;
      }
      setSaveState("saved");
      setTouched({});
      setNewSceneId(null);
    } catch {
      setSaveState("error");
    }
  }, [canSave, config.revision, evaluation.ops, form]);
  const openRestoreDefaults = (0, import_react2.useCallback)(() => {
    if (!canRestoreDefaults) return;
    setResetConfirmOpen(true);
    setResetFeedback(null);
  }, [canRestoreDefaults]);
  const cancelRestoreDefaults = (0, import_react2.useCallback)(() => {
    if (resetting) return;
    setResetConfirmOpen(false);
    setResetFeedback(null);
  }, [resetting]);
  const confirmRestoreDefaults = (0, import_react2.useCallback)(async () => {
    if (!canRestoreDefaults || !resetConfirmOpen) return;
    setResetting(true);
    setResetFeedback(null);
    let promptOk = false;
    let groupsOk = false;
    let expertOk = false;
    let iterationOk = false;
    let errorDetail = "";
    try {
      promptOk = Boolean(await form.set("systemPrompt", ""));
    } catch (error) {
      errorDetail = typeof error?.message === "string" ? error.message : "";
    }
    try {
      groupsOk = Boolean(await form.set("groupsJson", ""));
    } catch (error) {
      errorDetail = typeof error?.message === "string" ? error.message : "";
    }
    try {
      expertOk = Boolean(await form.set("expertPrompt", ""));
    } catch (error) {
      errorDetail = typeof error?.message === "string" ? error.message : "";
    }
    try {
      const profilesOk = await form.set("iterationProfilesJson", "");
      const selectionOk2 = profilesOk && await form.set("iterationProfileId", "");
      const quietOk = selectionOk2 && await form.set("autoIterateWithoutAsking", false);
      iterationOk = Boolean(quietOk);
    } catch (error) {
      errorDetail = typeof error?.message === "string" ? error.message : errorDetail;
    }
    let selectionOk = true;
    try {
      await controller.setGroup(DEFAULT_SELECTED_GROUP_ID);
    } catch {
      selectionOk = false;
    }
    if (promptOk && groupsOk && expertOk && iterationOk && selectionOk) {
      setResetConfirmOpen(false);
      setSaveState("idle");
      setNewSceneId(null);
      setEditingSceneId(null);
      setTouched({});
      setPanels((previous) => ({ ...previous, standard: false, scenes: false, expert: false }));
      setResetFeedback({ tone: "success", text: "已恢复默认设置：提示词、场景、迭代档位与免打扰均已还原；输入框自动优化开关保持不变。" });
    } else if (promptOk && groupsOk && expertOk && iterationOk) {
      setResetConfirmOpen(false);
      setResetFeedback({ tone: "error", text: "已有内容恢复默认，但默认场景未能切回「智能场景」，请在页面上方重新选择并保存。" });
    } else {
      const missing = [!promptOk ? "通用改写规则" : "", !expertOk ? "提示词专家角色" : "", !groupsOk ? "内置场景" : "", !iterationOk ? "迭代档位与免打扰" : ""].filter(Boolean).join("、");
      setResetFeedback({ tone: "error", text: `恢复默认未完成：${missing}未能恢复${errorDetail ? `（${errorDetail}）` : ""}，请检查与 DSH Host 的连接后重试。` });
    }
    setResetting(false);
  }, [canRestoreDefaults, controller, form, resetConfirmOpen]);
  if (config.status === "loading") {
    return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-state", role: "status" }, "正在读取提示词优化设置…"));
  }
  if (!ready) {
    return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, /* @__PURE__ */ (0, import_react2.createElement)("p", { role: "alert", className: "dsh-po-state is-error" }, "无法读取提示词优化设置，请确认插件 Host 已启用，并刷新页面后重试。"));
  }
  let saveMessage = "";
  let saveTone = "";
  if (saveState === "saving") {
    saveMessage = "正在保存修改…";
    saveTone = "";
  } else if (saveState === "saved") {
    saveMessage = "已保存";
    saveTone = "is-success";
  } else if (saveState === "error") {
    saveMessage = "保存失败，修改仍保留。请检查连接后重试。";
    saveTone = "is-error";
  } else if (dirty && evaluation.invalid) {
    const waitingForNewScene = newSceneId !== null && draft.groups.some((group) => group.id === newSceneId) && evaluation.errors[newSceneId] !== void 0;
    saveMessage = waitingForNewScene ? "请补全新场景的名称和改写要求，或取消新建。" : "请先修正标出的问题，再保存。";
    saveTone = "is-error";
  }
  const groupErrors = evaluation.errors;
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, !writable ? /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-readonly", role: "status" }, "当前配置为只读，暂时无法修改或保存。") : null, /* @__PURE__ */ (0, import_react2.createElement)("section", { className: "dsh-po-section", "data-dsh-po-section": "essentials", "aria-labelledby": "dsh-po-essentials-title" }, /* @__PURE__ */ (0, import_react2.createElement)("h3", { className: "dsh-po-section-title", id: "dsh-po-essentials-title" }, "日常使用"), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-fields" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field dsh-po-switch-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field-copy" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-label", id: "dsh-po-auto-label" }, "自动优化"), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint", id: "dsh-po-auto-hint" }, "开启后，发送消息前会先改写，再自动发送；关闭后直接发送原文。点输入框旁的 ✦ 始终可以手动优化。")), /* @__PURE__ */ (0, import_react2.createElement)(
    "button",
    {
      id: "dsh-po-auto",
      type: "button",
      role: "switch",
      "aria-checked": draft.auto === true,
      "aria-labelledby": "dsh-po-auto-label",
      "aria-describedby": "dsh-po-auto-hint",
      className: "dsh-po-switch",
      onClick: handleAuto,
      disabled: locked,
      "data-dsh-po-action": "settings-auto"
    },
    /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-switch-thumb", "aria-hidden": "true" })
  )), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-default-scene" }, "默认场景"), /* @__PURE__ */ (0, import_react2.createElement)(
    "select",
    {
      id: "dsh-po-default-scene",
      className: "dsh-po-select",
      value: draft.selectedGroupId,
      onChange: handleSceneChoice,
      disabled: locked,
      "aria-describedby": "dsh-po-default-scene-hint",
      "data-dsh-po-field": "selectedGroupId"
    },
    /* @__PURE__ */ (0, import_react2.createElement)("option", { value: SMART_GROUP_ID }, SMART_GROUP_LABEL, "（推荐）"),
    draft.groups.filter(isGroupEnabled).map((group) => /* @__PURE__ */ (0, import_react2.createElement)("option", { key: group.id, value: group.id }, group.label.trim() || "新场景（未填写名称）"))
  ), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint", id: "dsh-po-default-scene-hint" }, "「智能场景」会按每次要优化的内容自动选择合适的场景；也可以固定使用某一个已启用的场景。")))), /* @__PURE__ */ (0, import_react2.createElement)("section", { className: "dsh-po-section", "data-dsh-po-section": "iteration", "aria-labelledby": "dsh-po-iteration-title" }, /* @__PURE__ */ (0, import_react2.createElement)("h3", { className: "dsh-po-section-title", id: "dsh-po-iteration-title" }, "提示词专家迭代"), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "只控制「提示词专家」会话的提示词优化与评测迭代，不影响输入框的 ✦ 单次改写。档位只设预算上限，具体测试用例仍需你确认。"), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-fields" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-iteration-profile" }, "全局迭代档位"), /* @__PURE__ */ (0, import_react2.createElement)("select", { id: "dsh-po-iteration-profile", className: "dsh-po-select", value: draft.iterationProfileId, onChange: handleIterationChoice, disabled: locked, "data-dsh-po-field": "iterationProfileId" }, /* @__PURE__ */ (0, import_react2.createElement)("option", { value: "" }, "未指定（首次优化时推荐并询问）"), normalized.iterationProfiles.map((profile) => /* @__PURE__ */ (0, import_react2.createElement)("option", { key: profile.id, value: profile.id }, profile.name, profile.id === RECOMMENDED_ITERATION_PROFILE_ID ? "（推荐）" : "", " · 最多 ", Number.isFinite(maxIterationCalls(profile)) ? maxIterationCalls(profile) : "—", " 次"))), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "每次新的优化先读取此全局设置；未指定时先请你选择并记录。运行中修改只影响下一次优化。")), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field dsh-po-switch-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field-copy" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-label", id: "dsh-po-iteration-quiet-label" }, "免打扰直接运行"), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint", id: "dsh-po-iteration-quiet-hint" }, "默认关闭。开启后按全局档位自动改稿与评测，不再逐次询问档位和测试许可；仍须先确认目的与目标，最终成稿仍交你确认，不自动提交、发布或替换线上提示词。达到预算或停止条件即停。")), /* @__PURE__ */ (0, import_react2.createElement)("button", { id: "dsh-po-iteration-quiet", type: "button", role: "switch", "aria-checked": draft.autoIterateWithoutAsking === true, "aria-labelledby": "dsh-po-iteration-quiet-label", "aria-describedby": "dsh-po-iteration-quiet-hint", className: "dsh-po-switch", onClick: handleAutoIterate, disabled: locked, "data-dsh-po-action": "settings-auto-iterate" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-switch-thumb", "aria-hidden": "true" }))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-section-heading dsh-po-iteration-profiles-head" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-label" }, "档位参数（三个内置档位可编辑，也可新建自定义档位）"), /* @__PURE__ */ (0, import_react2.createElement)("div", null, /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline is-small", onClick: handleAddIterationProfile, disabled: locked, "data-dsh-po-action": "new-iteration-profile" }, /* @__PURE__ */ (0, import_react2.createElement)(PlusIcon, null), "新建档位"), " ", /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline is-small", onClick: handleResetIterationProfiles, disabled: locked, "data-dsh-po-action": "reset-iteration-profiles" }, "恢复内置档位"))), iterationErrors.length > 0 ? /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-error", role: "alert" }, iterationErrors.join(" ")) : null, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-iteration-profiles", "data-dsh-po-iteration-profiles": true }, normalized.iterationProfiles.map((profile) => {
    const calls = maxIterationCalls(profile);
    const active = draft.iterationProfileId === profile.id;
    return /* @__PURE__ */ (0, import_react2.createElement)("div", { key: profile.id, className: `dsh-po-iteration-profile${active ? " is-active" : ""}`, "data-dsh-po-profile": profile.id }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-iteration-identity" }, profile.builtin ? /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-label" }, profile.name, profile.id === RECOMMENDED_ITERATION_PROFILE_ID ? "（推荐）" : "", " · 内置", active ? " · 当前档位" : "") : /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-iteration-name-field" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-hint" }, "自定义档位", active ? " · 当前档位" : ""), /* @__PURE__ */ (0, import_react2.createElement)("input", { className: "dsh-po-select dsh-po-iteration-name-input", "aria-label": "自定义档位名称", value: profile.name, disabled: locked, onChange: (event) => {
      patchIterationProfile(profile.id, "name", event.target.value);
    }, "data-dsh-po-field": "iterationProfileName" }))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-iteration-fields", role: "group", "aria-label": `${profile.name || "自定义档位"}的三个参数` }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-iteration-param" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-iteration-param-label" }, "代表用例数上限"), /* @__PURE__ */ (0, import_react2.createElement)("input", { className: "dsh-po-select dsh-po-iteration-input", type: "number", min: "1", step: "1", value: Number.isFinite(profile.casesMax) ? profile.casesMax : "", disabled: locked, onChange: (event) => {
      patchIterationProfile(profile.id, "casesMax", event.target.value);
    }, "data-dsh-po-field": "casesMax" })), /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-iteration-param" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-iteration-param-label" }, "每例测试轮数"), /* @__PURE__ */ (0, import_react2.createElement)("input", { className: "dsh-po-select dsh-po-iteration-input", type: "number", min: "1", step: "1", value: Number.isFinite(profile.runsPerCase) ? profile.runsPerCase : "", disabled: locked, onChange: (event) => {
      patchIterationProfile(profile.id, "runsPerCase", event.target.value);
    }, "data-dsh-po-field": "runsPerCase" })), /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-iteration-param" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-iteration-param-label" }, "最大迭代次数"), /* @__PURE__ */ (0, import_react2.createElement)("input", { className: "dsh-po-select dsh-po-iteration-input", type: "number", min: "1", step: "1", value: Number.isFinite(profile.maxIterations) ? profile.maxIterations : "", disabled: locked, onChange: (event) => {
      patchIterationProfile(profile.id, "maxIterations", event.target.value);
    }, "data-dsh-po-field": "maxIterations" }))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-iteration-total", "data-dsh-po-max-calls": profile.id, "aria-label": Number.isFinite(calls) ? `最坏调用数：${profile.casesMax} × ${profile.runsPerCase} × ${profile.maxIterations} = ${calls} 次` : "最坏调用数：参数无效" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-iteration-total-label" }, "最坏调用数"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-iteration-formula" }, profile.casesMax, " × ", profile.runsPerCase, " × ", profile.maxIterations, " ="), /* @__PURE__ */ (0, import_react2.createElement)("strong", { className: "dsh-po-iteration-total-value" }, Number.isFinite(calls) ? calls : "参数无效"), Number.isFinite(calls) ? /* @__PURE__ */ (0, import_react2.createElement)("span", null, "次") : null), profile.builtin ? null : /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline is-small dsh-po-iteration-delete", onClick: () => {
      handleDeleteIterationProfile(profile.id);
    }, disabled: locked, "data-dsh-po-action": "delete-iteration-profile" }, "删除档位"));
  })), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "测试调用数 = 代表用例数 × 每例测试轮数 × 迭代次数。轻量档只能发现明显问题，不代表稳定。一次迭代是“优化提示词 → 测试新稿 → 给结论”；超时、失败与重试都计入实际调用。开启免打扰前请确认当前档位最大调用量。当前会话的“仅本次授权”不保存在这里，会话结束即失效。")))), /* @__PURE__ */ (0, import_react2.createElement)("section", { className: "dsh-po-section", "data-dsh-po-section": "customize", "aria-labelledby": "dsh-po-customize-title" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-section-heading" }, /* @__PURE__ */ (0, import_react2.createElement)("h3", { className: "dsh-po-section-title", id: "dsh-po-customize-title" }, "按需定制"), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "默认配置已经可用。想调整改写效果时，再展开对应项目。")), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-disclosures" }, /* @__PURE__ */ (0, import_react2.createElement)(
    Disclosure,
    {
      section: "standard",
      title: "通用改写规则",
      hint: "所有优化共用的基础要求，默认由插件提供。",
      tag: systemIsDefault ? "内置默认" : "已自定义",
      tagTone: systemIsDefault ? "neutral" : "info",
      open: panels.standard,
      onToggle: () => {
        togglePanel("standard");
      },
      action: "toggle-standard"
    },
    /* @__PURE__ */ (0, import_react2.createElement)(
      PromptEditor,
      {
        id: "dsh-po-system-prompt",
        field: "systemPrompt",
        value: draft.systemPrompt,
        help: SYSTEM_HELP,
        count: draft.systemPrompt.length,
        max: MAX_SYSTEM_PROMPT_CHARS,
        error: `通用改写规则不能超过 ${MAX_SYSTEM_PROMPT_CHARS} 个字符。`,
        tooLong: systemTooLong,
        locked,
        onChange: (event) => {
          editPrompt("systemPrompt", event.target.value);
        }
      }
    )
  ), /* @__PURE__ */ (0, import_react2.createElement)(
    Disclosure,
    {
      section: "prompt-groups",
      title: "优化场景",
      hint: "为不同任务准备不同的改写要求；可逐个启用或停用，智能场景只挑选已启用的场景。",
      tag: enabledSceneCount === draft.groups.length ? `${draft.groups.length} 个场景` : `${enabledSceneCount} 个已启用 / ${draft.groups.length} 个场景`,
      tagTone: enabledSceneCount === draft.groups.length ? "neutral" : "info",
      open: panels.scenes,
      onToggle: () => {
        togglePanel("scenes");
      },
      action: "toggle-scenes"
    },
    /* @__PURE__ */ (0, import_react2.createElement)(
      ScenesPanel,
      {
        groups: draft.groups,
        editingId: editingSceneId,
        newSceneId,
        touched,
        errors: groupErrors,
        locked,
        onEdit: handleOpenScene,
        onCloseEditor: () => {
          setEditingSceneId(null);
        },
        onCancelNew: handleCancelNewScene,
        onNew: handleNewScene,
        onDelete: handleDeleteScene,
        onPatch: handlePatchScene,
        onBlurField: handleTouchScene,
        onToggleEnabled: handleToggleSceneEnabled
      }
    )
  ), /* @__PURE__ */ (0, import_react2.createElement)(
    Disclosure,
    {
      section: "expert-prompt",
      title: "提示词专家角色",
      hint: "只用于「提示词专家」会话的角色与工作规则，不影响输入框的 ✦ 优化。",
      tag: expertIsDefault ? "内置默认" : "已自定义",
      tagTone: expertIsDefault ? "neutral" : "info",
      open: panels.expert,
      onToggle: () => {
        togglePanel("expert");
      },
      action: "toggle-expert-prompt"
    },
    /* @__PURE__ */ (0, import_react2.createElement)(
      PromptEditor,
      {
        id: "dsh-po-expert-prompt",
        field: "expertPrompt",
        value: draft.expertPrompt,
        help: EXPERT_HELP,
        count: draft.expertPrompt.length,
        max: MAX_EXPERT_PROMPT_CHARS,
        error: `提示词专家角色不能超过 ${MAX_EXPERT_PROMPT_CHARS} 个字符。`,
        tooLong: expertTooLong,
        locked,
        onChange: (event) => {
          editPrompt("expertPrompt", event.target.value);
        }
      }
    )
  ), /* @__PURE__ */ (0, import_react2.createElement)(
    Disclosure,
    {
      section: "smart-preview",
      title: "智能场景提示词预览",
      hint: "只读查看「智能场景」合并后的完整提示词与字符数；固定其他场景时，实际发送的提示词只包含所选场景。",
      tag: "只读",
      tagTone: "quiet",
      open: panels.preview,
      onToggle: () => {
        togglePanel("preview");
      },
      action: "toggle-preview"
    },
    /* @__PURE__ */ (0, import_react2.createElement)(PreviewPanel, { smartPreview, previewView, onView: setPreviewView })
  ))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-footer" }, /* @__PURE__ */ (0, import_react2.createElement)(
    "button",
    {
      type: "button",
      className: "dsh-po-btn is-save",
      onClick: () => {
        void handleSave();
      },
      disabled: !canSave,
      "aria-busy": saving ? "true" : "false",
      "data-dsh-po-action": "save-settings"
    },
    saving ? "保存中…" : "保存"
  ), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: `dsh-po-save-status ${saveTone}`, role: "status", "data-dsh-po-save-feedback": saveState }, saveMessage), /* @__PURE__ */ (0, import_react2.createElement)(
    "button",
    {
      type: "button",
      className: `dsh-po-reset-trigger${resetConfirmOpen ? " is-armed" : ""}`,
      onClick: openRestoreDefaults,
      disabled: !canRestoreDefaults,
      "aria-haspopup": "dialog",
      "aria-expanded": resetConfirmOpen,
      "aria-controls": "dsh-po-reset-confirm",
      "data-dsh-po-action": "restore-defaults"
    },
    "恢复默认设置…"
  )), resetConfirmOpen ? /* @__PURE__ */ (0, import_react2.createElement)(
    "div",
    {
      id: "dsh-po-reset-confirm",
      className: "dsh-po-reset-confirm",
      role: "alertdialog",
      "aria-modal": "false",
      "aria-labelledby": "dsh-po-reset-confirm-title",
      "aria-describedby": "dsh-po-reset-confirm-desc",
      "data-dsh-po-confirm": "restore-defaults",
      onKeyDown: (event) => {
        if (event.key === "Escape") cancelRestoreDefaults();
      }
    },
    /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-reset-copy" }, /* @__PURE__ */ (0, import_react2.createElement)("h4", { id: "dsh-po-reset-confirm-title" }, "恢复默认设置？"), /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-reset-confirm-desc" }, "将还原内置的通用改写规则、提示词专家角色和场景，移除自定义场景并把默认场景切回「智能场景」。同时把“提示词专家迭代”的三个档位参数恢复内置默认、移除自定义档位、档位选择回到“未指定”，并关闭“免打扰直接运行”。尚未保存的修改也会丢失，此操作无法撤销；输入框自动优化开关不受影响。")),
    /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-reset-actions" }, /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline", onClick: cancelRestoreDefaults, disabled: resetting, autoFocus: true, "data-dsh-po-action": "cancel-restore-defaults" }, "取消"), /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-danger", onClick: () => {
      void confirmRestoreDefaults();
    }, disabled: !writable || resetting, "aria-busy": resetting ? "true" : "false", "data-dsh-po-action": "confirm-restore-defaults" }, resetting ? "恢复中…" : "确认恢复默认"))
  ) : null, resetFeedback === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { role: resetFeedback.tone === "error" ? "alert" : "status", className: `dsh-po-feedback is-${resetFeedback.tone}`, "data-dsh-po-reset-feedback": resetFeedback.tone }, resetFeedback.text));
}

// src/client/settings-styles.js
var SETTINGS_CSS = `
/* Settings: native-looking page rhythm, typography and state notices. */
.dsh-po-settings{display:flex;flex-direction:column;width:100%;min-width:0;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:1.5}
.dsh-po-settings *,.dsh-po-settings *::before,.dsh-po-settings *::after{box-sizing:border-box}
.dsh-po-settings h3,.dsh-po-settings h4,.dsh-po-settings h5,.dsh-po-settings h6,.dsh-po-settings p{margin:0}
.dsh-po-state{padding:16px 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.5}
.dsh-po-state.is-error{color:var(--dsw-alias-state-error-primary)}
.dsh-po-readonly{margin:0 0 12px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-section{display:flex;flex-direction:column;min-width:0}
.dsh-po-section+.dsh-po-section{margin-top:24px}
.dsh-po-section-title{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.5}
.dsh-po-section-heading{display:flex;flex-direction:column;gap:4px}
.dsh-po-fields{display:flex;flex-direction:column;margin-top:4px}
.dsh-po-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-po-fields>.dsh-po-field{padding:12px 0}
.dsh-po-fields>.dsh-po-field+.dsh-po-field{border-top:0.5px solid var(--dsw-alias-border-l2)}
.dsh-po-label{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5}
.dsh-po-label-row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;min-width:0}
.dsh-po-optional{margin-left:4px;color:var(--dsw-alias-label-tertiary);font-size:12px;font-weight:400}
.dsh-po-hint{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-count{flex:none;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;font-variant-numeric:tabular-nums;white-space:nowrap}
.dsh-po-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.5}

/* Settings: switches, inputs and selects share the host's field appearance. */
.dsh-po-switch-field{flex-direction:row;align-items:flex-start;justify-content:space-between;gap:24px}
.dsh-po-field-copy{display:flex;flex:1 1 auto;flex-direction:column;gap:6px;min-width:0}
.dsh-po-switch{position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background .12s ease}
.dsh-po-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary)}
.dsh-po-switch:disabled{cursor:default;opacity:.5}
.dsh-po-switch:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.dsh-po-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-switch-thumb);transition:transform .12s ease,background .12s ease}
.dsh-po-switch[aria-checked="true"] .dsh-po-switch-thumb{transform:translateX(16px);background:var(--dsw-alias-label-primary-foreground)}
.dsh-po-select,.dsh-po-input,.dsh-po-textarea{box-sizing:border-box;width:100%;min-width:0;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.5;outline:none;transition:border-color .15s ease}
.dsh-po-select,.dsh-po-input{height:34px}
.dsh-po-select{display:block;appearance:auto;-webkit-appearance:auto;color-scheme:inherit;cursor:pointer}
.dsh-po-select option{background-color:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}
.dsh-po-textarea{display:block;padding:8px 12px;font-family:inherit;font-size:13px;line-height:1.65;resize:vertical;tab-size:2}
.dsh-po-textarea.is-rule{min-height:240px}
.dsh-po-textarea.is-triggers{min-height:88px;line-height:1.6}
.dsh-po-textarea.is-scene{min-height:150px}
.dsh-po-input::placeholder,.dsh-po-textarea::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
.dsh-po-select:disabled,.dsh-po-input:disabled,.dsh-po-textarea:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}
.dsh-po-input[aria-invalid="true"],.dsh-po-textarea[aria-invalid="true"]{border-color:var(--dsw-alias-state-error-primary)}
.dsh-po-select:focus-visible,.dsh-po-input:focus-visible,.dsh-po-textarea:focus-visible{border-color:var(--dsw-alias-state-business-primary);outline:none}

/* Settings: prompt editors. */
.dsh-po-editor{display:flex;flex-direction:column;gap:8px;min-width:0}
.dsh-po-editor-meta{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.dsh-po-editor-meta .dsh-po-hint{flex:1 1 auto;min-width:0}
.dsh-po-editor-meta .dsh-po-count{padding-top:0}

/* Settings: on-demand disclosures are flat rows with hairlines, not nested cards. */
.dsh-po-disclosures{display:flex;flex-direction:column;margin-top:12px;border-top:0.5px solid var(--dsw-alias-border-l2)}
.dsh-po-disclosure{border-bottom:0.5px solid var(--dsw-alias-border-l2);min-width:0}
.dsh-po-disclosure-head{appearance:none;-webkit-appearance:none;display:flex;align-items:center;justify-content:space-between;gap:16px;width:calc(100% + 20px);margin:0 -10px;padding:12px 10px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .15s ease}
.dsh-po-disclosure-head:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}
.dsh-po-disclosure-copy{display:flex;flex:1 1 auto;flex-direction:column;gap:3px;min-width:0}
.dsh-po-disclosure-title{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5}
.dsh-po-disclosure-hint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.dsh-po-disclosure-meta{display:inline-flex;align-items:center;flex:none;gap:8px}
.dsh-po-chevron{display:block;flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .16s ease}
.dsh-po-chevron.is-open{transform:rotate(180deg)}
.dsh-po-disclosure-panel{display:flex;flex-direction:column;min-width:0;padding:4px 0 18px}
.dsh-po-tag{display:inline-flex;align-items:center;flex:none;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:500;line-height:17px;white-space:nowrap}
.dsh-po-tag.is-neutral{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary)}
.dsh-po-tag.is-quiet{color:var(--dsw-alias-label-tertiary)}
.dsh-po-tag.is-info{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);color:var(--dsw-alias-state-business-primary)}

/* Settings: buttons follow the host's filled save, outline, ghost and danger variants. */
.dsh-po-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:none;height:36px;padding:0 14px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:22px;white-space:nowrap;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease,opacity .15s ease}
.dsh-po-btn:disabled{cursor:not-allowed;opacity:.4}
.dsh-po-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dsh-po-btn.is-small{height:28px;padding:0 10px;border-radius:var(--dsw-radius-sm);font-size:12px;line-height:18px}
.dsh-po-btn.is-outline{border:0.5px solid transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l3))}
.dsh-po-btn.is-text{padding:0 6px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;height:28px}
.dsh-po-btn.is-danger{border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,transparent);background:transparent;color:var(--dsw-alias-state-error-primary)}
.dsh-po-btn.is-save{height:auto;padding:5px 14px;border:1px solid transparent;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3);font-size:13px;font-weight:400;line-height:1.5}
.dsh-po-btn.is-save:disabled{cursor:default;opacity:.4}

/* Settings: iteration profiles keep one profile's standards and total on one compact row. */
.dsh-po-iteration-profiles-head{flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 12px}
.dsh-po-iteration-profiles{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-po-iteration-profile{display:grid;grid-template-columns:minmax(120px,.9fr) minmax(250px,1.8fr) minmax(180px,1.15fr) auto;align-items:center;gap:8px 12px;min-width:0;padding:8px 10px;border:0.5px solid transparent;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);transition:background .15s ease,border-color .15s ease}
.dsh-po-iteration-profile.is-active{border-color:var(--dsw-alias-state-business-primary)}
.dsh-po-iteration-identity{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-po-iteration-identity .dsh-po-label{overflow-wrap:anywhere}
.dsh-po-iteration-name-field{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-po-iteration-name-input{height:28px;padding:0 8px}
.dsh-po-iteration-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;min-width:0}
.dsh-po-iteration-param{display:flex;flex-direction:column;gap:2px;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-iteration-param-label{white-space:nowrap}
.dsh-po-iteration-input{height:30px;padding:0 8px;font-variant-numeric:tabular-nums}
.dsh-po-iteration-total{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 5px;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;font-variant-numeric:tabular-nums}
.dsh-po-iteration-total-label,.dsh-po-iteration-formula{white-space:nowrap}
.dsh-po-iteration-total-value{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.35}
.dsh-po-iteration-delete{align-self:center}

/* Settings: scene directory and its editor; panels use the host's nested-surface token. */
.dsh-po-scenes{display:flex;flex-direction:column;gap:12px;min-width:0}
.dsh-po-scenes-intro{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.dsh-po-scenes-intro .dsh-po-hint{flex:1 1 auto;min-width:0}
.dsh-po-scene-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:8px;margin:0;padding:0;list-style:none}
.dsh-po-scene-entry{display:flex;align-items:center;min-width:0;border:0.5px solid transparent;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);transition:background .15s ease,border-color .15s ease}
.dsh-po-scene-entry.is-disabled{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform)}
.dsh-po-scene-entry.is-editing{border-color:var(--dsw-alias-state-business-primary)}
.dsh-po-scene-row{appearance:none;-webkit-appearance:none;display:flex;align-items:center;justify-content:space-between;gap:10px;flex:1 1 auto;width:auto;min-width:0;padding:10px 4px 10px 12px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.dsh-po-scene-row:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}
.dsh-po-scene-row:disabled{cursor:default;opacity:.5}
.dsh-po-scene-copy{display:flex;flex:1 1 auto;flex-direction:column;gap:2px;min-width:0}
.dsh-po-scene-label{display:flex;align-items:center;gap:6px;min-width:0}
.dsh-po-scene-label strong{min-width:0;overflow:hidden;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5;text-overflow:ellipsis;white-space:nowrap}
.dsh-po-scene-entry.is-disabled .dsh-po-scene-label strong{color:var(--dsw-alias-label-secondary)}
.dsh-po-scene-desc{overflow-wrap:anywhere;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-scene-toggle{display:flex;align-items:center;gap:8px;flex:none;padding:0 12px 0 2px}
.dsh-po-scene-state{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;white-space:nowrap}
.dsh-po-scene-state.is-on{color:var(--dsw-alias-state-success-primary)}
.dsh-po-scene-editor{display:flex;flex-direction:column;gap:12px;min-width:0;padding:16px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform)}
.dsh-po-scene-editor-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.dsh-po-scene-editor-title{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}
.dsh-po-scene-editor-title h5{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.5}
.dsh-po-scene-editor .dsh-po-tag.is-neutral{background:var(--dsw-alias-bg-layer-3)}
.dsh-po-form-grid{display:grid;grid-template-columns:minmax(0,.82fr) minmax(0,1.26fr);gap:12px}
.dsh-po-scene-editor-footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.dsh-po-scene-editor-footer .dsh-po-hint{flex:1 1 180px;min-width:0}

/* Settings: read-only effective-prompt preview. */
.dsh-po-preview{display:flex;flex-direction:column;gap:10px;min-width:0}
.dsh-po-preview-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px}
.dsh-po-preview-facts{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 12px;min-width:0}
.dsh-po-preview-total{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.5;white-space:nowrap;font-variant-numeric:tabular-nums}
.dsh-po-segmented{display:inline-flex;align-items:center;gap:2px;flex:none;padding:2px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform)}
.dsh-po-segmented button{appearance:none;-webkit-appearance:none;height:26px;padding:0 10px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:500;line-height:18px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease}
.dsh-po-segmented button[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}
.dsh-po-segmented button:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dsh-po-preview-body{max-height:360px;overflow:auto;padding:14px 16px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.75;overscroll-behavior:contain}
.dsh-po-preview-body:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dsh-po-readable{display:flex;flex-direction:column;gap:8px;min-width:0}
.dsh-po-readable-heading{margin:4px 0 0;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.6}
.dsh-po-readable-heading:first-child{margin-top:0}
.dsh-po-readable-heading.is-scene{margin-top:8px;font-size:13px}
.dsh-po-readable-heading.is-nested{margin-top:4px;padding-left:12px;color:var(--dsw-alias-label-secondary);font-size:12.5px;font-weight:500}
.dsh-po-readable-heading.is-quoted{margin:0;color:var(--dsw-alias-label-secondary);font-size:12.5px;font-weight:600;line-height:1.65}
.dsh-po-readable-p{color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-po-readable-p.is-label{color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;line-height:1.6}
.dsh-po-readable-list{display:flex;flex-direction:column;gap:4px;margin:0;padding-left:22px;color:var(--dsw-alias-label-primary)}
.dsh-po-readable-list.is-ordered{list-style:decimal}
.dsh-po-readable-list:not(.is-ordered){list-style:disc}
.dsh-po-readable-list li{padding-left:2px;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-po-readable-list li::marker{color:var(--dsw-alias-label-tertiary);font-size:12px;font-variant-numeric:tabular-nums}
.dsh-po-readable-quote{display:flex;flex-direction:column;gap:5px;margin:1px 0 3px;padding:8px 12px;border-left:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 48%,transparent);border-radius:0 var(--dsw-radius-sm) var(--dsw-radius-sm) 0;background:var(--dsw-alias-bg-layer-3)}
.dsh-po-readable-quote .dsh-po-readable-p{color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.7}
.dsh-po-preview-raw{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary);font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12.5px;line-height:1.7;tab-size:2}

/* Settings: footer save, status copy and the explicit restore-defaults command. */
.dsh-po-footer{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;padding-top:16px}
.dsh-po-save-status{flex:1 1 120px;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-save-status.is-success{color:var(--dsw-alias-state-success-primary)}
.dsh-po-save-status.is-error{color:var(--dsw-alias-state-error-primary)}
.dsh-po-reset-trigger{appearance:none;-webkit-appearance:none;flex:none;padding:2px 0;border:0;background:none;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:1.5;cursor:pointer;transition:color .15s ease}
.dsh-po-reset-trigger:disabled{cursor:not-allowed;opacity:.45}
.dsh-po-reset-trigger.is-armed{color:var(--dsw-alias-state-error-primary)}
.dsh-po-reset-trigger:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:3px;border-radius:var(--dsw-radius-sm)}
.dsh-po-reset-confirm{display:flex;flex-direction:column;gap:14px;margin-top:12px;padding:16px;border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 36%,var(--dsw-alias-border-l2));border-radius:var(--dsw-radius-md);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 5%,var(--dsw-alias-bg-module-platform))}
.dsh-po-reset-copy{display:flex;flex-direction:column;gap:4px}
.dsh-po-reset-copy h4{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.5}
.dsh-po-reset-copy p{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}
.dsh-po-reset-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.dsh-po-feedback{margin-top:10px;padding:8px 12px;border-radius:var(--dsw-radius-md);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.dsh-po-feedback.is-success{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent);color:var(--dsw-alias-state-success-primary)}
.dsh-po-feedback.is-error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}

@media (hover:hover){
.dsh-po-disclosure-head:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-po-btn.is-outline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsh-po-btn.is-text:hover:not(:disabled){color:var(--dsw-alias-label-primary)}
.dsh-po-btn.is-danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent)}
.dsh-po-scene-entry:hover:not(.is-disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsh-po-scene-entry.is-editing:hover:not(.is-disabled){background:var(--dsw-alias-bg-layer-3)}
.dsh-po-scene-row:hover:not(:disabled){background:transparent}
.dsh-po-segmented button[aria-pressed="false"]:hover{color:var(--dsw-alias-label-primary)}
.dsh-po-reset-trigger:hover:not(:disabled){color:var(--dsw-alias-state-error-primary)}
}
@media (pointer:coarse){
.dsh-po-select,.dsh-po-input,.dsh-po-textarea{font-size:16px}
}
@media (max-width:640px){
.dsh-po-form-grid{grid-template-columns:minmax(0,1fr)}
.dsh-po-disclosure-head{gap:10px}
.dsh-po-editor-meta{flex-direction:column;gap:4px}
.dsh-po-scenes-intro{flex-direction:column;gap:10px}
.dsh-po-preview-bar{align-items:flex-start;flex-direction:column}
.dsh-po-reset-actions{justify-content:flex-start}
}
@media (max-width:760px){
.dsh-po-iteration-profile{grid-template-columns:minmax(0,1fr) auto;align-items:start}
.dsh-po-iteration-identity{grid-column:1;grid-row:1}
.dsh-po-iteration-delete{grid-column:2;grid-row:1}
.dsh-po-iteration-fields{grid-column:1/-1;grid-row:2}
.dsh-po-iteration-total{grid-column:1/-1;grid-row:3}
}
@media (prefers-reduced-motion:reduce){
.dsh-po-switch,.dsh-po-switch-thumb,.dsh-po-chevron,.dsh-po-disclosure-head,.dsh-po-btn,.dsh-po-iteration-profile,.dsh-po-scene-entry,.dsh-po-scene-row,.dsh-po-segmented button,.dsh-po-select,.dsh-po-input,.dsh-po-textarea,.dsh-po-reset-trigger{transition:none}
}
`;

// src/client/styles.js
var COMPOSER_CSS = `
/* Toolbar and shared auto-optimize switch (composer surface stays untouched). */
.dsh-po-toolbar{display:inline-flex;align-items:center;gap:2px;flex:none;min-width:0}
.dsh-po-action,.dsh-po-auto{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;line-height:20px;font-weight:500;height:28px;padding:0 8px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease}
.dsh-po-action:focus-visible,.dsh-po-auto:focus-visible,.dsh-po-group:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
@media (hover:hover){
.dsh-po-action:not(:disabled):hover,.dsh-po-auto:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
}
.dsh-po-action:disabled,.dsh-po-auto:disabled{opacity:.45;cursor:not-allowed}
.dsh-po-action svg,.dsh-po-auto svg{display:block;flex:none}
.dsh-po-action{width:28px;height:28px;padding:0;flex:none}
.dsh-po-action.is-retry{color:var(--dsw-alias-state-error-primary,#dc2626)}
.dsh-po-auto-track{position:relative;display:inline-block;flex:none;width:24px;height:14px;border-radius:999px;background:var(--dsw-alias-border-l3,rgba(127,127,127,.38));transition:background .16s ease}
.dsh-po-auto-thumb{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.22);transition:transform .16s ease}
.dsh-po-auto.is-on{color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-auto.is-on .dsh-po-auto-track{background:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-auto.is-on .dsh-po-auto-thumb{transform:translateX(10px)}
.dsh-po-toolbar-auto{padding:0 6px;flex:none}
.dsh-po-toolbar-error{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none;border-radius:50%;background:var(--dsw-alias-state-error-primary,#dc2626);color:#fff;font-size:11px;font-weight:700;line-height:16px}
.dsh-po-spinner{display:inline-block;flex:none;width:13px;height:13px;box-sizing:border-box;border:1.8px solid currentColor;border-right-color:transparent;border-radius:50%;animation:dsh-po-spin .8s linear infinite;vertical-align:-2px}
@keyframes dsh-po-spin{to{transform:rotate(360deg)}}
.dsh-po-group{appearance:auto;-webkit-appearance:auto;box-sizing:border-box;flex:none;max-width:120px;height:28px;margin:0;padding:0 2px;border:0;border-radius:7px;background-color:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;font-weight:500;line-height:20px;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease;color-scheme:inherit}
.dsh-po-group:disabled{opacity:.45;cursor:not-allowed}
@media (hover:hover){
.dsh-po-group:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
}
.dsh-po-group option{background-color:var(--dsw-alias-bg-base,#1f1f24);color:var(--dsw-alias-label-primary,#eee)}
@media (prefers-reduced-motion:reduce){
.dsh-po-spinner{animation-duration:1.8s}
.dsh-po-auto-track,.dsh-po-auto-thumb,.dsh-po-action,.dsh-po-auto{transition:none}
}

/* Automatic-send wait: the overlay lives inside [data-composer-card] and takes over its whole surface. */
.dsh-po-lock-anchor{position:absolute;inset:0;height:auto;pointer-events:auto;z-index:30}
.dsh-po-busy{position:absolute;inset:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:12px;min-width:0;padding:18px 22px;border-radius:var(--dsw-radius-panel,16px);background:var(--dsw-specific-input-major,#1c1c20);color:var(--dsw-alias-label-primary,inherit);cursor:progress;outline:none}
.dsh-po-busy:focus-visible{box-shadow:inset 0 0 0 2px var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-busy-spinner{display:inline-block;flex:none;width:20px;height:20px;box-sizing:border-box;border:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 24%,transparent);border-top-color:var(--dsw-alias-state-business-primary,#4d6bfe);border-right-color:var(--dsw-alias-state-business-primary,#4d6bfe);border-radius:50%;color:var(--dsw-alias-state-business-primary,#4d6bfe);animation:dsh-po-spin .8s linear infinite}
.dsh-po-busy-copy{display:flex;flex-direction:column;gap:2px;min-width:0;line-height:18px}
.dsh-po-busy-title{font-size:13.5px;font-weight:600;color:var(--dsw-alias-label-primary,inherit);white-space:nowrap}
.dsh-po-busy-meta{display:flex;align-items:center;gap:6px;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary,#8b8f98);white-space:nowrap;font-variant-numeric:tabular-nums}
.dsh-po-busy-dot{opacity:.65}
.dsh-po-busy-cancel{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:none;height:30px;padding:0 14px;margin-left:4px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12.5px;font-weight:500;line-height:20px;cursor:pointer;transition:background .15s ease,color .15s ease,border-color .15s ease}
.dsh-po-busy-cancel:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-busy-cancel:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
.dsh-po-busy-cancel:disabled{opacity:.45;cursor:not-allowed}
@media (max-width:560px){
.dsh-po-busy{gap:8px 10px;padding:14px 16px;flex-wrap:wrap}
.dsh-po-busy-copy{flex:1 1 170px}
.dsh-po-busy-cancel{height:28px;padding:0 12px}
}
@media (prefers-reduced-motion:reduce){
.dsh-po-busy-spinner{animation-duration:2.4s}
.dsh-po-busy-cancel{transition:none}
}
`;
var CSS = COMPOSER_CSS + SETTINGS_CSS;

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
  const ToolbarEntry = (props) => (0, import_react3.createElement)(PromptOptimizeToolbar, { ...props, controller, form });
  const BusyOverlayEntry = (props) => (0, import_react3.createElement)(PromptOptimizeBusyOverlay, { ...props, controller });
  const SettingsEntry = (props) => (0, import_react3.createElement)(PromptOptimizerSettings, { ...props, controller, form });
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
