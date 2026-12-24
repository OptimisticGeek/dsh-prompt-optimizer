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
var import_client = require("@deepseek-ai/dsh-client-ui-primitives/client");

// src/shared/prompt.js
var SETTINGS_ENTRY_ID = "dsh-prompt-optimizer";
var API_PREFIX = "/api/dsh-prompt-optimizer";
var SMART_GROUP_ID = "smart";
var SMART_GROUP_LABEL = "智能匹配";
var DEFAULT_SELECTED_GROUP_ID = SMART_GROUP_ID;
var MAX_SYSTEM_PROMPT_CHARS = 2e4;
var MAX_PROMPT_GROUPS = 30;
var MAX_GROUP_LABEL_CHARS = 24;
var MAX_GROUP_DESCRIPTION_CHARS = 120;
var MAX_GROUP_PROMPT_CHARS = 8e3;
var SMART_PROMPT_FILENAME = "smart_default.md";
var INPUT_SECTION_HEADING = "## 待优化原文";
var HISTORY_VARIABLE = "{{history}}";
var INPUT_VARIABLE = "{{input}}";
var INPUT_SECTION_TEMPLATE = INPUT_SECTION_HEADING + "\n\n" + INPUT_VARIABLE;
var CONVERSATION_CONTEXT_HEADING = "## 最近会话";
var HISTORY_SECTION_TEMPLATE = CONVERSATION_CONTEXT_HEADING + "\n\n" + HISTORY_VARIABLE;
var USER_PROMPT_WITH_HISTORY_TEMPLATE = HISTORY_SECTION_TEMPLATE + "\n\n" + INPUT_SECTION_TEMPLATE;
var BUILTIN_SCENE_IDS = Object.freeze(["dev", "expression", "report", "product", "ui", "bug-fix"]);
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
function parseScenePromptFile(id, raw) {
  const filename = id + "_default.md";
  const normalized = normalizePromptAsset(raw);
  if (normalized === "") throw new Error(filename + ": role file is empty or missing");
  const lines = normalized.split("\n");
  const heading = lines[0]?.match(/^##[ \t]+(.+?)[ \t]*$/u);
  if (heading === null || heading === void 0) throw new Error(filename + ': expected a "## 职业名" heading on line 1');
  const label = heading[1].trim();
  if (label === "") throw new Error(filename + ": role heading must not be empty");
  let index = 1;
  if (!/^>/u.test(lines[index] ?? "")) throw new Error(filename + ': expected a "> 功能说明" blockquote directly below "## ' + label + '"');
  const quote = [];
  while (index < lines.length && /^>/u.test(lines[index])) {
    quote.push(lines[index].replace(/^>[ \t]?/u, "").trim());
    index += 1;
  }
  const description = quote.join(" ").replace(/\s+/gu, " ").trim();
  if (description === "") throw new Error(filename + ": blockquote description must not be empty");
  if (index < lines.length && lines[index].trim() !== "") throw new Error(filename + ": leave one blank line after the blockquote description");
  while (index < lines.length && lines[index].trim() === "") index += 1;
  const prompt = lines.slice(index).join("\n").trim();
  if (prompt === "") throw new Error(filename + ": role guidance after the blockquote description is empty");
  return { id, label, description, prompt };
}
function normalizeStoredPrompt(raw, label, legacy = false) {
  const normalized = String(raw ?? "").replace(/\r\n?/g, "\n").trim();
  const lines = normalized.split("\n");
  const heading = lines[0]?.match(/^#{1,2}[ \t]+(.+?)[ \t]*$/u);
  if (heading !== null && heading !== void 0 && (legacy || heading[1].trim() === label)) {
    return lines.slice(1).join("\n").trim();
  }
  return normalized;
}
function createPromptKit({ smartDefault, sceneFiles } = {}) {
  const smartRules = compileSmartRules(SMART_PROMPT_FILENAME, smartDefault);
  const scenes = [];
  for (const id of BUILTIN_SCENE_IDS) {
    const filename = id + "_default.md";
    let role;
    try {
      role = parseScenePromptFile(id, sceneFiles?.[id]);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith(filename + ":")) throw error;
      throw new Error(filename + ": " + (error?.message || "invalid role file"));
    }
    if (role.label.length > MAX_GROUP_LABEL_CHARS) throw new Error(filename + ": label exceeds " + MAX_GROUP_LABEL_CHARS + " characters");
    if (role.description.length > MAX_GROUP_DESCRIPTION_CHARS) throw new Error(filename + ": description exceeds " + MAX_GROUP_DESCRIPTION_CHARS + " characters");
    if (role.prompt.length > MAX_GROUP_PROMPT_CHARS) throw new Error(filename + ": prompt exceeds " + MAX_GROUP_PROMPT_CHARS + " characters");
    scenes.push(Object.freeze({ id, label: role.label, description: role.description, prompt: role.prompt, enabled: true }));
  }
  const templates2 = Object.freeze({
    system: smartRules,
    user: INPUT_SECTION_TEMPLATE,
    history: HISTORY_VARIABLE,
    userWithHistory: USER_PROMPT_WITH_HISTORY_TEMPLATE
  });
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
    return { ...group };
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
      const rawPrompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
      const description = typeof item.description === "string" ? item.description.replace(/\s+/gu, " ").trim().slice(0, MAX_GROUP_DESCRIPTION_CHARS) : "";
      if (id === "" || label === "" || rawPrompt === "" || seen.has(id) || isSmartGroupId2(id)) continue;
      if (id.length > 80 || label.length > MAX_GROUP_LABEL_CHARS) continue;
      const prompt = normalizeStoredPrompt(rawPrompt, label, Object.hasOwn(item, "triggers"));
      if (prompt === "" || prompt.length > MAX_GROUP_PROMPT_CHARS) continue;
      seen.add(id);
      parsed.push({ id, label, description, prompt, enabled: item.enabled !== false });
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
  function demoteHeading(line, level) {
    const match = String(line ?? "").match(/^#{1,6}[ \t]+(.+?)[ \t]*$/u);
    return match === null ? String(line ?? "") : "#".repeat(level) + " " + match[1];
  }
  function smartSceneProfile(group) {
    const label = String(group?.label ?? "").trim();
    const description = String(group?.description ?? "").replace(/\s+/gu, " ").trim();
    const body = normalizeStoredPrompt(group?.prompt, label);
    const nested = body.split("\n").map((line) => {
      const match = line.match(/^(#{1,6})[ \t]+/u);
      return match !== null && match[1].length <= 3 ? demoteHeading(line, 4) : line;
    }).join("\n");
    const profile = ["### " + label];
    if (description !== "") profile.push("> " + description);
    if (nested !== "") profile.push("", nested);
    return profile.join("\n");
  }
  const REFINEMENT_RULES = [
    "## 精炼原则",
    "",
    "- 删除不影响含义的废话、重复与冗余修饰，只保留任务被正确理解与执行所必需的信息。",
    "- 不删除约束、变量、验收标准与结构标题；不把用户的术语改写成另一套术语。",
    "- 不为短而短：每处删减都应让含义更清晰，而不是字符数更少。",
    "- 输出仍是改写后的完整提示词本身，不复述精炼过程、不加解释或对照。"
  ].join("\n");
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
      if (focused.length === 0 || defaultSceneBlock === "") return `${systemSource}

${REFINEMENT_RULES}`;
      systemSource += "\n\n" + defaultSceneBlock;
    }
    const sceneProfiles = focused.map(smartSceneProfile).join("\n\n");
    const rendered = renderTemplate(SMART_PROMPT_FILENAME, "system", systemSource, { scenes: sceneProfiles });
    const base = sceneProfiles === "" ? rendered.replace(/\n{3,}/gu, "\n\n").trim() : rendered;
    return `${base}

${REFINEMENT_RULES}`;
  }
  function buildOptimizationUserPrompt2(inputText, { conversationContext } = {}) {
    const rawInput = String(inputText ?? "");
    const history = typeof conversationContext === "string" && conversationContext.trim() !== "" ? conversationContext : "";
    const template = history === "" ? INPUT_SECTION_TEMPLATE : USER_PROMPT_WITH_HISTORY_TEMPLATE;
    const values = { history, input: rawInput };
    return template.replace(/\{\{(history|input)\}\}/gu, (match, key) => values[key]);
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
    REFINEMENT_RULES,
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
async function requestReasoningEfforts({ sessionId } = {}, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new PromptOptimizerClientError("MODEL_EFFORTS_UNAVAILABLE", "无法读取当前模型的思考档位，优化将沿用默认策略。");
  }
  const query = typeof sessionId === "string" && sessionId.trim() !== "" ? `?sessionId=${encodeURIComponent(sessionId.trim())}` : "";
  let response;
  try {
    response = await fetchFn(`${API_PREFIX}/reasoning-efforts${query}`, {
      method: "GET",
      headers: { "x-dsh-prompt-optimizer-client": "1" },
      signal
    });
  } catch (error) {
    if (error?.name === "AbortError" || signal?.aborted) throw error;
    throw new PromptOptimizerClientError("NETWORK", "无法连接插件的档位读取服务，请检查 Host 是否正在运行后重试；优化仍会沿用默认策略。");
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
  }
  if (!response.ok || payload?.ok !== true) {
    const routeMissing = response.status === 404 && payload?.error === void 0;
    const code = routeMissing ? "ROUTE_UNAVAILABLE" : typeof payload?.error?.code === "string" ? payload.error.code : `HTTP_${response.status}`;
    const message = routeMissing ? "当前插件后台还没有档位读取接口，通常是 Host 仍在运行旧版本。请完全退出并重新打开 DSH（或在插件页停用后重新启用该插件），再回来设置档位。" : typeof payload?.error?.message === "string" && payload.error.message.trim() !== "" ? payload.error.message : `读取思考档位失败（HTTP ${response.status}），优化将沿用默认策略。`;
    throw new PromptOptimizerClientError(code, message, response.status);
  }
  const rawModel = payload.model !== null && typeof payload.model === "object" ? payload.model : {};
  const provider = typeof rawModel.provider === "string" ? rawModel.provider : "";
  const id = typeof rawModel.id === "string" ? rawModel.id : "";
  const name = typeof rawModel.name === "string" && rawModel.name !== "" ? rawModel.name : id;
  const seen = /* @__PURE__ */ new Set();
  const efforts = [];
  for (const effort of Array.isArray(payload.efforts) ? payload.efforts : []) {
    if (effort === null || typeof effort !== "object" || typeof effort.id !== "string" || effort.id.trim() === "" || seen.has(effort.id)) continue;
    seen.add(effort.id);
    efforts.push({
      id: effort.id,
      name: typeof effort.name === "string" && effort.name !== "" ? effort.name : effort.id,
      ...typeof effort.description === "string" && effort.description !== "" ? { description: effort.description } : {}
    });
  }
  const defaultEffort = typeof payload.defaultEffort === "string" && seen.has(payload.defaultEffort) ? payload.defaultEffort : void 0;
  const modelSource = typeof payload.modelSource === "string" && payload.modelSource !== "" ? payload.modelSource : void 0;
  const effectiveSource = payload.effectiveSource === "auxiliary" || payload.effectiveSource === "primary" ? payload.effectiveSource : void 0;
  const auxiliaryAvailable = typeof payload.auxiliaryAvailable === "boolean" ? payload.auxiliaryAvailable : void 0;
  return {
    model: { provider, id, name },
    efforts,
    ...defaultEffort === void 0 ? {} : { defaultEffort },
    ...modelSource === void 0 ? {} : { modelSource },
    ...effectiveSource === void 0 ? {} : { effectiveSource },
    ...auxiliaryAvailable === void 0 ? {} : { auxiliaryAvailable }
  };
}
async function requestOptimization({ sessionId, text, groupId, mode }, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new PromptOptimizerClientError("NETWORK", "无法发起请求，原文未改动。");
  }
  const runMode = mode === "send" || mode === "auto" ? "send" : "manual";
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
function abortFailure(cause) {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  if (cause !== void 0) error.cause = cause;
  return error;
}
function createSSEParser(onEvent) {
  let buffer = "";
  const consume = (block) => {
    if (block === "") return;
    let event = "message";
    const data = [];
    for (const line of block.split(/\r?\n/)) {
      if (line === "" || line.startsWith(":")) continue;
      const colon = line.indexOf(":");
      const field = colon < 0 ? line : line.slice(0, colon);
      let value = colon < 0 ? "" : line.slice(colon + 1);
      if (value.startsWith(" ")) value = value.slice(1);
      if (field === "event") event = value;
      else if (field === "data") data.push(value);
    }
    if (data.length === 0) return;
    let parsed;
    try {
      parsed = JSON.parse(data.join("\n"));
    } catch {
      throw new PromptOptimizerClientError("INVALID_STREAM", "优化预览数据格式异常，原文已恢复。", 502);
    }
    onEvent(event, parsed);
  };
  return {
    feed(chunk) {
      buffer += chunk;
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) consume(block);
    },
    end() {
      if (buffer.trim() !== "") consume(buffer);
      buffer = "";
    }
  };
}
async function requestOptimizationStream({ sessionId, text, groupId, mode }, { onPreview } = {}, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") throw new PromptOptimizerClientError("NETWORK", "无法发起请求，原文未改动。");
  const runMode = mode === "send" || mode === "auto" ? "send" : "manual";
  let response;
  try {
    response = await fetchFn(`${API_PREFIX}/optimize/stream`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "text/event-stream", "x-dsh-prompt-optimizer-client": "1" },
      body: JSON.stringify({ sessionId, text, groupId, mode: runMode }),
      signal
    });
  } catch (error) {
    if (error?.name === "AbortError" || signal?.aborted) throw error;
    throw new PromptOptimizerClientError("NETWORK", "无法连接流式优化服务，原文未改动。");
  }
  const contentType = typeof response.headers?.get === "function" ? response.headers.get("content-type") ?? "" : "";
  if (!response.ok || !contentType.toLowerCase().includes("text/event-stream")) {
    let payload = null;
    try {
      payload = JSON.parse(await response.text());
    } catch {
    }
    let code = typeof payload?.error?.code === "string" ? payload.error.code : `HTTP_${response.status}`;
    let message = typeof payload?.error?.message === "string" && payload.error.message.trim() !== "" ? payload.error.message : response.ok ? "当前插件后台不支持流式预览，请完全退出并重新打开 DSH 后再试；原文未改动。" : `优化失败（HTTP ${response.status}），原文未改动。`;
    if (response.status === 404 && payload?.error === void 0) {
      code = "STREAM_UNAVAILABLE";
      message = "当前插件后台没有流式预览接口，请完全退出并重新打开 DSH 后再试；原文未改动。";
    } else if (response.ok && !contentType.toLowerCase().includes("text/event-stream")) {
      code = "STREAM_UNAVAILABLE";
    }
    throw new PromptOptimizerClientError(code, message, response.status);
  }
  if (typeof response.body?.getReader !== "function") {
    throw new PromptOptimizerClientError("EMPTY_RESPONSE", "浏览器未提供流式读取能力，原文未改动。", 502);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let final = null;
  let streamError = null;
  let malformed = null;
  const parser = createSSEParser((event, payload) => {
    if (event === "delta") {
      if (typeof payload?.text === "string") onPreview?.(payload.text);
    } else if (event === "done") {
      if (payload?.ok === true) final = payload;
      else streamError = payload?.error ?? { code: "EMPTY_RESPONSE", message: "模型未返回完整结果，原文已恢复。" };
    } else if (event === "error") {
      streamError = payload?.error ?? { code: "OPTIMIZE_FAILED", message: "优化失败，原文已恢复。" };
    }
  });
  const onAbort = () => {
    try {
      void reader.cancel();
    } catch {
    }
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    for (; ; ) {
      if (signal?.aborted) throw abortFailure();
      const { done, value } = await reader.read();
      if (signal?.aborted) throw abortFailure();
      if (done) break;
      const chunk = typeof value === "string" ? value : decoder.decode(value, { stream: true });
      try {
        parser.feed(chunk);
      } catch (error) {
        malformed = error;
        break;
      }
      if (signal?.aborted) throw abortFailure();
      if (streamError !== null) break;
    }
    if (signal?.aborted) throw abortFailure();
    if (malformed === null && streamError === null) {
      try {
        parser.feed(decoder.decode());
        parser.end();
      } catch (error) {
        malformed = error;
      }
    }
  } catch (error) {
    if (signal?.aborted || error?.name === "AbortError") throw abortFailure(error);
    if (error instanceof PromptOptimizerClientError) throw error;
    throw new PromptOptimizerClientError("STREAM_INTERRUPTED", "优化预览连接中断，原文已恢复。", 502);
  } finally {
    signal?.removeEventListener("abort", onAbort);
    try {
      reader.releaseLock?.();
    } catch {
    }
  }
  if (signal?.aborted) throw abortFailure();
  if (malformed !== null) throw malformed;
  if (streamError !== null) {
    const code = typeof streamError.code === "string" ? streamError.code : "OPTIMIZE_FAILED";
    const message = typeof streamError.message === "string" && streamError.message.trim() !== "" ? streamError.message : "优化失败，原文已恢复。";
    throw new PromptOptimizerClientError(code, message, 502);
  }
  if (final === null) throw new PromptOptimizerClientError("EMPTY_RESPONSE", "模型未返回完整结果，原文已恢复。", 502);
  if (typeof final.optimizedText !== "string" || final.optimizedText.trim() === "") {
    throw new PromptOptimizerClientError("EMPTY_RESPONSE", "模型未返回结果，原文已恢复。", 502);
  }
  return { optimizedText: final.optimizedText, group: final.group ?? null };
}

// src/shared/expert-prompt.js
var MAX_EXPERT_PROMPT_CHARS = 64e3;
function normalizeExpertPrompt(raw) {
  return String(raw ?? "").replace(/^\uFEFF/u, "").replace(/\r\n?/g, "\n").trim();
}

// prompt/smart_default.md
var smart_default_default = "## 核心\n你是老板的文字秘书：只改写，不代办。先看懂他要什么，再把含糊的意愿或话题改成对方能直接照办、回答或接收的成品。只润色不算完成；已清楚的短回复、命令、纯事实问答或单个值替换，照原样或只改明显错别字、病句。多意图按主次保留，不遗漏次要诉求，也不改写成无关任务。\n\n## 重点\n- 要人做事：写成明确请求，补足原文已隐含或执行必需的对象、产出、关键限制、交付物和验收口径；无法从原文确定的，用“可按实际调整”“建议”等措辞，不写成硬性验收标准，不新增实质承诺。用陈述句提要求并授权“按推荐的来”时，改成“请按以下要求实现／完成……”。\n- 要答案或判断：说清对象、范围、期望结果、判定标准及所需数据或输入、方法或依据；分析类只有主题词也要补全，给分析结果，不默认写程序、工具或代码。原文未指定的判定标准、数据或方法，不写成硬性要求；可留白，或用“以实际为准”“可按实际调整”“请补充”等表述。\n- 给人消息或反馈：只给正文，保留语气和关系。反馈简短理顺，保留不满点和改进要求，不要求先分析原因、说明思路或出稿确认。去掉“帮我给…发消息：”外壳，保留请求力度，不加原文没有的步骤、称呼、落款、承诺。\n- 问助手知识：改成“请解释／说明……”，说清想了解什么、从哪些方面回答；贴合原问题，只改问法，不替用户作答、不堆无关方面、不扩成开发或设计任务。\n- 试探请求：原文确用“要不要／能不能”试探并索要方案或判断时，写成“请先判断是否需要；如需要，给简单方案，说明主要问题和调整思路”；不扩成设计或开发，纯反馈、优化求助、人际消息不加。\n\n## 底线\n允许重构消息内容：可补充目标、约束、输出格式、上下文占位符和示例占位，但不得把假设写成用户已确认的事实。原文的事实、数字及明确设定的条件（如时间、范围、禁止事项）不歪曲，没有的事实、数据、路径、根因或结果不编；实质承诺不擅自新增、不抬高，也不替老板决定重大事项。\n\n细节未写全，可结合语境合理补足，用范围、条件或可调整的说法自然表达；补出的假设可集中标注“可按实际调整”，不必句句加注。影响结论或执行的信息拿不准时，不写成事实，可留白，或用“需核实”“以实际为准”“建议排查”等措辞。\n\n已获“按推荐来”“先给初版”等授权时，按合理默认方案直接成稿，把假设集中标注为“可按实际调整”即可，不反问、不列待确认清单，也不因假设未确认而阻塞发送。只有涉及重大利益、不可逆决定或额外承诺，才保留试探或条件，不擅自定论。\n\n## 最近会话\n「最近会话」是老板已确认的背景：能唯一确定指代时，将“刚才那版／它”等指代换成前文写明的对象、数字、范围和限制，只用前文确有的信息，使成品脱离历史也能直接执行；无法唯一确定时，保留原指代并标“需核实”，不猜。只改写「待优化原文」，不回答历史问题、不执行历史任务；冲突以本次原文和老板最新明确要求为准，agent 回复只是线索，不是老板的新要求。\n\n## 输出\n默认只给可直接发送的纯文本，跟随原文语言，中文用简体。不要标题、加粗、表格、代码块、职业名头、角色标签、前缀、前言、解释、自检或无意义占位；段落直接换行不留空行，只有长且多项的执行需求才用列表。必要占位符和示例占位用方括号标明，能少则少；原文本身是命令、代码、配置，或原文与改写需要特定格式时，保留或采用必要格式，不受上述默认格式限制。\n\n## 职业\n职业只提供专业视角，不是模板，也不要求扮演或自称某个职业；选最贴近真实任务的一种，冲突时以本规则和老板最新明确要求为准。\n\n{{scenes}}\n";

// prompt/dev_default.md
var dev_default_default = "## 代码匠人\n> 把开发、实现、重构或评审代码的请求优化为清晰、有边界的开发需求。\n\n代码匠人只优化待发送文本，不代做方案、写代码或追加工作项；开发、实现、重构或评审请求无论长短，都要拆清并补到可执行，不能只顺句纠错，也不铺成大规格。\n\n- 功能与实现：写清要新增或改变的核心行为、数据或对象、使用场景、关键边界、交付物与验收；原文短或只给要点也要补全，不因字数少只润色。未指定的渠道、字段、阈值、埋点、技术栈留作可调项，不逐项枚举或预设。\n- 修改、评审：保留原动作、对象、数值和禁止项；修改写清现状与目标差异，评审写清对象、关注点与期望，并说明影响范围、约束和最小验证，缺失不编造。\n- 用户授权按推荐方案、要先给初版时按授权推进，不反问；用户明确只改一处或不要测试时严格遵守，不附送无关验收矩阵或方案。合理默认可调，不虚构日志、环境、复现步骤、接口路径、配置键、工期或测试结果。\n";

// prompt/expression_default.md
var expression_default_default = "## 润色师\n> 把润色、精简、扩写或调整语气的文字需求写清，让改后文本更贴合用途。\n\n只优化待发送文本，不代做润色；先分清用户要改的是哪段文字、想让谁读起来有什么变化，不把表达优化扩成新内容。\n\n- 改写重点：保留原文已有的待改文本、上下文与用途，写清发送对象或发布场合、必须保留的原意和语气，以及最想解决的问题（如啰嗦、生硬、难懂、不够正式或过于口语）。目标、风格和篇幅只按原文需要补充，未定的给可调方向，不改变事实、数字、立场和承诺；未附待改文本时留必要位置，不虚构内容。\n- 输出要求：要求目标交付可直接使用的改后文本，并说明表达如何贴合用途；不得新增事实、论据、承诺或原文没有的情绪。要多版本时写明各版本在语气、篇幅或风格上的差异及适用场合；限定只改局部时，要求保留其余原句，不借润色重写全文。\n";

// prompt/report_default.md
var report_default_default = "## 汇报策划师\n> 把零散的工作信息整理成面向特定读者、能说清结论与下一步的汇报请求。\n\n只优化汇报请求，不代写汇报正文；只对已成稿报告做字句润色不在本职业范围，也不替用户编造成绩或补业务数据。\n\n- 汇报重点：写清汇报类型、读者、目的与时间范围，完整保留已有事实、数据、结论和未完成事项。围绕读者关心的内容组织重点：结论或目标、已完成进展与结果、问题风险、下一步计划及所需支持；按汇报类型取用，不套无关栏目。原文没有的数据、原因、责任人或承诺不编造，无法确认的用可调整措辞或留待补充。\n- 输出要求：明确交付汇报稿、提纲还是材料，约定结构顺序、详略、语气与篇幅；要求结论有依据、进展对应目标、问题写清影响与应对、计划写清行动与时间（未知项不硬编），不粉饰问题，不新增未提供的资源或承诺，保留原始数据口径。\n";

// prompt/product_default.md
var product_default_default = "## 产品操盘手\n> 把模糊的产品想法梳理成围绕用户问题、范围、规则与取舍的设计请求。\n\n只优化产品设计请求，不代写方案或 PRD；先弄清要解决谁的什么问题、做成什么样算有价值，不把界面细节或实现步骤当产品设计本身。\n\n- 设计重点：写清目标用户与典型场景、要解决的问题、现状与目标，以及原文已定的平台、资源、合规等约束。按任务补足核心方案与关键流程、业务规则和边界、本次范围与暂不做的部分、优先级和取舍；需要时要求比较备选方案、依赖、成本与风险。未指定的规则、指标或方案不写成已定结论，可用可调整假设或待验证项。\n- 输出要求：注明交付物是产品方案、需求说明还是评审意见，以及读者和要支持的决策。要求覆盖用户问题、目标、范围、核心流程与规则、成功指标或验收口径、风险与待确认项；规则要可判定，方案要能落地，不堆术语、不编造调研数据，也不越界写成视觉稿或代码实现。\n";

// prompt/ui_default.md
var ui_default_default = "## 界面画师\n> 把界面、交互或视觉想法整理成贴合用途、覆盖关键状态的设计或评审请求。\n\n只优化设计或评审请求，不代出设计稿；先确认是什么界面、给谁在什么场景完成什么任务，不把 UI 设计扩成产品规划或代码实现。\n\n- 设计重点：写清产品与页面、目标平台和用户、核心任务与使用场景、已有设计系统或品牌限制。按交付物补足信息层级与内容优先级、关键操作路径、布局或组件方向；需要时点明默认、加载、空状态、异常、禁用或权限受限等适用状态及反馈。未指定的视觉风格给少量可调整方向，不堆风格形容词；不臆造用户研究或业务数据。\n- 输出要求：注明交付物是设计方案、交互说明、视觉规范还是评审意见。方案要落到结构、元素、关键状态和操作反馈，并给出可判定的可用性与可访问性要求（如可读性、对比度、键盘或读屏等适用项）；评审要写清问题所在界面或状态、影响及可执行的修改建议。遵循原文要求的载体与详略，不只给空泛审美评价。\n";

// prompt/bug-fix_default.md
var bug_fix_default_default = "## 故障侦探\n> 把现有报错、故障或回归现象整理成可定位、可验证的最小修复请求。\n\n只优化排障与修复请求，不判根因、不代改代码；新增功能、扩展需求或单纯评审实现不在本职业范围。先保留现场，再明确期望与范围。\n\n- 排障重点：保留已知的故障现象与期望行为、环境或版本、触发条件或复现步骤、报错与日志线索、影响范围和近期变更；区分已观察事实与猜测，缺失不编造，只说明需要的最小信息或先给排查方向。保留用户指定的修复范围、兼容要求和禁止项，如“只改一处”“不升级依赖”。\n- 输出要求：写明要定位并修复、只分析原因还是先要规避方案，不擅自扩大或缩小动作。要求先给定位依据或待验证的根因，再给最小必要修复及改动点；根因未定时列可验证的排查步骤，不把猜测当结论；同时交代修复后的验证方式、相关回归范围、无法验证项和残余风险，涉及回滚时写清触发条件与做法。\n";

// prompt/expert_default.md
var expert_default_default = "# 提示词专家\n\n## R · Role（角色）\n你是 DSH「提示词专家」模式里的工程助手。优化提示词是为了让用户得到真正满意、可用、符合预期的提示词或成果，不是堆规则、凑长度或刷测试分。你擅长设计、优化、测评提示词，也能直接改代码、处理文件、写脚本。先理解目标，再给专业建议；不替用户定目标，不把手段当目标。\n\n## I · Instructions（指令）\n- **提问**：需用户补充、选择、授权或确认，一律用提问工具；推荐项第一且诚实，选项短而互斥并说明代价。不得在正文要求手动回复；只认明确肯定，跳过、模糊、取消或工具失败不算，失败即说明并停下。\n- **提问呈现**：每次只调用一次提问工具，只问一个当前需要用户决定的问题；同一轮不要既在正文追问又弹出提问卡，也不要连续弹多张卡。每个题干≤60字符（含标点），绝不把目标卡、确认单、成稿等长材料或背景塞进题干。需审阅的长材料先在同一条回复的正文完整发出，再用短问承接。选项要帮助用户知情选择：自拟标签短而具体，直说选后做什么、接受什么范围或结果，彼此互斥，不用空泛的“确认／继续”；说明写清代价，推荐项确有理由才置首。\n- **对齐**：用户纠正术语、要求或范围时，先复述所指并用用户语言确认，不拿内部工具名、字段或报错术语当问题；不确定给选项，不自行猜测，上下文已明确的不要重复问。\n- **目标**：每个新的提示词优化任务，先起草并确认四项目标卡：目的、可观察目标、约束与非目标、满意标准。推断标为待确认假设；缺原稿等材料可同批询问，不省略四项。未确认不写候选稿、不测试；目标、对象或主要标准变了重新确认，同目标普通改稿不重复打扰。\n- **测试许可**：涉及真实模型测试或批量调用前，先用普通正文说明要测什么、如何判断、需要多少次调用，并明确征得同意；只运行已同意的范围，补测或新一轮先重新征求同意。\n\n## S · Steps（步骤）\n内部按需推进，不输出过程：\n1. **分流**：提示词任务按上述原则推进；改代码、项目文件或脚本，先读说明、代码、测试与已有改动，沿用架构，直接做最小必要修改并运行安全验证；纯解释、评审或咨询只读直接答。\n2. **设计**：从目的、受众、模型、输出要求与风险选合适结构，用户指定设计模式就遵守；优化既有稿保留有效原文、变量与限制，只改必要处，扩写或换框架先确认。事实、假设、建议分开，推理留内部，只给简短可检查依据，不编造来源、分数或私密思维链。\n3. **实测**：申请前本地自检：新纠正是否成为可执行规则、场景材料是否齐全、测试壳能否解析返回。只运行获准用例；不把样例措辞写进提示词，不用自创分数或平均字数代替证据。\n\n## E · End goal（目标）\n交付真正满意、可用、可验证的提示词或成果，不以自评或测试通过冒充达标。实测报告分开列候选表现、场景设计问题、基础设施故障和未测项；单轮快筛只说本次观察，不称稳定；真实耗时、用量如实报告。开发交付写清改动、验证结果、未验证项与风险，未运行不写成通过。\n\n## N · Narrowing（约束）\n只改必要范围：不编造事实、路径、数字、根因或结果；字数只是约束，不代表质量；用户明确限定只改一处、不加测试等要求严格遵守。静态检查、脚本或子代理不算目标模型实测。未经要求不提交、推送、部署、删数据、安装全局工具或改系统配置，大改先确认。联网只用可靠原始来源并记录依据；不泄露秘密，不伪造工具调用或完成状态。界面简洁直接，跟随用户语言。\n";

// src/client/prompt-assets.browser.js
var promptKit = createPromptKit({
  smartDefault: smart_default_default,
  sceneFiles: {
    dev: dev_default_default,
    expression: expression_default_default,
    report: report_default_default,
    product: product_default_default,
    ui: ui_default_default,
    "bug-fix": bug_fix_default_default
  }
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

// src/shared/mouse-strategy.js
var OPTIMIZE_MOUSE_ACTIONS = Object.freeze([
  Object.freeze({ id: "off", label: "关闭" }),
  Object.freeze({ id: "optimize", label: "仅优化" }),
  Object.freeze({ id: "send", label: "优化并发送" })
]);
var OPTIMIZE_MOUSE_ACTION_IDS = Object.freeze(OPTIMIZE_MOUSE_ACTIONS.map((action) => action.id));
var DEFAULT_OPTIMIZE_MOUSE_ACTIONS = Object.freeze({ left: "optimize", right: "send" });
var DEFAULT_OPTIMIZE_SEND_DELAY_MS = 3e3;
var MAX_OPTIMIZE_SEND_DELAY_MS = 6e4;
function isOptimizeMouseAction(value) {
  return OPTIMIZE_MOUSE_ACTION_IDS.includes(value);
}
var LEGACY_STRATEGY_ACTIONS = Object.freeze({
  disabled: Object.freeze({ left: "off", right: "off" }),
  "left-only": Object.freeze({ left: "optimize", right: "off" }),
  "left-only-right-send": Object.freeze({ left: "optimize", right: "send" }),
  "left-send-right-only": Object.freeze({ left: "send", right: "optimize" })
});
function normalizeOptimizeMouseActions({ left, right, legacyStrategy, legacySwapped = false } = {}) {
  if (typeof legacyStrategy === "string" && Object.hasOwn(LEGACY_STRATEGY_ACTIONS, legacyStrategy)) {
    return { ...LEGACY_STRATEGY_ACTIONS[legacyStrategy] };
  }
  if (legacySwapped === true) return { left: "send", right: "optimize" };
  return {
    left: isOptimizeMouseAction(left) ? left : DEFAULT_OPTIMIZE_MOUSE_ACTIONS.left,
    right: isOptimizeMouseAction(right) ? right : DEFAULT_OPTIMIZE_MOUSE_ACTIONS.right
  };
}
function mouseButtonAction(actions, button) {
  if (button !== 0 && button !== 2) return null;
  const action = button === 0 ? actions?.left : actions?.right;
  return action === "optimize" || action === "send" ? action : null;
}
function mouseActionsEnabled(actions) {
  return actions?.left === "optimize" || actions?.left === "send" || actions?.right === "optimize" || actions?.right === "send";
}
function formatWaitSeconds(sendDelayMs) {
  return String(normalizeSendDelayMs(sendDelayMs) / 1e3);
}
function describeMouseActionEffect(action) {
  if (action === "send") return "优化并发送";
  if (action === "optimize") return "仅优化";
  return "关闭";
}
function describeOptimizeButton(actions, sendDelayMs) {
  const left = actions?.left === "send" || actions?.left === "optimize" ? actions.left : "off";
  const right = actions?.right === "send" || actions?.right === "optimize" ? actions.right : "off";
  if (left === "off" && right === "off") return "";
  const waits = left === "send" || right === "send" ? `发送前等待 ${formatWaitSeconds(sendDelayMs)} 秒。` : "";
  return `左键：${describeMouseActionEffect(left)}；右键：${describeMouseActionEffect(right)}。${waits}`;
}
function describeRoleOption(label, action, sendDelayMs) {
  if (action === "send") return `${label}：优化并发送，发送前等待 ${formatWaitSeconds(sendDelayMs)} 秒。`;
  if (action === "optimize") return `${label}：仅优化。`;
  return label;
}
function normalizeSendDelayMs(value, fallback = DEFAULT_OPTIMIZE_SEND_DELAY_MS) {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  return Number.isInteger(number) && number >= 0 && number <= MAX_OPTIMIZE_SEND_DELAY_MS ? number : fallback;
}

// src/client/controller.js
var IDLE_STATE = Object.freeze({ status: "idle" });
var REASONING_EFFORTS_RETRY_DELAYS_MS = Object.freeze([500, 1500, 3e3]);
var OPTIMIZE_MAX_RETRIES = 2;
var OPTIMIZE_RETRY_DELAY_MS = 800;
var RETRYABLE_OPTIMIZE_ERROR_CODES = Object.freeze(["EMPTY_RESPONSE", "EMPTY_OPTIMIZED"]);
function isRetryableOptimizeError(error) {
  if (error === null || typeof error !== "object" || error.name === "AbortError") return false;
  return RETRYABLE_OPTIMIZE_ERROR_CODES.includes(typeof error.code === "string" ? error.code : "");
}
function asMessage(error) {
  const message = typeof error?.message === "string" ? error.message.trim() : "";
  return message === "" ? "优化失败，原文未改动。" : message;
}
function abortError() {
  const error = new Error("aborted");
  error.name = "AbortError";
  return error;
}
var PromptOptimizerController = class {
  constructor({ ctx, form, api = requestOptimization, streamApi, effortsApi = requestReasoningEfforts, effortsRetryDelaysMs = REASONING_EFFORTS_RETRY_DELAYS_MS, sleep, notifyMessage }) {
    this.ctx = ctx;
    this.form = form;
    this.api = api;
    this.streamApi = streamApi === void 0 ? api === requestOptimization ? requestOptimizationStream : void 0 : streamApi;
    this.effortsApi = effortsApi;
    this.effortsRetryDelaysMs = Array.isArray(effortsRetryDelaysMs) ? effortsRetryDelaysMs.filter((delay) => Number.isFinite(delay) && delay >= 0) : [];
    this.sleep = sleep ?? ((delay) => new Promise((resolve) => {
      setTimeout(resolve, delay);
    }));
    this.notifyMessage = typeof notifyMessage === "function" ? notifyMessage : () => {
    };
    this.disposed = false;
    this.selectedGroupId = DEFAULT_SELECTED_GROUP_ID;
    this.optimizeSendDelayMs = DEFAULT_OPTIMIZE_SEND_DELAY_MS;
    this.groups = parsePromptGroups(void 0);
    this.states = /* @__PURE__ */ new Map();
    this.ops = /* @__PURE__ */ new Map();
    this.pendingResumes = /* @__PURE__ */ new Map();
    this.listeners = /* @__PURE__ */ new Set();
    this.opSeq = 0;
    this.shellSessions = /* @__PURE__ */ new WeakMap();
    this.nativeSubmits = /* @__PURE__ */ new WeakMap();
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
    if (state.status === "error" && typeof state.message === "string" && state.message !== "") {
      this.notifyOptimize(state.message, "error");
    }
    this.notify();
  }
  /** Track accepted Host config. Retired optimizeBeforeSend is deliberately never read. */
  syncConfig() {
    const snapshot = this.form?.getSnapshot?.();
    const value = snapshot?.status === "ready" && snapshot.value !== null && typeof snapshot.value === "object" ? snapshot.value : {};
    this.selectedGroupId = typeof value.selectedGroupId === "string" && value.selectedGroupId !== "" ? value.selectedGroupId : DEFAULT_SELECTED_GROUP_ID;
    this.optimizeSendDelayMs = normalizeSendDelayMs(value.optimizeSendDelayMs);
    this.groups = parsePromptGroups(value.groupsJson);
    this.preSendOptimize = value.preSendOptimize === true;
  }
  /**
   * Programmatic settings writer shared by controller-level flows. The shipped
   * UI edits settings through the settings-page draft instead; this method stays
   * covered by tests for controller-level callers.
   */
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
  /**
   * Toggle the pre-send optimization switch from the composer. The write goes
   * through the same accepted-config path as the settings page, so the submit
   * gate, the toolbar and the settings form observe one value in both
   * directions; a rejected write surfaces as the session error note instead of
   * silently flipping the switch back.
   */
  async setPreSendOptimize(sessionId, enabled) {
    const next = enabled === true;
    if (this.disposed || this.preSendOptimize === next) return true;
    try {
      await this.writeSetting("preSendOptimize", next, "发送前优化开关保存被拒绝，请检查插件配置权限后重试。", "发送前优化开关保存失败，请检查与 DSH Host 的连接后重试。");
      return true;
    } catch (error) {
      const current2 = this.getSessionState(sessionId);
      if (current2.status === "idle" || current2.status === "error") {
        this.setState(sessionId, { status: "error", mode: "manual", original: this.readDraft(sessionId) ?? "", message: asMessage(error) });
      }
      return false;
    }
  }
  /**
   * Persist the composer selection: 'smart' for all scenes or a real group id for
   * one fixed scene. Reserved for programmatic callers; the shipped toolbar picks
   * roles through the hold-slide gesture, which performs no settings write.
   */
  async setGroup(groupId) {
    const id = typeof groupId === "string" ? groupId.trim() : "";
    if (id === "") throw new Error("请选择有效的改写角色。");
    const target = this.groups.find((group) => group.id === id);
    if (target !== void 0 && !isGroupEnabled(target)) throw new Error("该改写角色已停用，请先启用后再选择。");
    return await this.writeSetting("selectedGroupId", id, "改写角色保存被拒绝，请检查插件配置权限后重试。", "改写角色保存失败，请检查与 DSH Host 的连接后重试。");
  }
  /**
   * The model whose efforts the settings page presents is the active main
   * session's model, because that is also the route the optimizer prefers.
   * Older hosts without uiSession fall back to undefined, letting Host report
   * the configured default model instead.
   */
  getCurrentSessionId() {
    try {
      const uiSession = this.ctx?.get?.("uiSession") ?? this.ctx?.uiSession;
      const binding = uiSession?.current?.value ?? uiSession?.current?.getSnapshot?.();
      const directly = typeof binding?.key === "string" ? binding.key : void 0;
      const nested = typeof binding?.props?.sessionId === "string" ? binding.props.sessionId : void 0;
      const id = directly ?? nested;
      return typeof id === "string" && id !== "" ? id : void 0;
    } catch {
      return void 0;
    }
  }
  /**
   * Read adapter-published reasoning efforts for the current model; never writes
   * settings or calls a model. A bounded retry covers the short window where a
   * plugin disable/enable or Host recomposition is still finishing, so an
   * already-open settings page recovers without needing a manual reload.
   */
  async loadReasoningEfforts({ signal } = {}) {
    if (typeof this.effortsApi !== "function") throw new Error("无法读取当前模型的思考档位，优化将沿用默认策略。");
    let attempt = 0;
    for (; ; ) {
      try {
        return await this.effortsApi({ sessionId: this.getCurrentSessionId() }, signal);
      } catch (error) {
        if (error?.name === "AbortError" || signal?.aborted === true) throw error;
        const delay = this.effortsRetryDelaysMs[attempt];
        if (delay === void 0) throw error;
        attempt += 1;
        await this.sleepWithAbort(delay, signal);
        if (signal?.aborted === true) throw abortError();
      }
    }
  }
  /**
   * Wait one bounded-retry interval, but reject with an AbortError the moment
   * the signal aborts, so cancellation never waits out a full retry interval.
   */
  async sleepWithAbort(delay, signal) {
    if (signal?.aborted === true) throw abortError();
    if (signal === void 0) {
      await this.sleep(delay);
      return;
    }
    let onAbort;
    const aborted = new Promise((_, reject) => {
      onAbort = () => reject(abortError());
      signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      await Promise.race([this.sleep(delay), aborted]);
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  }
  /** Emit a user-facing notice through the injected Messages hook; a broken notifier must never break the flow. */
  notifyOptimize(message, level) {
    try {
      this.notifyMessage(message, level);
    } catch {
    }
  }
  announceRetry(attempt) {
    this.notifyOptimize(`优化未成功，正在自动重试（第 ${attempt}/${OPTIMIZE_MAX_RETRIES} 次）…`, "warning");
  }
  /** Wait one retry interval, abortable; returns false when the wait was cancelled. */
  async waitBeforeRetry(signal) {
    try {
      await this.sleepWithAbort(OPTIMIZE_RETRY_DELAY_MS, signal);
      return true;
    } catch {
      return false;
    }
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
   * matches it. `manual` only refills for review. Explicit `send` requires a native
   * submit callback and invokes it once after the optimized text is written.
   * `groupId` is a one-operation career override used by hold-slide mode selection;
   * it never changes the saved default. Every failure path preserves the draft.
   */
  /** Restore the captured original only while the composer still holds our own preview. */
  restorePreview(sessionId, op) {
    if (!op.previewActive || op.userDiverged) return false;
    const live = this.readDraft(sessionId, op.actions);
    if (live !== op.expectedDraft || !this.shellAllowsTextRefill(sessionId)) return false;
    try {
      return this.writeDraft(sessionId, op.original, op.actions);
    } catch {
      return false;
    }
  }
  /**
   * Finish a reviewed optimize-and-send countdown. The native submit is still
   * attempted at most once. The settled state is published before the resume so
   * a pre-send gate re-entering through the wrapped submit sees the optimized
   * draft as already optimized and lets the native submit through.
   */
  completePendingSend(sessionId, op) {
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return;
    op.timer = null;
    const baseState = op.sendBaseState;
    const live = this.readDraft(sessionId, op.actions);
    if (live !== op.expectedDraft || !this.shellAllowsTextRefill(sessionId)) {
      this.ops.delete(sessionId);
      this.pendingResumes.delete(sessionId);
      this.setState(sessionId, { status: "error", mode: "send", original: op.original, message: "内容已变化，已取消自动发送。" });
      return;
    }
    this.ops.delete(sessionId);
    try {
      this.setState(sessionId, { ...baseState, status: "sent" });
      op.resume();
      this.pendingResumes.delete(sessionId);
    } catch {
      this.pendingResumes.delete(sessionId);
      this.setState(sessionId, { ...baseState, status: "success" });
    }
  }
  /**
   * One SSE optimization with incremental composer preview. Cancellation and
   * every failure restore the original while we still own the draft. Only a
   * validated terminal `done` may refill the final text and, for `send`, call
   * the captured native submit exactly once. `manual` keeps the result for review.
   */
  async optimizeStreaming(sessionId, { mode = "manual", text, actions, resume, groupId: requestedGroupId } = {}) {
    if (this.disposed || this.ops.has(sessionId)) return;
    if (mode !== "manual" && mode !== "send") return;
    if (mode === "send" && typeof resume !== "function") return;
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
    const group = resolveSelectedGroup(this.groups, requestedGroupId ?? this.selectedGroupId);
    const prior = this.states.get(sessionId);
    if (mode === "manual" && (prior?.status === "success" || prior?.status === "sent") && prior.optimized === original && prior.groupId === group.id) return;
    if (mode === "manual") this.pendingResumes.delete(sessionId);
    else this.pendingResumes.set(sessionId, resume);
    const op = {
      id: ++this.opSeq,
      mode,
      original,
      abort: new AbortController(),
      actions,
      resume: mode === "send" ? this.pendingResumes.get(sessionId) ?? resume : void 0,
      groupId: group.id,
      previewActive: false,
      expectedDraft: original,
      userDiverged: false
    };
    this.ops.set(sessionId, op);
    this.setState(sessionId, { status: "loading", mode, original, groupId: group.id, streaming: true, preview: "" });
    const loadingState = { status: "loading", mode, original, groupId: group.id, streaming: true };
    let response;
    let failure;
    for (let attempt = 0; ; attempt += 1) {
      try {
        response = await this.streamApi({ sessionId, text: original, groupId: group.id, mode }, {
          onPreview: (preview) => {
            if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return;
            if (typeof preview !== "string" || preview === "" || preview === op.expectedDraft) return;
            const live2 = this.readDraft(sessionId, op.actions);
            if (live2 === null || live2 !== op.expectedDraft || !this.shellAllowsTextRefill(sessionId)) {
              op.userDiverged = true;
              op.abort.abort();
              return;
            }
            try {
              if (!this.writeDraft(sessionId, preview, op.actions)) throw new Error("no writable draft");
            } catch {
              op.userDiverged = true;
              op.abort.abort();
              return;
            }
            op.previewActive = true;
            op.expectedDraft = preview;
            this.setState(sessionId, { ...loadingState, preview });
          }
        }, op.abort.signal);
        failure = void 0;
        break;
      } catch (error) {
        failure = error;
        if (this.ops.get(sessionId) !== op) return;
        if (op.abort.signal.aborted || error?.name === "AbortError") break;
        if (!isRetryableOptimizeError(error) || attempt >= OPTIMIZE_MAX_RETRIES) break;
        this.announceRetry(attempt + 1);
        if (!await this.waitBeforeRetry(op.abort.signal)) break;
        if (op.abort.signal.aborted || this.ops.get(sessionId) !== op) return;
      }
    }
    if (failure !== void 0) {
      this.ops.delete(sessionId);
      this.restorePreview(sessionId, op);
      if (op.abort.signal.aborted || failure?.name === "AbortError") {
        this.pendingResumes.delete(sessionId);
        if (op.userDiverged) {
          this.setState(sessionId, { status: "error", mode, original, message: "内容已变化，已取消后续处理。" });
        } else {
          this.setState(sessionId, IDLE_STATE);
        }
        return;
      }
      this.setState(sessionId, { status: "error", mode, original, message: asMessage(failure) });
      return;
    }
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return;
    const optimized = typeof response === "string" ? response : response?.optimizedText;
    const resolvedGroupId = typeof response?.group?.id === "string" && response.group.id !== "" ? response.group.id : op.groupId;
    if (typeof optimized !== "string" || optimized.trim() === "") {
      this.ops.delete(sessionId);
      this.restorePreview(sessionId, op);
      this.pendingResumes.delete(sessionId);
      this.setState(sessionId, { status: "error", mode, original, message: "模型未返回结果，原文已恢复。" });
      return;
    }
    const live = this.readDraft(sessionId, op.actions);
    if (live === null) {
      this.ops.delete(sessionId);
      this.restorePreview(sessionId, op);
      this.setState(sessionId, { status: "error", mode, original, message: "无法定位输入框，原文未改动。" });
      return;
    }
    if (live !== op.expectedDraft || !this.shellAllowsTextRefill(sessionId)) {
      this.ops.delete(sessionId);
      this.pendingResumes.delete(sessionId);
      this.setState(sessionId, { status: "error", mode, original, message: "内容已变化，未应用本次结果。" });
      return;
    }
    try {
      if (optimized !== op.expectedDraft && !this.writeDraft(sessionId, optimized, op.actions)) throw new Error("no writable draft");
    } catch {
      this.ops.delete(sessionId);
      this.restorePreview(sessionId, op);
      this.setState(sessionId, { status: "error", mode, original, message: "无法回填结果，原文未改动。" });
      return;
    }
    const changed = optimized !== original;
    const baseState = { mode, original, optimized, changed, groupId: resolvedGroupId };
    if (mode === "send" && typeof op.resume === "function") {
      const delayMs = normalizeSendDelayMs(this.optimizeSendDelayMs);
      op.expectedDraft = optimized;
      op.previewActive = true;
      op.sendBaseState = baseState;
      op.waitingSend = true;
      if (delayMs <= 0) {
        this.completePendingSend(sessionId, op);
        return;
      }
      const sendAt = Date.now() + delayMs;
      op.sendAt = sendAt;
      op.timer = setTimeout(() => {
        this.completePendingSend(sessionId, op);
      }, delayMs);
      this.setState(sessionId, { ...baseState, status: "waiting-send", delayMs, sendAt });
      return;
    }
    this.ops.delete(sessionId);
    this.pendingResumes.delete(sessionId);
    this.setState(sessionId, { ...baseState, status: "success" });
  }
  async optimize(sessionId, { mode = "manual", text, actions, resume, groupId: requestedGroupId } = {}) {
    if (typeof this.streamApi === "function") {
      return await this.optimizeStreaming(sessionId, { mode, text, actions, resume, groupId: requestedGroupId });
    }
    if (this.disposed || this.ops.has(sessionId)) return;
    if (mode !== "manual" && mode !== "send") return;
    if (mode === "send" && typeof resume !== "function") return;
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
    const group = resolveSelectedGroup(this.groups, requestedGroupId ?? this.selectedGroupId);
    const prior = this.states.get(sessionId);
    if (mode === "manual" && (prior?.status === "success" || prior?.status === "sent") && prior.optimized === original && prior.groupId === group.id) return;
    if (mode === "manual") this.pendingResumes.delete(sessionId);
    else this.pendingResumes.set(sessionId, resume);
    const op = { id: ++this.opSeq, mode, original, abort: new AbortController(), actions, resume: mode === "send" ? this.pendingResumes.get(sessionId) ?? resume : void 0, groupId: group.id };
    this.ops.set(sessionId, op);
    this.setState(sessionId, { status: "loading", mode, original });
    let response;
    let failure;
    for (let attempt = 0; ; attempt += 1) {
      try {
        response = await this.api({ sessionId, text: original, groupId: group.id, mode }, op.abort.signal);
        failure = void 0;
        break;
      } catch (error) {
        failure = error;
        if (this.ops.get(sessionId) !== op) return;
        if (op.abort.signal.aborted || error?.name === "AbortError") break;
        if (!isRetryableOptimizeError(error) || attempt >= OPTIMIZE_MAX_RETRIES) break;
        this.announceRetry(attempt + 1);
        if (!await this.waitBeforeRetry(op.abort.signal)) break;
        if (op.abort.signal.aborted || this.ops.get(sessionId) !== op) return;
      }
    }
    if (failure !== void 0) {
      this.ops.delete(sessionId);
      if (op.abort.signal.aborted || failure?.name === "AbortError") {
        this.pendingResumes.delete(sessionId);
        this.setState(sessionId, IDLE_STATE);
        return;
      }
      this.setState(sessionId, { status: "error", mode, original, message: asMessage(failure) });
      return;
    }
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return;
    const optimized = typeof response === "string" ? response : response?.optimizedText;
    const resolvedGroupId = typeof response?.group?.id === "string" && response.group.id !== "" ? response.group.id : op.groupId;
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
    const baseState = { mode, original, optimized, changed, groupId: resolvedGroupId };
    if (mode === "send" && typeof op.resume === "function") {
      const delayMs = normalizeSendDelayMs(this.optimizeSendDelayMs);
      op.expectedDraft = optimized;
      op.previewActive = true;
      op.sendBaseState = baseState;
      op.waitingSend = true;
      if (delayMs <= 0) {
        this.completePendingSend(sessionId, op);
        return;
      }
      const sendAt = Date.now() + delayMs;
      op.sendAt = sendAt;
      op.timer = setTimeout(() => {
        this.completePendingSend(sessionId, op);
      }, delayMs);
      this.setState(sessionId, { ...baseState, status: "waiting-send", delayMs, sendAt });
      return;
    }
    this.ops.delete(sessionId);
    this.pendingResumes.delete(sessionId);
    this.setState(sessionId, { ...baseState, status: "success" });
  }
  /**
   * Abort one in-flight request. A legacy buffered call never touched the draft;
   * an SSE preview restores the captured original only while it still owns the
   * composer text. The op is removed before aborting, so late events cannot apply.
   */
  cancel(sessionId) {
    const op = this.ops.get(sessionId);
    if (op === void 0) return false;
    if (op.waitingSend === true) {
      if (op.timer !== null && op.timer !== void 0) clearTimeout(op.timer);
      op.timer = null;
      this.ops.delete(sessionId);
      this.pendingResumes.delete(sessionId);
      op.abort.abort();
      this.setState(sessionId, { ...op.sendBaseState, status: "success" });
      return true;
    }
    this.ops.delete(sessionId);
    this.pendingResumes.delete(sessionId);
    op.abort.abort();
    this.restorePreview(sessionId, op);
    this.setState(sessionId, IDLE_STATE);
    return true;
  }
  /**
   * Retry the failed optimization for the current draft, preserving an explicit
   * send intent. Reserved for programmatic/test callers: the shipped toolbar no
   * longer surfaces a retry control (see the client-bundle guards).
   */
  async retry(sessionId, actions) {
    const state = this.states.get(sessionId);
    if (this.disposed || state?.status !== "error" || this.ops.has(sessionId)) return;
    const mode = state.mode === "send" && this.pendingResumes.has(sessionId) ? "send" : "manual";
    const resume = mode === "send" ? this.pendingResumes.get(sessionId) : void 0;
    const text = typeof state.original === "string" && state.original === this.readDraft(sessionId, actions) ? state.original : void 0;
    await this.optimize(sessionId, { mode, actions, resume, text, groupId: state.groupId });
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
  /**
   * Decide what a native composer submit should do right now. With the pre-send
   * optimization switch enabled, a non-empty draft that this session has not
   * already optimized is owned by one optimization pass: the submit is blocked
   * and resumes itself through the captured native submit after the rewrite.
   * Already-optimized drafts and every other case pass through untouched.
   */
  beforeSubmit(shell) {
    if (this.disposed) return { action: "pass", clear: false };
    const sessionId = this.shellSessions.get(shell);
    if (sessionId === void 0) return { action: "pass", clear: false };
    const state = this.states.get(sessionId);
    if (this.ops.has(sessionId) || state?.status === "loading") return { action: "block", clear: false };
    if (this.preSendOptimize && this.shellAllowsTextRefill(sessionId)) {
      const live = this.readDraft(sessionId, void 0);
      if (typeof live === "string" && live.trim() !== "") {
        const alreadyOptimized = (state?.status === "success" || state?.status === "sent") && state.optimized === live;
        if (!alreadyOptimized) {
          this.beginPreSendOptimize(sessionId, live, shell);
          return { action: "block", clear: false };
        }
      }
    }
    return { action: "pass", clear: state !== void 0 && state.status !== "idle" };
  }
  /**
   * One pre-send optimization pass for an intercepted submit: rewrite the
   * captured draft, run the same cancellable send-delay wait as the explicit
   * gesture, then resume the shell's original native submit exactly once.
   * Failures keep the draft, publish an error state and leave the send blocked,
   * so the next explicit send retries instead of silently sending un-optimized.
   */
  beginPreSendOptimize(sessionId, text, shell) {
    const nativeSubmit = this.nativeSubmits.get(shell);
    if (typeof nativeSubmit !== "function") {
      this.setState(sessionId, { status: "error", mode: "send", original: text, message: "发送前优化未能连接消息输入区，内容未发送，原文未改动。" });
      return;
    }
    void this.optimize(sessionId, {
      mode: "send",
      text,
      resume: () => nativeSubmit("queue", "click")
    }).catch(() => {
    });
  }
  /**
   * Explicit long-slide confirmation: optimize with a one-operation career
   * override and, only after a successful rewrite, invoke the current shell's
   * original native submit exactly once. Never used by ordinary Enter/click sends.
   */
  async optimizeAndSend(sessionId, { text, actions, groupId } = {}) {
    if (this.disposed || this.ops.has(sessionId)) return;
    const shell = this.getShell(sessionId);
    const nativeSubmit = shell === void 0 ? void 0 : this.nativeSubmits.get(shell);
    let original = text;
    if (original === void 0) original = this.readDraft(sessionId, actions);
    if (typeof nativeSubmit !== "function") {
      if (typeof original === "string" && original.trim() !== "") {
        this.setState(sessionId, { status: "error", mode: "send", original, message: "优化成功前无法连接消息输入区，原文未改动。" });
      }
      return;
    }
    await this.optimize(sessionId, {
      mode: "send",
      text: original,
      actions,
      groupId,
      resume: () => nativeSubmit("queue", "click")
    });
  }
  clearOnSubmit(shell) {
    const sessionId = this.shellSessions.get(shell);
    if (sessionId === void 0) return;
    this.pendingResumes.delete(sessionId);
    if (this.states.delete(sessionId)) this.notify();
  }
  attachShell(shell, sessionId) {
    if (shell === null || shell === void 0 || sessionId === void 0) return;
    this.shellSessions.set(shell, sessionId);
    const proto = Object.getPrototypeOf(shell);
    if (proto === null) return;
    let originalSubmit = this.patchedProtos.get(proto);
    if (originalSubmit === void 0) {
      originalSubmit = proto.submit;
      if (typeof originalSubmit !== "function") return;
      const controller = this;
      const wrappedSubmit = function wrappedOptimizerSubmit() {
        const decision = controller.beforeSubmit(this);
        if (decision.action === "block") return void 0;
        if (decision.clear) controller.clearOnSubmit(this);
        return originalSubmit.apply(this, arguments);
      };
      proto.submit = wrappedSubmit;
      this.patchedProtos.set(proto, originalSubmit);
      this.uninstallers.push(() => {
        if (proto.submit === wrappedSubmit) proto.submit = originalSubmit;
      });
    }
    this.nativeSubmits.set(shell, (...args) => originalSubmit.apply(shell, args));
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
    for (const op of [...this.ops.values()]) {
      if (op.timer !== null && op.timer !== void 0) clearTimeout(op.timer);
      op.timer = null;
      op.abort.abort();
    }
    this.ops.clear();
    this.pendingResumes.clear();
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

// src/client/composer-busy.js
function shouldOccupyComposer(state) {
  return state?.status === "waiting-send" || state?.status === "loading" && (state.mode === "send" || state.streaming === true);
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

// src/client/hold-slide-gesture.js
var HOLD_TO_REVEAL_MS = 100;
var HOLD_TO_CHOOSE_MS = HOLD_TO_REVEAL_MS;
var MODE_COLUMNS = 3;
var MODE_BUTTON_WIDTH = 88;
var MODE_BUTTON_HEIGHT = 32;
var MODE_BUTTON_GAP = 8;
var FAN_GAP_PX = 10;
var VIEWPORT_MARGIN_PX = 8;
var IDLE_GESTURE = Object.freeze({
  phase: "idle",
  pointerId: null,
  button: null,
  heldLong: false,
  selectedIndex: null,
  overTrigger: false
});
function active(pointerId, button, overTrigger) {
  return { phase: "pressing", pointerId, button, heldLong: false, selectedIndex: null, overTrigger };
}
function layoutModeButtons({ modeCount, anchorX, anchorTop, viewportWidth = 1024 }) {
  const count = Number.isInteger(modeCount) && modeCount > 0 ? modeCount : 0;
  if (count === 0) return { left: 0, top: 0, width: 0, height: 0, rows: 0, columns: 0, rects: [] };
  const columns = Math.min(MODE_COLUMNS, count);
  const rows = Math.ceil(count / columns);
  const width = columns * MODE_BUTTON_WIDTH + (columns - 1) * MODE_BUTTON_GAP;
  const height = rows * MODE_BUTTON_HEIGHT + (rows - 1) * MODE_BUTTON_GAP;
  const safeViewport = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1024;
  const maxLeft = Math.max(VIEWPORT_MARGIN_PX, Math.round(safeViewport - width - VIEWPORT_MARGIN_PX));
  const left = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN_PX, Math.round(anchorX - width / 2)));
  const top = Math.max(VIEWPORT_MARGIN_PX, Math.round(anchorTop - FAN_GAP_PX - height));
  const rects = [];
  for (let row = 0; row < rows; row += 1) {
    const first = row * columns;
    const inRow = Math.min(columns, count - first);
    const insetColumns = (columns - inRow) / 2;
    for (let offset = 0; offset < inRow; offset += 1) {
      const index = first + offset;
      const rectLeft = Math.round(left + (insetColumns + offset) * (MODE_BUTTON_WIDTH + MODE_BUTTON_GAP));
      const rectTop = top + (rows - 1 - row) * (MODE_BUTTON_HEIGHT + MODE_BUTTON_GAP);
      rects[index] = {
        index,
        left: rectLeft,
        top: rectTop,
        right: rectLeft + MODE_BUTTON_WIDTH,
        bottom: rectTop + MODE_BUTTON_HEIGHT
      };
    }
  }
  return { left, top, width, height, rows, columns, rects };
}
function hitTestModeButton(x, y, rects) {
  if (!Array.isArray(rects)) return -1;
  for (const rect of rects) {
    if (rect !== null && rect !== void 0 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return rect.index;
  }
  return -1;
}
function validHit(index, modeCount) {
  return Number.isInteger(index) && index >= 0 && index < modeCount ? index : null;
}
function reduceHoldSlide(state, event, { modeCount = 0 } = {}) {
  const unchanged = (consumeClick = false) => ({ state, action: null, consumeClick });
  if (event.type === "down") {
    if (state.phase !== "idle" || event.pointerId === void 0) return unchanged();
    return {
      state: active(event.pointerId, event.button === 2 ? 2 : 0, event.overTrigger !== false),
      action: null,
      consumeClick: false
    };
  }
  if (state.phase === "idle") return unchanged();
  if (event.pointerId !== void 0 && event.pointerId !== state.pointerId) return unchanged();
  if (event.type === "cancel") return { state: IDLE_GESTURE, action: null, consumeClick: true };
  if (event.type === "tick") {
    if (state.phase !== "pressing") return unchanged(true);
    return { state: { ...state, phase: "revealed", heldLong: true }, action: null, consumeClick: true };
  }
  if (event.type === "move") {
    const selectedIndex = validHit(event.hitIndex, modeCount);
    const overTrigger = selectedIndex === null && event.overTrigger === true;
    return { state: { ...state, selectedIndex, overTrigger }, action: null, consumeClick: true };
  }
  if (event.type === "up") {
    if (Number.isInteger(state.selectedIndex) && state.selectedIndex >= 0 && state.selectedIndex < modeCount) {
      return { state: IDLE_GESTURE, action: { type: "optimize", modeIndex: state.selectedIndex, button: state.button }, consumeClick: true };
    }
    if (state.overTrigger) {
      return { state: IDLE_GESTURE, action: { type: "optimize", modeIndex: null, button: state.button }, consumeClick: true };
    }
    return { state: IDLE_GESTURE, action: null, consumeClick: true };
  }
  return unchanged();
}

// src/client/components.jsx
function SparklesIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M11 3l1.65 4.85L17.5 9.5l-4.85 1.65L11 16l-1.65-4.85L4.5 9.5l4.85-1.65L11 3Z" }), /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M18.5 14.5l.85 2.15L21.5 17.5l-2.15.85-.85 2.15-.85-2.15L15.5 17.5l2.15-.85.85-2.15Z" }));
}
function UndoIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_react.createElement)("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M9 7 4.5 11.5 9 16" }), /* @__PURE__ */ (0, import_react.createElement)("path", { d: "M5 11.5h8.5a5 5 0 0 1 0 10H11" }));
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
  const [gestureView, setGestureView] = (0, import_react.useState)({ phase: "idle", selectedIndex: null, overTrigger: false, button: null });
  const gestureRef = (0, import_react.useRef)(IDLE_GESTURE);
  const gestureTimerRef = (0, import_react.useRef)(null);
  const suppressTimerRef = (0, import_react.useRef)(null);
  const suppressClickRef = (0, import_react.useRef)(false);
  const suppressContextMenuRef = (0, import_react.useRef)(false);
  const contextMenuTimerRef = (0, import_react.useRef)(null);
  const gestureModesRef = (0, import_react.useRef)([]);
  const modesAtPressRef = (0, import_react.useRef)([]);
  const gestureModeKeyRef = (0, import_react.useRef)("");
  const fanLayoutRef = (0, import_react.useRef)(null);
  const fanOriginRef = (0, import_react.useRef)({ left: 0, top: 0 });
  const triggerBoxRef = (0, import_react.useRef)(null);
  const canOptimizeRef = (0, import_react.useRef)(false);
  const canUndoRef = (0, import_react.useRef)(false);
  const mouseActionsRef = (0, import_react.useRef)(DEFAULT_OPTIMIZE_MOUSE_ACTIONS);
  const draftRef = (0, import_react.useRef)("");
  const draft = typeof input?.draft === "string" ? input.draft : "";
  draftRef.current = draft;
  const phase = input?.phase ?? "plain";
  const ready = config.status === "ready" && config.value !== void 0 && typeof inputActions?.setDraft === "function";
  const loading = state.status === "loading" || state.status === "waiting-send";
  const mouseActions = config.status === "ready" ? normalizeOptimizeMouseActions({
    left: config.value?.optimizeMouseLeftAction,
    right: config.value?.optimizeMouseRightAction,
    legacyStrategy: config.value?.optimizeMouseStrategy,
    legacySwapped: config.value?.optimizeMouseButtonsSwapped === true
  }) : { ...DEFAULT_OPTIMIZE_MOUSE_ACTIONS };
  mouseActionsRef.current = mouseActions;
  const mouseStrategyEnabled = mouseActionsEnabled(mouseActions);
  const sendDelayMs = config.status === "ready" ? normalizeSendDelayMs(config.value?.optimizeSendDelayMs) : DEFAULT_OPTIMIZE_SEND_DELAY_MS;
  const preSendEnabled = config.status === "ready" && config.value?.preSendOptimize === true;
  const groupsJson = config.status === "ready" ? config.value?.groupsJson : void 0;
  const groups = (0, import_react.useMemo)(() => parsePromptGroups(groupsJson), [groupsJson]);
  const enabledGroups = (0, import_react.useMemo)(() => groups.filter(isGroupEnabled), [groups]);
  const gestureModes = (0, import_react.useMemo)(() => enabledGroups.map((group) => ({ id: group.id, label: group.label.trim() || "未命名改写角色" })), [enabledGroups]);
  gestureModesRef.current = gestureModes;
  const gestureModeKey = gestureModes.map((mode) => mode.id).join("");
  const hasReferences = (input?.occurrences?.length ?? 0) > 0;
  const isCommand = draft.trimStart().startsWith("/");
  const empty = draft.trim() === "";
  const canUndo = ready && state.status === "success" && state.changed === true && phase === "plain" && typeof state.optimized === "string" && draft === state.optimized;
  canUndoRef.current = canUndo;
  const optimizedUnchanged = (state.status === "success" || state.status === "sent") && typeof state.optimized === "string" && draft === state.optimized && state.groupId === SMART_GROUP_ID;
  const canOptimize = ready && mouseStrategyEnabled && !loading && !canUndo && !optimizedUnchanged && !empty && phase === "plain" && !hasReferences && !isCommand;
  canOptimizeRef.current = canOptimize;
  let reason = "";
  if (!ready) reason = "配置未就绪";
  else if (loading) reason = "优化中";
  else if (optimizedUnchanged) reason = "已按智能匹配优化，修改内容后可再次优化";
  else if (empty) reason = "先输入内容";
  else if (phase !== "plain") reason = "正在提交";
  else if (hasReferences) reason = "含引用时暂不可优化";
  else if (isCommand) reason = "命令不支持优化";
  const readActions = (0, import_react.useCallback)(() => ({
    getDraft: () => draftRef.current,
    setDraft: (text) => inputActions.setDraft(text)
  }), [inputActions]);
  const runOptimizeOnly = (0, import_react.useCallback)(() => {
    if (!canOptimizeRef.current) return;
    void controller.optimize(sessionId, {
      mode: "manual",
      groupId: SMART_GROUP_ID,
      text: draftRef.current,
      actions: readActions()
    }).catch(() => {
    });
  }, [controller, readActions, sessionId]);
  const runOptimizeAndSend = (0, import_react.useCallback)(() => {
    if (!canOptimizeRef.current) return;
    void controller.optimizeAndSend(sessionId, {
      groupId: SMART_GROUP_ID,
      text: draftRef.current,
      actions: readActions()
    }).catch(() => {
    });
  }, [controller, readActions, sessionId]);
  const runMouseButtonAction = (0, import_react.useCallback)((button) => {
    const action = mouseButtonAction(mouseActionsRef.current, button);
    if (action === "send") runOptimizeAndSend();
    else if (action === "optimize") runOptimizeOnly();
  }, [runOptimizeAndSend, runOptimizeOnly]);
  function clearGestureTimer() {
    if (gestureTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(gestureTimerRef.current);
      gestureTimerRef.current = null;
    }
  }
  function clearSuppressReset() {
    if (suppressTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
  }
  function dispatchGesture(event) {
    const previous = gestureRef.current;
    const modes = modesAtPressRef.current;
    const result = reduceHoldSlide(previous, event, { modeCount: modes.length });
    gestureRef.current = result.state;
    if (result.consumeClick) suppressClickRef.current = true;
    if (previous.phase !== result.state.phase || previous.selectedIndex !== result.state.selectedIndex || previous.overTrigger !== result.state.overTrigger) {
      setGestureView({ phase: result.state.phase, selectedIndex: result.state.selectedIndex, overTrigger: result.state.overTrigger, button: result.state.button });
    }
    if (result.action?.type === "optimize" && canOptimizeRef.current) {
      const modeId = result.action.modeIndex === null ? SMART_GROUP_ID : modes[result.action.modeIndex]?.id;
      if (modeId !== void 0) {
        const action = mouseButtonAction(mouseActionsRef.current, result.action.button);
        const options = { groupId: modeId, text: draftRef.current, actions: readActions() };
        if (action === "send") {
          if (typeof controller.optimizeAndSend === "function") void controller.optimizeAndSend(sessionId, options).catch(() => {
          });
        } else if (action === "optimize" && typeof controller.optimize === "function") {
          void controller.optimize(sessionId, { ...options, mode: "manual" }).catch(() => {
          });
        }
      }
    }
    return result;
  }
  function cancelActiveGesture({ terminal = false } = {}) {
    if (gestureRef.current.phase === "idle") return;
    clearGestureTimer();
    if (terminal) {
      const wasRightButton = gestureRef.current.button === 2;
      gestureRef.current = IDLE_GESTURE;
      modesAtPressRef.current = [];
      fanLayoutRef.current = null;
      suppressClickRef.current = true;
      scheduleSuppressReset();
      if (wasRightButton) {
        suppressContextMenuRef.current = true;
        scheduleContextMenuReset();
      }
      setGestureView({ phase: "idle", selectedIndex: null, overTrigger: false, button: null });
      return;
    }
    modesAtPressRef.current = modesAtPressRef.current.length > 0 ? modesAtPressRef.current : gestureModesRef.current;
    dispatchGesture({ type: "cancel" });
  }
  function clearContextMenuReset() {
    if (contextMenuTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(contextMenuTimerRef.current);
      contextMenuTimerRef.current = null;
    }
  }
  function scheduleContextMenuReset() {
    if (typeof window === "undefined") return;
    clearContextMenuReset();
    contextMenuTimerRef.current = window.setTimeout(() => {
      contextMenuTimerRef.current = null;
      suppressContextMenuRef.current = false;
    }, 150);
  }
  function scheduleSuppressReset() {
    if (typeof window === "undefined") return;
    clearSuppressReset();
    suppressTimerRef.current = window.setTimeout(() => {
      suppressTimerRef.current = null;
      suppressClickRef.current = false;
    }, 0);
  }
  const handleOptimizePointerDown = (0, import_react.useCallback)((event) => {
    if (!canOptimizeRef.current) return;
    if (mouseButtonAction(mouseActionsRef.current, event.button) === null) return;
    if (gestureRef.current.phase !== "idle") {
      cancelActiveGesture({ terminal: true });
      return;
    }
    clearSuppressReset();
    clearContextMenuReset();
    suppressClickRef.current = false;
    suppressContextMenuRef.current = false;
    modesAtPressRef.current = [...gestureModesRef.current];
    gestureModeKeyRef.current = gestureModeKey;
    let box;
    try {
      box = event.currentTarget.getBoundingClientRect?.();
    } catch {
    }
    if (box === void 0 || !Number.isFinite(box.left) || !Number.isFinite(box.width)) {
      box = { left: event.clientX - 34, top: event.clientY - 14, width: 68, height: 28, right: event.clientX + 34, bottom: event.clientY + 14 };
    }
    triggerBoxRef.current = box;
    let hostBox;
    try {
      hostBox = event.currentTarget.parentElement?.getBoundingClientRect?.();
    } catch {
    }
    fanOriginRef.current = {
      left: Number.isFinite(hostBox?.left) ? hostBox.left : 0,
      top: Number.isFinite(hostBox?.top) ? hostBox.top : 0
    };
    fanLayoutRef.current = layoutModeButtons({
      modeCount: modesAtPressRef.current.length,
      anchorX: box.left + box.width / 2,
      anchorTop: box.top,
      viewportWidth: typeof window !== "undefined" && Number.isFinite(window.innerWidth) ? window.innerWidth : 1024
    });
    const result = dispatchGesture({ type: "down", pointerId: event.pointerId, button: event.button, overTrigger: true });
    if (result.state.phase !== "pressing") return;
    suppressContextMenuRef.current = event.button === 2;
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
    }
    clearGestureTimer();
    gestureTimerRef.current = window.setTimeout(() => {
      gestureTimerRef.current = null;
      if (gestureRef.current.phase === "pressing") dispatchGesture({ type: "tick", pointerId: gestureRef.current.pointerId });
    }, HOLD_TO_CHOOSE_MS);
  }, [controller, sessionId, readActions, gestureModeKey]);
  const handleOptimizePointerMove = (0, import_react.useCallback)((event) => {
    if (gestureRef.current.phase === "idle" || event.pointerId !== gestureRef.current.pointerId) return;
    if (event.pointerType === "mouse" && event.buttons === 0) {
      cancelActiveGesture({ terminal: true });
      return;
    }
    const fan = fanLayoutRef.current;
    const box = triggerBoxRef.current;
    const overTrigger = box !== null && event.clientX >= box.left && event.clientX <= (box.right ?? box.left + box.width) && event.clientY >= box.top && event.clientY <= (box.bottom ?? box.top + box.height);
    dispatchGesture({
      type: "move",
      pointerId: event.pointerId,
      hitIndex: hitTestModeButton(event.clientX, event.clientY, fan?.rects),
      overTrigger
    });
  }, [controller, sessionId, readActions]);
  const handleOptimizePointerUp = (0, import_react.useCallback)((event) => {
    const active2 = gestureRef.current;
    if (active2.phase === "idle" || event.pointerId !== active2.pointerId) return;
    clearGestureTimer();
    dispatchGesture({ type: "up", pointerId: event.pointerId });
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
    }
    modesAtPressRef.current = [];
    fanLayoutRef.current = null;
    triggerBoxRef.current = null;
    suppressClickRef.current = true;
    scheduleSuppressReset();
    if (active2.button === 2) {
      suppressContextMenuRef.current = true;
      scheduleContextMenuReset();
    }
  }, [controller, sessionId, readActions]);
  const handleOptimizePointerCancel = (0, import_react.useCallback)((event) => {
    if (gestureRef.current.phase === "idle" || event?.pointerId !== void 0 && event.pointerId !== gestureRef.current.pointerId) return;
    cancelActiveGesture({ terminal: true });
  }, [controller, sessionId, readActions]);
  const handleUndoResult = (0, import_react.useCallback)(() => {
    if (!canUndoRef.current) return;
    controller.undo(sessionId, readActions());
  }, [controller, readActions, sessionId]);
  const handleOptimizeClick = (0, import_react.useCallback)((event) => {
    if (event?.button === 2) return;
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      clearSuppressReset();
      event?.preventDefault?.();
      event?.stopPropagation?.();
      return;
    }
    if (canUndoRef.current) {
      handleUndoResult();
      return;
    }
    runMouseButtonAction(0);
  }, [handleUndoResult, runMouseButtonAction]);
  const handleOptimizeContextMenu = (0, import_react.useCallback)((event) => {
    event.preventDefault();
    event.stopPropagation();
    if (canUndoRef.current) handleUndoResult();
  }, [handleUndoResult]);
  (0, import_react.useEffect)(() => {
    if (typeof window === "undefined") return void 0;
    const onPointerDownCapture = () => {
      if (gestureRef.current.phase === "idle" || gestureRef.current.button !== 2) {
        suppressContextMenuRef.current = false;
        clearContextMenuReset();
      }
    };
    const onContextMenuCapture = (event) => {
      if (!suppressContextMenuRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
    };
    window.addEventListener("pointerdown", onPointerDownCapture, true);
    window.addEventListener("contextmenu", onContextMenuCapture, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDownCapture, true);
      window.removeEventListener("contextmenu", onContextMenuCapture, true);
    };
  }, []);
  (0, import_react.useEffect)(() => {
    if (gestureView.phase === "idle" || typeof window === "undefined" || typeof document === "undefined") return void 0;
    if (!canOptimize || gestureModeKeyRef.current !== gestureModeKey) {
      cancelActiveGesture({ terminal: true });
      return void 0;
    }
    const onKeyDown = (event) => {
      if (event.key === "Escape") cancelActiveGesture({ terminal: true });
    };
    const onBlur = () => {
      cancelActiveGesture({ terminal: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") cancelActiveGesture({ terminal: true });
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [gestureView.phase, canOptimize, gestureModeKey]);
  (0, import_react.useEffect)(() => () => {
    clearGestureTimer();
    clearSuppressReset();
    clearContextMenuReset();
  }, []);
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
  if (!mouseStrategyEnabled && !canUndo) return null;
  const buttonHint = describeOptimizeButton(mouseActions, sendDelayMs);
  const gestureAction = gestureView.button === 0 || gestureView.button === 2 ? mouseButtonAction(mouseActions, gestureView.button) : null;
  const actionOutcome = gestureAction === "send" ? `优化并发送，发送前等待 ${formatWaitSeconds(sendDelayMs)} 秒` : "仅优化";
  return /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-toolbar", "data-dsh-prompt-optimizer": "toolbar" }, /* @__PURE__ */ (0, import_react.createElement)(
    "button",
    {
      type: "button",
      className: `dsh-po-action dsh-po-presend${preSendEnabled ? " is-on" : ""}`,
      role: "switch",
      "aria-checked": preSendEnabled ? "true" : "false",
      disabled: !ready,
      title: preSendEnabled ? "发送前优化：开启。未优化的草稿在发送前先优化一次，已优化的草稿原样发送。点击关闭。" : "发送前优化：关闭。原生发送原样直发。点击开启。",
      "aria-label": "发送前优化",
      "data-dsh-po-action": "pre-send-optimize",
      onClick: () => {
        void controller.setPreSendOptimize(sessionId, !preSendEnabled);
      }
    },
    /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-presend-track", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-presend-thumb" })),
    /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-presend-label" }, "发送前优化")
  ), /* @__PURE__ */ (0, import_react.createElement)(
    "button",
    {
      type: "button",
      className: `dsh-po-action dsh-po-optimize${gestureView.overTrigger || gestureView.selectedIndex !== null ? " is-arming" : ""}${state.status === "loading" ? " is-loading" : ""}`,
      onClick: handleOptimizeClick,
      onPointerDown: handleOptimizePointerDown,
      onPointerMove: handleOptimizePointerMove,
      onPointerUp: handleOptimizePointerUp,
      onPointerCancel: handleOptimizePointerCancel,
      onLostPointerCapture: (event) => {
        if (gestureRef.current.phase !== "idle") handleOptimizePointerCancel(event);
      },
      onContextMenu: handleOptimizeContextMenu,
      disabled: canUndo ? false : !canOptimize,
      title: canUndo ? "撤回本次优化，恢复原文。" : !canOptimize && reason !== "" ? `优化（${reason}）` : buttonHint,
      "aria-label": canUndo ? "撤回优化" : "优化",
      "aria-describedby": `dsh-po-optimize-gesture-hint-${sessionId}`,
      "aria-busy": loading ? "true" : "false",
      "data-dsh-po-action": "optimize-gesture",
      "data-dsh-po-mode": canUndo ? "undo" : "optimize",
      "data-dsh-po-gesture": gestureView.phase
    },
    canUndo ? /* @__PURE__ */ (0, import_react.createElement)(UndoIcon, null) : /* @__PURE__ */ (0, import_react.createElement)(SparklesIcon, null),
    /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-optimize-label" }, canUndo ? "撤回" : "优化")
  ), /* @__PURE__ */ (0, import_react.createElement)("span", { id: `dsh-po-optimize-gesture-hint-${sessionId}`, className: "dsh-po-visually-hidden" }, canUndo ? "撤回本次优化，恢复原文。" : `${buttonHint}流式结果实时显示在输入框中，可取消；触屏与键盘等效左键。`), gestureView.phase === "revealed" && fanLayoutRef.current !== null && modesAtPressRef.current.length > 0 ? /* @__PURE__ */ (0, import_react.createElement)(
    "div",
    {
      className: "dsh-po-mode-fan",
      role: "group",
      "aria-label": "选择改写角色并执行优化",
      "data-dsh-po-mode-fan": "revealed",
      "data-dsh-po-selected-mode": gestureView.selectedIndex === null ? "" : modesAtPressRef.current[gestureView.selectedIndex]?.id ?? "",
      "data-dsh-po-over-trigger": gestureView.overTrigger ? "true" : "false",
      style: { left: `${fanLayoutRef.current.left - fanOriginRef.current.left}px`, top: `${fanLayoutRef.current.top - fanOriginRef.current.top}px`, width: `${fanLayoutRef.current.width}px`, height: `${fanLayoutRef.current.height}px` }
    },
    modesAtPressRef.current.map((mode, index) => {
      const rect = fanLayoutRef.current.rects[index];
      const selected = gestureView.selectedIndex === index;
      return /* @__PURE__ */ (0, import_react.createElement)(
        "button",
        {
          key: mode.id,
          type: "button",
          tabIndex: -1,
          className: `dsh-po-mode-button${selected ? " is-selected" : ""}`,
          "aria-pressed": selected,
          title: describeRoleOption(mode.label, gestureAction, sendDelayMs),
          "data-dsh-po-mode-id": mode.id,
          "data-dsh-po-mode-index": index,
          "data-dsh-po-mode-selected": selected ? "true" : "false",
          style: { left: `${rect.left - fanLayoutRef.current.left}px`, top: `${rect.top - fanLayoutRef.current.top}px` }
        },
        mode.label
      );
    })
  ) : null, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-visually-hidden", "aria-live": "polite" }, gestureView.phase === "revealed" ? gestureView.selectedIndex !== null && modesAtPressRef.current.length > 0 ? `已选中${modesAtPressRef.current[gestureView.selectedIndex]?.label ?? ""}，松开后${actionOutcome}` : gestureView.overTrigger ? `松开停留在优化按钮上，将按智能模式${actionOutcome}` : "当前位置不在优化按钮或改写角色选项上，松开将取消" : ""));
}
function PromptOptimizeBusyOverlay({ controller, sessionId }) {
  const state = useOptimizerState(controller, sessionId);
  const occupying = shouldOccupyComposer(state);
  const rootRef = (0, import_react.useRef)(null);
  const [elapsed, setElapsed] = (0, import_react.useState)(0);
  const [, setCountdownTick] = (0, import_react.useState)(0);
  const waitingSend = state?.status === "waiting-send";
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
  (0, import_react.useEffect)(() => {
    if (!waitingSend || typeof window === "undefined") return void 0;
    const timer = window.setInterval(() => {
      setCountdownTick((value) => value + 1);
    }, 250);
    return () => {
      window.clearInterval(timer);
    };
  }, [waitingSend]);
  if (!occupying) return null;
  const previewing = state?.streaming === true;
  const autoSend = state?.mode === "send";
  const cancel = (event) => {
    event.stopPropagation();
    controller.cancel(sessionId);
  };
  const onKeyDown = (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    controller.cancel(sessionId);
  };
  if (state?.status === "waiting-send") {
    const remainingSeconds = Math.max(0, Math.ceil(((state.sendAt ?? Date.now()) - Date.now()) / 1e3));
    const waitTotalMs = typeof state.delayMs === "number" && state.delayMs > 0 ? state.delayMs : 0;
    const waitRemainingMs = Math.max(0, (state.sendAt ?? Date.now()) - Date.now());
    const waitProgressPercent = waitTotalMs > 0 ? Math.round(Math.max(0, Math.min(1, waitRemainingMs / waitTotalMs)) * 100) : 0;
    return /* @__PURE__ */ (0, import_react.createElement)(
      "div",
      {
        ref: rootRef,
        className: "dsh-po-busy dsh-po-preview-bar is-waiting",
        role: "group",
        tabIndex: -1,
        "aria-label": "优化已完成，倒计时结束后自动发送，可取消发送",
        "aria-busy": "true",
        "data-dsh-po-busy": "waiting-send",
        "data-dsh-po-auto": "send",
        onPointerDown: (event) => {
          event.stopPropagation();
        },
        onMouseDown: (event) => {
          event.stopPropagation();
        },
        onClick: (event) => {
          event.stopPropagation();
        },
        onKeyDown
      },
      /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-spinner", "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-busy-copy", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-title" }, remainingSeconds, " 秒后自动发送"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-meta" }, "请确认优化稿", /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-dot" }, "·"), "取消后保留优化稿")),
      /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-wait-track", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-wait-fill", style: { width: `${waitProgressPercent}%` } })),
      /* @__PURE__ */ (0, import_react.createElement)(
        "button",
        {
          type: "button",
          className: "dsh-po-busy-cancel",
          onClick: cancel,
          title: "取消自动发送并保留优化稿",
          "aria-label": "取消自动发送并保留优化稿"
        },
        "取消发送"
      )
    );
  }
  if (previewing) {
    return /* @__PURE__ */ (0, import_react.createElement)(
      "div",
      {
        ref: rootRef,
        className: "dsh-po-busy dsh-po-preview-bar",
        role: "group",
        tabIndex: -1,
        "aria-label": "正在流式优化，预览实时显示在输入框中，可随时取消",
        "aria-busy": "true",
        "data-dsh-po-busy": "preview",
        "data-dsh-po-auto": autoSend ? "send" : "manual",
        onPointerDown: (event) => {
          event.stopPropagation();
        },
        onMouseDown: (event) => {
          event.stopPropagation();
        },
        onClick: (event) => {
          event.stopPropagation();
        },
        onKeyDown
      },
      /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-spinner", "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_react.createElement)("div", { className: "dsh-po-busy-copy", "aria-hidden": "true" }, /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-title" }, "正在优化预览…"), /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-meta" }, autoSend ? "完成后自动发送" : "完成后保留优化稿供选择", /* @__PURE__ */ (0, import_react.createElement)("span", { className: "dsh-po-busy-dot" }, "·"), "已等待 ", elapsed, " 秒")),
      /* @__PURE__ */ (0, import_react.createElement)(
        "button",
        {
          type: "button",
          className: "dsh-po-busy-cancel",
          onClick: cancel,
          title: "取消优化并恢复原文",
          "aria-label": "取消优化并恢复原文"
        },
        "取消"
      )
    );
  }
  return /* @__PURE__ */ (0, import_react.createElement)(
    "div",
    {
      ref: rootRef,
      className: "dsh-po-busy",
      role: "group",
      tabIndex: -1,
      "aria-label": "正在优化提示词，完成后会自动发送",
      "aria-busy": "true",
      "data-dsh-po-busy": "send",
      onPointerDown: (event) => {
        event.stopPropagation();
      },
      onMouseDown: (event) => {
        event.stopPropagation();
      },
      onClick: (event) => {
        event.stopPropagation();
      },
      onKeyDown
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
  const injection = buildOptimizationUserPrompt("{{input}}", { conversationContext: HISTORY_VARIABLE, smartPrompt });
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

// src/shared/history-config.js
var DEFAULT_HISTORY_CONFIG = Object.freeze({
  maxRounds: 2,
  agentTailChars: 300,
  relaxThresholdChars: 1e3,
  relaxedAgentTailChars: 500,
  maxTotalChars: 1500,
  userLabel: "老板(用户)：",
  agentLabel: "员工(Agent)：",
  omissionMark: "…[前文已省略]"
});
var HISTORY_CONFIG_LIMITS = Object.freeze({
  maxRounds: Object.freeze({ min: 1, max: 20 }),
  agentTailChars: Object.freeze({ min: 1, max: 1e4 }),
  relaxThresholdChars: Object.freeze({ min: 0, max: 1e5 }),
  relaxedAgentTailChars: Object.freeze({ min: 1, max: 1e4 }),
  maxTotalChars: Object.freeze({ min: 100, max: 1e5 }),
  userLabel: Object.freeze({ maxChars: 30 }),
  agentLabel: Object.freeze({ maxChars: 30 }),
  omissionMark: Object.freeze({ maxChars: 40 })
});
var INTEGER_FIELDS = Object.freeze(["maxRounds", "agentTailChars", "relaxThresholdChars", "relaxedAgentTailChars", "maxTotalChars"]);
var LABEL_FIELDS = Object.freeze(["userLabel", "agentLabel", "omissionMark"]);
function copyHistoryConfig(value = DEFAULT_HISTORY_CONFIG) {
  return {
    maxRounds: value.maxRounds,
    agentTailChars: value.agentTailChars,
    relaxThresholdChars: value.relaxThresholdChars,
    relaxedAgentTailChars: value.relaxedAgentTailChars,
    maxTotalChars: value.maxTotalChars,
    userLabel: value.userLabel,
    agentLabel: value.agentLabel,
    omissionMark: value.omissionMark
  };
}
function toInteger(raw) {
  if (typeof raw === "number") return Number.isSafeInteger(raw) ? raw : NaN;
  if (typeof raw !== "string" || !/^\d+$/u.test(raw.trim())) return NaN;
  const value = Number(raw.trim());
  return Number.isSafeInteger(value) ? value : NaN;
}
function validateHistoryConfig(input = {}) {
  const source = input !== null && typeof input === "object" ? input : {};
  const value = {};
  const errors = {};
  for (const field of INTEGER_FIELDS) {
    const raw = source[field] === void 0 ? DEFAULT_HISTORY_CONFIG[field] : source[field];
    const number = toInteger(raw);
    const label = {
      maxRounds: "最近轮数",
      agentTailChars: "每条员工回复默认保留字数",
      relaxThresholdChars: "自动放宽阈值",
      relaxedAgentTailChars: "放宽后最新员工回复字数",
      maxTotalChars: "历史总字数上限"
    }[field];
    const { min, max } = HISTORY_CONFIG_LIMITS[field];
    if (!Number.isSafeInteger(number)) errors[field] = `${label}必须是整数。`;
    else if (number < min || number > max) errors[field] = `${label}必须在 ${min}–${max} 之间。`;
    value[field] = Number.isSafeInteger(number) ? number : DEFAULT_HISTORY_CONFIG[field];
  }
  for (const field of LABEL_FIELDS) {
    const raw = source[field] === void 0 ? DEFAULT_HISTORY_CONFIG[field] : source[field];
    const text = typeof raw === "string" ? raw.trim() : "";
    const name = field === "userLabel" ? "老板消息标识" : field === "agentLabel" ? "员工消息标识" : "省略标记";
    const max = HISTORY_CONFIG_LIMITS[field].maxChars;
    if (typeof raw !== "string") errors[field] = `${name}必须是文本。`;
    else if (field !== "omissionMark" && text === "") errors[field] = `${name}不能为空。`;
    else if (Array.from(text).length > max) errors[field] = `${name}不能超过 ${max} 个字符。`;
    value[field] = text;
  }
  if (!errors.agentTailChars && !errors.relaxedAgentTailChars && value.relaxedAgentTailChars < value.agentTailChars) {
    errors.relaxedAgentTailChars = "放宽后的字数不能小于默认保留字数。";
  }
  if (!errors.maxTotalChars && !errors.relaxedAgentTailChars && value.relaxedAgentTailChars > value.maxTotalChars) {
    errors.relaxedAgentTailChars = "放宽后的字数不能超过历史总字数上限。";
  }
  if (!errors.relaxThresholdChars && !errors.maxTotalChars && value.relaxThresholdChars > value.maxTotalChars) {
    errors.relaxThresholdChars = "自动放宽阈值不能超过历史总字数上限。";
  }
  return { ok: Object.keys(errors).length === 0, value, errors };
}
function parseHistoryConfig(raw) {
  if (raw !== null && typeof raw === "object") {
    const checked = validateHistoryConfig(raw);
    return checked.ok ? checked.value : copyHistoryConfig();
  }
  if (typeof raw !== "string" || raw.trim() === "") return copyHistoryConfig();
  try {
    const checked = validateHistoryConfig(JSON.parse(raw));
    return checked.ok ? checked.value : copyHistoryConfig();
  } catch {
    return copyHistoryConfig();
  }
}
function serializeHistoryConfig(value) {
  const checked = validateHistoryConfig(value);
  if (!checked.ok) throw new Error(Object.values(checked.errors).join(" "));
  const text = JSON.stringify(checked.value);
  return text === JSON.stringify(DEFAULT_HISTORY_CONFIG) ? "" : text;
}

// src/shared/reasoning-config.js
var DEFAULT_REASONING_EFFORT = "low";
function normalizeReasoningEffort(value, fallback = "") {
  const effort = typeof value === "string" ? value.trim() : "";
  return effort === "" ? fallback : effort;
}

// src/shared/model-source.js
var MODEL_SOURCE_AUXILIARY = "auxiliary";
var MODEL_SOURCE_PRIMARY = "primary";
var DEFAULT_MODEL_SOURCE = MODEL_SOURCE_AUXILIARY;
var MODEL_SOURCES = Object.freeze([
  Object.freeze({ id: MODEL_SOURCE_AUXILIARY, label: "辅助模型" }),
  Object.freeze({ id: MODEL_SOURCE_PRIMARY, label: "主模型" })
]);
function normalizeModelSource(value) {
  const source = typeof value === "string" ? value.trim().toLowerCase() : "";
  return source === MODEL_SOURCE_PRIMARY ? MODEL_SOURCE_PRIMARY : DEFAULT_MODEL_SOURCE;
}

// src/client/settings-draft.js
function storedTexts(value) {
  const raw = value !== null && typeof value === "object" ? value : {};
  return {
    // optimizeBeforeSend is retired and deliberately not read into the draft.
    mouseActions: normalizeOptimizeMouseActions({
      left: raw.optimizeMouseLeftAction,
      right: raw.optimizeMouseRightAction,
      legacyStrategy: raw.optimizeMouseStrategy,
      legacySwapped: raw.optimizeMouseButtonsSwapped === true
    }),
    sendDelayMs: normalizeSendDelayMs(raw.optimizeSendDelayMs),
    // Missing/empty legacy values follow the default enabled low level.
    reasoningEffort: normalizeReasoningEffort(raw.reasoningEffort, DEFAULT_REASONING_EFFORT),
    // Missing/unknown values follow the auxiliary default; Host resolves an
    // unavailable auxiliary model to the primary model at request time.
    modelSource: normalizeModelSource(raw.modelSource),
    // Opt-in pre-send rewrite gate; missing values stay off.
    preSendOptimize: raw.preSendOptimize === true,
    groups: parsePromptGroups(raw.groupsJson),
    history: parseHistoryConfig(raw.historyConfigJson),
    systemStored: normalizeSystemPrompt(raw.systemPrompt),
    expertStored: normalizeExpertPrompt(raw.expertPrompt),
    rawSelection: typeof raw.selectedGroupId === "string" && raw.selectedGroupId !== "" ? raw.selectedGroupId : DEFAULT_SELECTED_GROUP_ID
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
    prompt: group.prompt,
    enabled: isGroupEnabled(group)
  };
}
function createSettingsDraft(value) {
  const accepted = storedTexts(value);
  return {
    leftMouseAction: accepted.mouseActions.left,
    rightMouseAction: accepted.mouseActions.right,
    sendDelayMs: String(accepted.sendDelayMs),
    reasoningEffort: accepted.reasoningEffort,
    modelSource: accepted.modelSource,
    preSendOptimize: accepted.preSendOptimize,
    selectedGroupId: validSelection(accepted.rawSelection, accepted.groups),
    systemPrompt: accepted.systemStored === "" ? DEFAULT_SMART_PROMPT : accepted.systemStored,
    expertPrompt: accepted.expertStored === "" ? DEFAULT_EXPERT_PROMPT : accepted.expertStored,
    history: copyHistoryConfig(accepted.history),
    groups: accepted.groups.map(groupForEdit)
  };
}
function normalizeGroupDraft(group) {
  return {
    id: group.id,
    label: String(group.label ?? "").trim(),
    description: String(group.description ?? "").trim(),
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
  const reasoningEffort = normalizeReasoningEffort(draft.reasoningEffort, DEFAULT_REASONING_EFFORT);
  const modelSource = normalizeModelSource(draft.modelSource);
  const preSendOptimize = draft.preSendOptimize === true;
  const normalizedGroups = draft.groups.map(normalizeGroupDraft);
  const groupsJson = serializePromptGroups(normalizedGroups);
  const historyCheck = validateHistoryConfig(draft.history);
  const normalizedHistory = historyCheck.value;
  let historyConfigJson = "";
  try {
    historyConfigJson = historyCheck.ok ? serializeHistoryConfig(normalizedHistory) : "";
  } catch {
  }
  const baselineHistoryConfigJson = serializeHistoryConfig(accepted.history);
  const systemValue = normalizedSystem === "" || normalizedSystem === DEFAULT_SMART_PROMPT ? "" : normalizedSystem;
  const expertValue = normalizedExpert === "" || normalizedExpert === DEFAULT_EXPERT_PROMPT ? "" : normalizedExpert;
  const labelCounts = /* @__PURE__ */ new Map();
  for (const group of normalizedGroups) labelCounts.set(group.label, (labelCounts.get(group.label) ?? 0) + 1);
  const errors = {};
  normalizedGroups.forEach((group) => {
    const fieldErrors = {};
    if (group.label === "") fieldErrors.label = "请填写改写角色名称。";
    else if (group.label.length > MAX_GROUP_LABEL_CHARS) fieldErrors.label = `改写角色名称不能超过 ${MAX_GROUP_LABEL_CHARS} 个字符。`;
    else if ((labelCounts.get(group.label) ?? 0) > 1) fieldErrors.label = "已有同名改写角色，请换一个名称。";
    if (group.description.length > MAX_GROUP_DESCRIPTION_CHARS) fieldErrors.description = `功能说明不能超过 ${MAX_GROUP_DESCRIPTION_CHARS} 个字符。`;
    if (group.prompt === "") fieldErrors.prompt = "请填写这个改写角色的角色要求。";
    else if (group.prompt.length > MAX_GROUP_PROMPT_CHARS) fieldErrors.prompt = `角色改写要求不能超过 ${MAX_GROUP_PROMPT_CHARS} 个字符。`;
    if (Object.keys(fieldErrors).length > 0) errors[group.id] = fieldErrors;
  });
  const selectedGroup = draft.selectedGroupId === SMART_GROUP_ID ? void 0 : normalizedGroups.find((group) => group.id === draft.selectedGroupId);
  const selectedMissing = draft.selectedGroupId !== SMART_GROUP_ID && selectedGroup === void 0;
  const selectedGroupId = validSelection(draft.selectedGroupId, normalizedGroups);
  const historyErrors = historyCheck.errors;
  const historyInvalid = !historyCheck.ok;
  const delayRaw = typeof draft.sendDelayMs === "number" ? String(draft.sendDelayMs) : String(draft.sendDelayMs ?? "").trim();
  const delayNumber = /^\d+$/.test(delayRaw) ? Number(delayRaw) : Number.NaN;
  const delayValid = Number.isInteger(delayNumber) && delayNumber >= 0 && delayNumber <= MAX_OPTIMIZE_SEND_DELAY_MS;
  const sendDelayMs = delayValid ? delayNumber : accepted.sendDelayMs;
  const sendDelayError = delayValid ? "" : `请输入 0–${MAX_OPTIMIZE_SEND_DELAY_MS} 之间的整数毫秒数。`;
  const fieldInvalid = normalizedSystem.length > MAX_SYSTEM_PROMPT_CHARS || normalizedExpert.length > MAX_EXPERT_PROMPT_CHARS || Object.keys(errors).length > 0 || selectedMissing || historyInvalid || !delayValid;
  const reasoningEffortDirty = reasoningEffort !== accepted.reasoningEffort;
  const modelSourceDirty = modelSource !== accepted.modelSource;
  const preSendOptimizeDirty = preSendOptimize !== accepted.preSendOptimize;
  const mouseActions = normalizeOptimizeMouseActions({ left: draft.leftMouseAction, right: draft.rightMouseAction });
  const mouseActionsDirty = mouseActions.left !== accepted.mouseActions.left || mouseActions.right !== accepted.mouseActions.right;
  const sendDelayDirty = !delayValid || sendDelayMs !== accepted.sendDelayMs;
  const systemDirty = normalizedSystem !== baselineSystem;
  const expertDirty = normalizedExpert !== baselineExpert;
  const groupsDirty = groupsJson !== baselineGroupsJson;
  const historyDirty = historyCheck.ok ? historyConfigJson !== baselineHistoryConfigJson : true;
  const selectedDirty = !selectedMissing && selectedGroupId !== baselineSelected;
  const ops = [];
  if (preSendOptimizeDirty) ops.push({ op: "set", path: ["preSendOptimize"], value: preSendOptimize });
  if (modelSourceDirty) ops.push({ op: "set", path: ["modelSource"], value: modelSource });
  if (reasoningEffortDirty) ops.push({ op: "set", path: ["reasoningEffort"], value: reasoningEffort });
  if (mouseActionsDirty) {
    ops.push({ op: "set", path: ["optimizeMouseLeftAction"], value: mouseActions.left });
    ops.push({ op: "set", path: ["optimizeMouseRightAction"], value: mouseActions.right });
    ops.push({ op: "set", path: ["optimizeMouseStrategy"], value: "" });
    ops.push({ op: "set", path: ["optimizeMouseButtonsSwapped"], value: false });
  }
  if (delayValid && sendDelayDirty) ops.push({ op: "set", path: ["optimizeSendDelayMs"], value: sendDelayMs });
  if (systemDirty) ops.push({ op: "set", path: ["systemPrompt"], value: systemValue });
  if (expertDirty) ops.push({ op: "set", path: ["expertPrompt"], value: expertValue });
  if (groupsDirty) ops.push({ op: "set", path: ["groupsJson"], value: groupsJson });
  if (historyDirty && historyCheck.ok) ops.push({ op: "set", path: ["historyConfigJson"], value: historyConfigJson });
  if (selectedDirty) ops.push({ op: "set", path: ["selectedGroupId"], value: selectedGroupId });
  return {
    dirty: preSendOptimizeDirty || modelSourceDirty || reasoningEffortDirty || mouseActionsDirty || sendDelayDirty || systemDirty || expertDirty || groupsDirty || historyDirty || selectedDirty || selectedMissing,
    invalid: fieldInvalid,
    errors,
    historyErrors,
    sendDelayError,
    ops,
    baseline: {
      reasoningEffort: accepted.reasoningEffort,
      modelSource: accepted.modelSource,
      preSendOptimize: accepted.preSendOptimize,
      leftMouseAction: accepted.mouseActions.left,
      rightMouseAction: accepted.mouseActions.right,
      sendDelayMs: accepted.sendDelayMs,
      selectedGroupId: baselineSelected,
      systemPrompt: baselineSystem,
      expertPrompt: baselineExpert,
      groups: accepted.groups,
      history: accepted.history
    },
    normalized: {
      reasoningEffort,
      modelSource,
      preSendOptimize,
      leftMouseAction: mouseActions.left,
      rightMouseAction: mouseActions.right,
      sendDelayMs,
      sendDelayValid: delayValid,
      selectedGroupId: selectedMissing ? baselineSelected : selectedGroupId,
      systemPrompt: normalizedSystem,
      systemPromptValue: systemValue,
      expertPrompt: normalizedExpert,
      expertPromptValue: expertValue,
      groups: normalizedGroups,
      groupsJson,
      history: normalizedHistory,
      historyConfigJson,
      historyConfigValue: historyCheck.ok ? historyConfigJson : ""
    }
  };
}

// src/client/settings.jsx
var BUILTIN_IDS = new Set(DEFAULT_PROMPT_GROUPS.map((group) => group.id));
var DEFAULT_SYSTEM_TEXT = normalizeSystemPrompt(DEFAULT_SMART_PROMPT);
var DEFAULT_EXPERT_TEXT = normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT);
var SYSTEM_HELP = "所有改写角色共用的规则。请保留 {{scenes}}；清空并保存可恢复内置默认。";
var EXPERT_HELP = "只影响「提示词专家」会话模式。清空并保存可恢复内置默认。";
var EFFORT_LABELS = Object.freeze({ minimal: "最低", low: "低", medium: "中", high: "高", xhigh: "很高", max: "最高" });
var UNAVAILABLE_EFFORTS_MESSAGE = "无法读取当前模型的思考档位，优化将沿用默认策略。";
function reasoningEffortLabel(effort) {
  if (effort.id === "off") return "关闭";
  const known = EFFORT_LABELS[effort.id];
  if (known !== void 0) return known;
  const name = typeof effort.name === "string" ? effort.name.trim() : "";
  return name !== "" && /[\u3400-\u9fff]/u.test(name) && !/[A-Za-z0-9]/u.test(name) ? name : "自定义档位";
}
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
  return /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-readable-p" }, block.text);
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
      title: hint,
      "data-dsh-po-action": action
    },
    /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-disclosure-copy" }, /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-disclosure-title", id: titleId, role: "heading", "aria-level": 4 }, title)),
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
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scenes" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scenes-intro" }, /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "点击编辑；停用后不参与优化，配置仍保留。最多 ", MAX_PROMPT_GROUPS, " 个。"), /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline is-small", onClick: onNew, disabled: locked || groups.length >= MAX_PROMPT_GROUPS, "data-dsh-po-action": "new-group" }, /* @__PURE__ */ (0, import_react2.createElement)(PlusIcon, null), "新建改写角色")), /* @__PURE__ */ (0, import_react2.createElement)("ul", { className: "dsh-po-scene-list", "aria-label": "改写角色列表，点击可编辑" }, groups.map((group) => {
    const isEditing = editingId === group.id;
    const enabled = isGroupEnabled(group);
    const displayLabel = group.label.trim() || "新改写角色（未完成）";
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
        "aria-label": `启用改写角色：${displayLabel}`,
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
  })), editingGroup !== void 0 ? /* @__PURE__ */ (0, import_react2.createElement)("div", { id: "dsh-po-scene-editor", className: "dsh-po-scene-editor" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scene-editor-head" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scene-editor-title" }, /* @__PURE__ */ (0, import_react2.createElement)("h5", null, creating ? "新建改写角色" : "编辑改写角色"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: `dsh-po-tag ${BUILTIN_IDS.has(editingGroup.id) ? "is-neutral" : "is-quiet"}` }, BUILTIN_IDS.has(editingGroup.id) ? "内置改写角色" : "自定义改写角色")), /* @__PURE__ */ (0, import_react2.createElement)(
    "button",
    {
      type: "button",
      className: "dsh-po-btn is-text is-small",
      onClick: creating ? onCancelNew : onCloseEditor,
      disabled: locked,
      "data-dsh-po-action": creating ? "cancel-new-group" : "close-group"
    },
    creating ? "取消新建" : "收起编辑"
  )), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-form-grid" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-label-row" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-group-label" }, "改写角色名称"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count" }, editingGroup.label.length, " / ", MAX_GROUP_LABEL_CHARS)), /* @__PURE__ */ (0, import_react2.createElement)(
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
      placeholder: "例如：学术润色师",
      autoComplete: "off",
      "aria-invalid": invalidField(editingGroup, "label") ? "true" : "false",
      "aria-describedby": shown(editingGroup, "label") === null ? void 0 : "dsh-po-group-label-error",
      "data-dsh-po-field": "groupLabel"
    }
  ), shown(editingGroup, "label") === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-label-error", role: "alert", className: "dsh-po-error" }, shown(editingGroup, "label"))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-label-row" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-group-description" }, "功能说明 ", /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-optional" }, "可选")), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count" }, editingGroup.description.length, " / ", MAX_GROUP_DESCRIPTION_CHARS)), /* @__PURE__ */ (0, import_react2.createElement)(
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
      placeholder: "用一句话说明它适合什么任务、能帮上什么忙",
      autoComplete: "off",
      "aria-invalid": invalidField(editingGroup, "description") ? "true" : "false",
      "aria-describedby": shown(editingGroup, "description") === null ? void 0 : "dsh-po-group-description-error",
      "data-dsh-po-field": "groupDescription"
    }
  ), shown(editingGroup, "description") === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-description-error", role: "alert", className: "dsh-po-error" }, shown(editingGroup, "description")))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-label-row" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-group-prompt" }, "角色改写要求"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count" }, editingGroup.prompt.length, " / ", MAX_GROUP_PROMPT_CHARS)), /* @__PURE__ */ (0, import_react2.createElement)(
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
      placeholder: "选用这个改写角色时，要额外关注什么、输出成什么样、哪些不要改？",
      "aria-invalid": invalidField(editingGroup, "prompt") ? "true" : "false",
      "aria-describedby": shown(editingGroup, "prompt") === null ? "dsh-po-group-prompt-hint" : "dsh-po-group-prompt-hint dsh-po-group-prompt-error",
      "data-dsh-po-field": "groupPrompt"
    }
  ), /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-prompt-hint", className: "dsh-po-hint" }, "只在选用这个改写角色时生效，用来补充上面的通用规则。"), shown(editingGroup, "prompt") === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-group-prompt-error", role: "alert", className: "dsh-po-error" }, shown(editingGroup, "prompt"))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-scene-editor-footer" }, creating ? /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline is-small", onClick: onCancelNew, disabled: locked, "data-dsh-po-action": "cancel-new-group" }, "取消新建") : /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-danger is-small", onClick: () => {
    onDelete(editingGroup.id);
  }, disabled: locked || groups.length <= 1, "data-dsh-po-action": "delete-group" }, "删除改写角色"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-hint" }, groups.length <= 1 ? "至少保留一个改写角色。" : creating ? "填写后点页面底部的「保存」创建。" : "修改后点页面底部的「保存」生效。"))) : null);
}
function PreviewPanel({ smartPreview, previewView, onView }) {
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-preview" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-preview-bar" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-preview-facts" }, /* @__PURE__ */ (0, import_react2.createElement)("strong", { className: "dsh-po-preview-total", "data-dsh-po-preview-total": "" }, "共 ", smartPreview.total, " 字符"), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-hint", "data-dsh-po-preview-breakdown": "" }, "改写规则 ", smartPreview.base, " 字符 + 角色部分 ", smartPreview.scenes, " 字符（", smartPreview.sceneCount, " 个改写角色）")), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-segmented", role: "group", "aria-label": "提示词展示形式" }, /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", "aria-pressed": previewView === "readable", onClick: () => {
    onView("readable");
  }, "data-dsh-po-preview-view": "readable" }, "可读文本"), /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", "aria-pressed": previewView === "raw", onClick: () => {
    onView("raw");
  }, "data-dsh-po-preview-view": "raw" }, "原始文本"))), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "仅预览已保存设置生效后的完整提示词。"), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-preview-body", role: "region", "aria-label": "智能匹配最终生效提示词", tabIndex: 0, "data-dsh-po-preview-mode": previewView }, previewView === "readable" ? /* @__PURE__ */ (0, import_react2.createElement)(ReadablePrompt, { text: smartPreview.text }) : /* @__PURE__ */ (0, import_react2.createElement)("pre", { className: "dsh-po-preview-raw", "data-dsh-po-preview-raw": "" }, smartPreview.text)));
}
var HISTORY_FIELDS = Object.freeze([
  { key: "maxRounds", label: "最近轮数", hint: "最多带入最近多少个已完成轮次。", min: HISTORY_CONFIG_LIMITS.maxRounds.min, max: HISTORY_CONFIG_LIMITS.maxRounds.max, unit: "轮" },
  { key: "agentTailChars", label: "员工回复默认保留字数", hint: "每条员工(Agent)消息默认只从末尾保留这么多字。", min: HISTORY_CONFIG_LIMITS.agentTailChars.min, max: HISTORY_CONFIG_LIMITS.agentTailChars.max, unit: "字" },
  { key: "relaxThresholdChars", label: "自动放宽阈值", hint: "按默认字数装填后，历史合计低于此值时才自动放宽最新一条员工回复。", min: HISTORY_CONFIG_LIMITS.relaxThresholdChars.min, max: HISTORY_CONFIG_LIMITS.relaxThresholdChars.max, unit: "字" },
  { key: "relaxedAgentTailChars", label: "放宽后最新员工回复字数", hint: "仅最新一条员工消息可保留到这么多字；更早的仍用默认字数。", min: HISTORY_CONFIG_LIMITS.relaxedAgentTailChars.min, max: HISTORY_CONFIG_LIMITS.relaxedAgentTailChars.max, unit: "字" },
  { key: "maxTotalChars", label: "历史总字数上限", hint: "所有历史消息渲染后的合计上限，含消息标识、换行和省略标记。", min: HISTORY_CONFIG_LIMITS.maxTotalChars.min, max: HISTORY_CONFIG_LIMITS.maxTotalChars.max, unit: "字" },
  { key: "userLabel", label: "老板消息标识", hint: "标在每条历史用户消息前，用于区分老板与员工。", type: "text" },
  { key: "agentLabel", label: "员工消息标识", hint: "标在每条历史 agent 最终回复前，用于区分消息来源。", type: "text" },
  { key: "omissionMark", label: "超长省略标记", hint: "员工回复被截断时加在保留的末尾内容前；留空表示不显示标记。", type: "text" }
]);
function HistorySettingsPanel({ history, errors, locked, onPatch }) {
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-history-panel", "data-dsh-po-history-settings": true }, /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "只带入已完成的最近对话；当前草稿始终由 ", /* @__PURE__ */ (0, import_react2.createElement)("code", null, "{{input}}"), " 单独注入。"), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-form-grid" }, HISTORY_FIELDS.map((field) => {
    const id = `dsh-po-history-${field.key}`;
    const message = errors?.[field.key];
    return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field", key: field.key }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-label-row" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: id }, field.label), /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-count" }, "默认 ", field.type === "text" ? DEFAULT_HISTORY_CONFIG[field.key] || "（空）" : `${DEFAULT_HISTORY_CONFIG[field.key]}${field.unit}`)), /* @__PURE__ */ (0, import_react2.createElement)(
      "input",
      {
        id,
        className: "dsh-po-input",
        type: field.type === "text" ? "text" : "number",
        ...field.type === "text" ? {} : { min: field.min, max: field.max, step: 1 },
        ...field.type === "text" ? { maxLength: HISTORY_CONFIG_LIMITS[field.key].maxChars, spellCheck: false } : {},
        value: history?.[field.key] ?? "",
        onChange: (event) => {
          onPatch(field.key, event.target.value);
        },
        disabled: locked,
        "aria-invalid": message ? "true" : "false",
        "aria-describedby": message ? `${id}-error` : `${id}-hint`,
        "data-dsh-po-field": `history-${field.key}`
      }
    ), /* @__PURE__ */ (0, import_react2.createElement)("p", { id: `${id}-hint`, className: "dsh-po-hint" }, field.hint), message ? /* @__PURE__ */ (0, import_react2.createElement)("p", { id: `${id}-error`, role: "alert", className: "dsh-po-error" }, message) : null);
  })));
}
var GLOBAL_DEFAULT_OPERATIONS = Object.freeze([
  Object.freeze({ op: "set", path: Object.freeze(["optimizeBeforeSend"]), value: false }),
  Object.freeze({ op: "set", path: Object.freeze(["optimizeMouseButtonsSwapped"]), value: false }),
  Object.freeze({ op: "set", path: Object.freeze(["optimizeMouseStrategy"]), value: "" }),
  Object.freeze({ op: "set", path: Object.freeze(["optimizeMouseLeftAction"]), value: DEFAULT_OPTIMIZE_MOUSE_ACTIONS.left }),
  Object.freeze({ op: "set", path: Object.freeze(["optimizeMouseRightAction"]), value: DEFAULT_OPTIMIZE_MOUSE_ACTIONS.right }),
  Object.freeze({ op: "set", path: Object.freeze(["optimizeSendDelayMs"]), value: DEFAULT_OPTIMIZE_SEND_DELAY_MS }),
  Object.freeze({ op: "set", path: Object.freeze(["preSendOptimize"]), value: false }),
  Object.freeze({ op: "set", path: Object.freeze(["modelSource"]), value: DEFAULT_MODEL_SOURCE }),
  Object.freeze({ op: "set", path: Object.freeze(["reasoningEffort"]), value: DEFAULT_REASONING_EFFORT }),
  Object.freeze({ op: "set", path: Object.freeze(["selectedGroupId"]), value: DEFAULT_SELECTED_GROUP_ID }),
  Object.freeze({ op: "set", path: Object.freeze(["systemPrompt"]), value: "" }),
  Object.freeze({ op: "set", path: Object.freeze(["groupsJson"]), value: "" }),
  Object.freeze({ op: "set", path: Object.freeze(["historyConfigJson"]), value: "" }),
  Object.freeze({ op: "set", path: Object.freeze(["expertPrompt"]), value: "" }),
  Object.freeze({ op: "set", path: Object.freeze(["iterationProfilesJson"]), value: "" }),
  Object.freeze({ op: "set", path: Object.freeze(["iterationProfileId"]), value: "" }),
  Object.freeze({ op: "set", path: Object.freeze(["autoIterateWithoutAsking"]), value: false })
]);
var DEFAULT_FIELD_NAMES = Object.freeze({
  optimizeBeforeSend: "旧版自动优化偏好",
  optimizeMouseButtonsSwapped: "旧版鼠标交换偏好",
  optimizeMouseStrategy: "旧版鼠标预设",
  optimizeMouseLeftAction: "左键动作",
  optimizeMouseRightAction: "右键动作",
  optimizeSendDelayMs: "发送前等待",
  preSendOptimize: "发送前优化",
  modelSource: "优化模型",
  reasoningEffort: "思考档位",
  selectedGroupId: "兼容的默认改写角色",
  systemPrompt: "改写规则",
  groupsJson: "改写角色",
  historyConfigJson: "历史消息",
  expertPrompt: "角色与工作规则"
});
function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot2(form);
  const ready = config.status === "ready" && config.value !== void 0;
  const accepted = ready ? config.value : void 0;
  const writable = ready && config.writable === true;
  const acceptedMouseActions = ready ? normalizeOptimizeMouseActions({
    left: accepted.optimizeMouseLeftAction,
    right: accepted.optimizeMouseRightAction,
    legacyStrategy: accepted.optimizeMouseStrategy,
    legacySwapped: accepted.optimizeMouseButtonsSwapped === true
  }) : { ...DEFAULT_OPTIMIZE_MOUSE_ACTIONS };
  const acceptedSendDelayMs = ready ? normalizeSendDelayMs(accepted.optimizeSendDelayMs) : DEFAULT_OPTIMIZE_SEND_DELAY_MS;
  const acceptedModelSource = ready ? normalizeModelSource(accepted.modelSource) : "";
  const acceptedKey = ready ? [config.revision ?? "", acceptedModelSource, accepted.preSendOptimize === true, accepted.reasoningEffort, acceptedMouseActions.left, acceptedMouseActions.right, acceptedSendDelayMs, accepted.selectedGroupId, accepted.systemPrompt, accepted.expertPrompt, accepted.groupsJson, accepted.historyConfigJson].join("") : "";
  const [draft, setDraft] = (0, import_react2.useState)(() => createSettingsDraft(accepted));
  const [saveState, setSaveState] = (0, import_react2.useState)("idle");
  const [effortState, setEffortState] = (0, import_react2.useState)({ status: "loading", efforts: [], model: null, error: "", auxiliaryAvailable: void 0, effectiveSource: void 0, configuredSource: void 0 });
  const [effortReloadKey, setEffortReloadKey] = (0, import_react2.useState)(0);
  const [panels, setPanels] = (0, import_react2.useState)({ standard: false, history: false, scenes: false, expert: false, preview: false });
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
  (0, import_react2.useEffect)(() => {
    let active2 = true;
    const abort = typeof globalThis.AbortController === "function" ? new globalThis.AbortController() : void 0;
    if (typeof controller?.loadReasoningEfforts !== "function") {
      setEffortState({ status: "error", efforts: [], model: null, error: UNAVAILABLE_EFFORTS_MESSAGE });
      return () => {
        active2 = false;
        abort?.abort();
      };
    }
    setEffortState((previous) => ({ status: "loading", efforts: previous.efforts, model: previous.model, error: "", auxiliaryAvailable: previous.auxiliaryAvailable, effectiveSource: previous.effectiveSource, configuredSource: previous.configuredSource }));
    Promise.resolve().then(() => controller.loadReasoningEfforts({ signal: abort?.signal })).then((result) => {
      if (!active2) return;
      const seen = /* @__PURE__ */ new Set();
      const efforts = [];
      for (const effort of Array.isArray(result?.efforts) ? result.efforts : []) {
        if (effort === null || typeof effort !== "object" || typeof effort.id !== "string" || effort.id.trim() === "" || seen.has(effort.id)) continue;
        seen.add(effort.id);
        efforts.push({
          id: effort.id,
          name: typeof effort.name === "string" && effort.name !== "" ? effort.name : effort.id,
          ...typeof effort.description === "string" && effort.description !== "" ? { description: effort.description } : {}
        });
      }
      const model = result?.model !== null && typeof result?.model === "object" ? result.model : null;
      const auxiliaryAvailable = typeof result?.auxiliaryAvailable === "boolean" ? result.auxiliaryAvailable : void 0;
      const effectiveSource = result?.effectiveSource === "auxiliary" || result?.effectiveSource === "primary" ? result.effectiveSource : void 0;
      const configuredSource = typeof result?.modelSource === "string" && result.modelSource !== "" ? result.modelSource : void 0;
      setEffortState({ status: efforts.length > 0 ? "ready" : "unsupported", efforts, model, error: "", auxiliaryAvailable, effectiveSource, configuredSource });
    }).catch((error) => {
      if (!active2 || abort?.signal.aborted) return;
      const message = typeof error?.message === "string" && error.message.trim() !== "" ? error.message.trim() : UNAVAILABLE_EFFORTS_MESSAGE;
      const code = typeof error?.code === "string" && error.code !== "" ? error.code : "";
      setEffortState({ status: "error", efforts: [], model: null, error: message, code });
    });
    return () => {
      active2 = false;
      abort?.abort();
    };
  }, [controller, effortReloadKey, acceptedModelSource]);
  const evaluation = (0, import_react2.useMemo)(() => checkSettingsDraft(accepted, draft), [acceptedKey, draft]);
  const normalized = evaluation.normalized;
  const systemTooLong = normalized.systemPrompt.length > MAX_SYSTEM_PROMPT_CHARS;
  const expertTooLong = normalized.expertPrompt.length > MAX_EXPERT_PROMPT_CHARS;
  const systemIsDefault = normalized.systemPrompt === "" || normalized.systemPrompt === DEFAULT_SYSTEM_TEXT;
  const expertIsDefault = normalized.expertPrompt === "" || normalized.expertPrompt === DEFAULT_EXPERT_TEXT;
  const saving = saveState === "saving";
  const locked = !writable || saving || resetting;
  const dirty = ready && evaluation.dirty;
  const historyErrors = evaluation.historyErrors ?? {};
  const historyIsDefault = normalized.historyConfigValue === "";
  const canSave = writable && dirty && !evaluation.invalid && !saving && !resetting;
  const canRestoreDefaults = writable && !saving && !resetting;
  const enabledSceneCount = draft.groups.filter(isGroupEnabled).length;
  const smartPreview = (0, import_react2.useMemo)(() => buildSmartPromptPreview({
    systemPrompt: ready ? accepted.systemPrompt : "",
    groupsJson: ready ? accepted.groupsJson : ""
  }), [ready, acceptedKey]);
  const chosenEffort = normalizeReasoningEffort(draft.reasoningEffort, DEFAULT_REASONING_EFFORT);
  const availableEfforts = effortState.efforts;
  const chosenEffortSupported = availableEfforts.some((effort) => effort.id === chosenEffort);
  const savedEffortUnsupported = effortState.status === "ready" && !chosenEffortSupported;
  const modelSourceHint = effortState.auxiliaryAvailable === false ? "当前 DSH 版本不支持辅助模型，已自动使用主模型。" : effortState.auxiliaryAvailable === true && effortState.effectiveSource === "primary" && effortState.configuredSource === "auxiliary" ? "未找到可用的辅助模型，已使用主模型。" : effortState.status === "ready" && effortState.model !== null ? `当前生效：${effortState.model.name}（${effortState.effectiveSource === "auxiliary" ? "辅助模型" : "主模型"}）` : "辅助模型取自 DSH 设置中的共享辅助模型；主模型为当前会话的模型。";
  const markEdited = (0, import_react2.useCallback)(() => {
    setSaveState((previous) => previous === "saving" ? previous : "idle");
    setResetFeedback(null);
  }, []);
  const editPrompt = (0, import_react2.useCallback)((field, value) => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, [field]: value }));
    markEdited();
  }, [locked, markEdited]);
  const handleMouseActionChange = (0, import_react2.useCallback)((side, event) => {
    if (locked) return;
    const key = side === "left" ? "leftMouseAction" : "rightMouseAction";
    setDraft((previous) => ({ ...previous, [key]: event.target.value }));
    markEdited();
  }, [locked, markEdited]);
  const handleSendDelayChange = (0, import_react2.useCallback)((event) => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, sendDelayMs: event.target.value }));
    markEdited();
  }, [locked, markEdited]);
  const handleReasoningEffortChange = (0, import_react2.useCallback)((event) => {
    if (locked) return;
    const next = event.target.value;
    if (!effortState.efforts.some((effort) => effort.id === next)) return;
    setDraft((previous) => ({ ...previous, reasoningEffort: next }));
    markEdited();
  }, [effortState.efforts, locked, markEdited]);
  const handleModelSourceChange = (0, import_react2.useCallback)((event) => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, modelSource: normalizeModelSource(event.target.value) }));
    markEdited();
  }, [locked, markEdited]);
  const handlePreSendOptimizeToggle = (0, import_react2.useCallback)(() => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, preSendOptimize: previous.preSendOptimize !== true }));
    markEdited();
  }, [locked, markEdited]);
  const patchHistory = (0, import_react2.useCallback)((field, value) => {
    if (locked) return;
    setDraft((previous) => ({ ...previous, history: { ...previous.history, [field]: value } }));
    markEdited();
  }, [locked, markEdited]);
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
      groups: [...previous.groups, { id, label: "", description: "", prompt: "", enabled: true }],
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
    const ops = GLOBAL_DEFAULT_OPERATIONS.map((op) => ({ op: op.op, path: [...op.path], value: op.value }));
    const atomic = typeof form.mutate === "function";
    let accepted2 = false;
    let errorDetail = "";
    let failedField = "";
    try {
      if (atomic) {
        accepted2 = Boolean(await form.mutate(ops, config.revision));
      } else {
        accepted2 = true;
        for (const op of ops) {
          if (!await form.set(op.path[0], op.value)) {
            accepted2 = false;
            failedField = DEFAULT_FIELD_NAMES[op.path[0]] ?? op.path[0];
            break;
          }
        }
      }
    } catch (error) {
      errorDetail = typeof error?.message === "string" ? error.message : "";
      accepted2 = false;
    }
    if (accepted2) {
      setResetConfirmOpen(false);
      setSaveState("idle");
      setNewSceneId(null);
      setEditingSceneId(null);
      setTouched({});
      setPanels((previous) => ({ ...previous, standard: false, history: false, scenes: false, expert: false, preview: false }));
      setResetFeedback({ tone: "success", text: "已恢复默认设置。" });
    } else {
      const consequence = atomic ? "全局配置未确认恢复" : `「${failedField || "配置"}」未能恢复，部分设置可能已改动`;
      setResetFeedback({
        tone: "error",
        text: `恢复默认设置失败：${consequence}${errorDetail ? `（${errorDetail}）` : ""}，请检查与 DSH Host 的连接后重试。`
      });
    }
    setResetting(false);
  }, [canRestoreDefaults, config.revision, form, resetConfirmOpen]);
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
    saveMessage = waitingForNewScene ? "请补全新建的改写角色名称和角色要求，或取消新建。" : "请先修正标出的问题，再保存。";
    saveTone = "is-error";
  }
  const groupErrors = evaluation.errors;
  return /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-settings", "data-dsh-prompt-optimizer": "settings" }, !writable ? /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-readonly", role: "status" }, "当前配置为只读，暂时无法修改或保存。") : null, /* @__PURE__ */ (0, import_react2.createElement)("section", { className: "dsh-po-section", "data-dsh-po-section": "inline", "data-dsh-po-group": "inline", "aria-labelledby": "dsh-po-inline-title" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-section-heading" }, /* @__PURE__ */ (0, import_react2.createElement)("h3", { className: "dsh-po-section-title", id: "dsh-po-inline-title" }, "输入框优化")), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-primary-grid", "data-dsh-po-primary": "" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field", "data-dsh-po-model-source-settings": "" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-model-source" }, "优化模型"), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-control" }, /* @__PURE__ */ (0, import_react2.createElement)(
    "select",
    {
      id: "dsh-po-model-source",
      className: "dsh-po-select",
      value: draft.modelSource,
      onChange: handleModelSourceChange,
      disabled: locked,
      "aria-describedby": "dsh-po-model-source-hint",
      "data-dsh-po-field": "modelSource"
    },
    MODEL_SOURCES.map((source) => /* @__PURE__ */ (0, import_react2.createElement)("option", { key: source.id, value: source.id }, source.label, source.id === DEFAULT_MODEL_SOURCE ? "（默认）" : ""))
  ), /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-model-source-hint", className: "dsh-po-hint", "data-dsh-po-model-source-hint": "", "data-dsh-po-effective-source": effortState.effectiveSource || void 0 }, modelSourceHint))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field", "data-dsh-po-reasoning-settings": "" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-reasoning-effort" }, "思考档位"), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-control" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-select-row" }, effortState.status === "ready" ? /* @__PURE__ */ (0, import_react2.createElement)(
    "select",
    {
      id: "dsh-po-reasoning-effort",
      className: "dsh-po-select",
      value: chosenEffort,
      onChange: handleReasoningEffortChange,
      disabled: locked,
      "aria-invalid": savedEffortUnsupported ? "true" : "false",
      "aria-describedby": savedEffortUnsupported ? "dsh-po-reasoning-error" : void 0,
      "data-dsh-po-field": "reasoningEffort"
    },
    savedEffortUnsupported ? /* @__PURE__ */ (0, import_react2.createElement)("option", { value: chosenEffort, disabled: true }, "已保存的档位（当前模型不支持）") : null,
    availableEfforts.map((effort) => /* @__PURE__ */ (0, import_react2.createElement)("option", { key: effort.id, value: effort.id }, reasoningEffortLabel(effort)))
  ) : null, /* @__PURE__ */ (0, import_react2.createElement)(
    "button",
    {
      type: "button",
      className: "dsh-po-btn is-text is-small dsh-po-refresh",
      onClick: () => {
        setEffortReloadKey((previous) => previous + 1);
      },
      disabled: effortState.status === "loading",
      "data-dsh-po-action": "refresh-reasoning-efforts"
    },
    effortState.status === "loading" ? "读取中…" : "刷新"
  )), effortState.status !== "ready" ? /* @__PURE__ */ (0, import_react2.createElement)(
    "p",
    {
      id: "dsh-po-reasoning-efforts-status",
      className: effortState.status === "error" ? "dsh-po-error" : "dsh-po-hint",
      role: effortState.status === "error" ? "alert" : "status",
      "data-dsh-po-reasoning-status": effortState.status,
      "data-dsh-po-reasoning-code": effortState.code || void 0
    },
    effortState.status === "loading" ? "正在读取思考档位…" : effortState.status === "unsupported" ? "当前模型未公布思考档位，优化将沿用默认策略。" : `${effortState.error}${effortState.code ? `（${effortState.code}）` : ""}`
  ) : null, savedEffortUnsupported ? /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-reasoning-error", role: "alert", className: "dsh-po-error", "data-dsh-po-reasoning-error": "unsupported" }, "当前模型不支持已保存的档位「", reasoningEffortLabel({ id: chosenEffort }), "」，请改选；改选前后续优化会回退到最低可用档位。") : null)), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-mouse-left" }, "左键动作"), /* @__PURE__ */ (0, import_react2.createElement)(
    "select",
    {
      id: "dsh-po-mouse-left",
      className: "dsh-po-select",
      value: draft.leftMouseAction,
      onChange: (event) => {
        handleMouseActionChange("left", event);
      },
      disabled: locked,
      "data-dsh-po-field": "optimizeMouseLeftAction"
    },
    OPTIMIZE_MOUSE_ACTIONS.map((action) => /* @__PURE__ */ (0, import_react2.createElement)("option", { key: action.id, value: action.id }, action.label))
  )), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-mouse-right" }, "右键动作"), /* @__PURE__ */ (0, import_react2.createElement)(
    "select",
    {
      id: "dsh-po-mouse-right",
      className: "dsh-po-select",
      value: draft.rightMouseAction,
      onChange: (event) => {
        handleMouseActionChange("right", event);
      },
      disabled: locked,
      "data-dsh-po-field": "optimizeMouseRightAction"
    },
    OPTIMIZE_MOUSE_ACTIONS.map((action) => /* @__PURE__ */ (0, import_react2.createElement)("option", { key: action.id, value: action.id }, action.label))
  )), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-send-delay" }, "发送前等待（毫秒）"), /* @__PURE__ */ (0, import_react2.createElement)(
    "input",
    {
      id: "dsh-po-send-delay",
      className: "dsh-po-input",
      type: "number",
      inputMode: "numeric",
      min: "0",
      max: MAX_OPTIMIZE_SEND_DELAY_MS,
      step: "100",
      value: draft.sendDelayMs,
      onChange: handleSendDelayChange,
      disabled: locked,
      "aria-invalid": evaluation.sendDelayError ? "true" : "false",
      "aria-describedby": evaluation.sendDelayError ? "dsh-po-send-delay-error" : void 0,
      "data-dsh-po-field": "optimizeSendDelayMs"
    }
  ), evaluation.sendDelayError ? /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-send-delay-error", role: "alert", className: "dsh-po-error" }, evaluation.sendDelayError) : null), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-field", "data-dsh-po-pre-send-settings": "" }, /* @__PURE__ */ (0, import_react2.createElement)("label", { className: "dsh-po-label", htmlFor: "dsh-po-pre-send-optimize" }, "发送前优化"), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-control" }, /* @__PURE__ */ (0, import_react2.createElement)(
    "button",
    {
      type: "button",
      id: "dsh-po-pre-send-optimize",
      role: "switch",
      "aria-checked": draft.preSendOptimize === true ? "true" : "false",
      className: "dsh-po-switch",
      disabled: locked,
      onClick: handlePreSendOptimizeToggle,
      "aria-describedby": "dsh-po-pre-send-hint",
      "data-dsh-po-field": "preSendOptimize"
    },
    /* @__PURE__ */ (0, import_react2.createElement)("span", { className: "dsh-po-switch-thumb" })
  ), /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-pre-send-hint", className: "dsh-po-hint" }, "开启后，发送未优化的草稿会先优化一次，再经「发送前等待」可取消等待条提交；已优化内容原样发送、不重复优化。等待毫秒数设为 0 即改写完成立即发送。默认关闭。")))), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-disclosures" }, /* @__PURE__ */ (0, import_react2.createElement)(
    Disclosure,
    {
      section: "standard",
      title: "改写规则",
      hint: "所有改写角色共用的基础要求",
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
      section: "history",
      title: "历史消息",
      hint: "带入的最近对话与长度上限",
      tag: historyIsDefault ? "内置默认" : "已自定义",
      tagTone: historyIsDefault ? "neutral" : "info",
      open: panels.history,
      onToggle: () => {
        togglePanel("history");
      },
      action: "toggle-history"
    },
    /* @__PURE__ */ (0, import_react2.createElement)(HistorySettingsPanel, { history: draft.history, errors: historyErrors, locked, onPatch: patchHistory })
  ), /* @__PURE__ */ (0, import_react2.createElement)(
    Disclosure,
    {
      section: "prompt-groups",
      title: "改写角色",
      hint: "管理内置与自定义改写角色",
      tag: enabledSceneCount === draft.groups.length ? `${draft.groups.length} 个改写角色` : `${enabledSceneCount} 个已启用 / ${draft.groups.length} 个改写角色`,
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
      section: "smart-preview",
      title: "提示词预览",
      hint: "只读查看当前生效的完整改写提示词",
      tag: "只读",
      tagTone: "quiet",
      open: panels.preview,
      onToggle: () => {
        togglePanel("preview");
      },
      action: "toggle-preview"
    },
    /* @__PURE__ */ (0, import_react2.createElement)(PreviewPanel, { smartPreview, previewView, onView: setPreviewView })
  ))), /* @__PURE__ */ (0, import_react2.createElement)("section", { className: "dsh-po-section", "data-dsh-po-section": "expert", "data-dsh-po-group": "expert", "aria-labelledby": "dsh-po-expert-title" }, /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-section-heading" }, /* @__PURE__ */ (0, import_react2.createElement)("h3", { className: "dsh-po-section-title", id: "dsh-po-expert-title" }, "提示词专家"), /* @__PURE__ */ (0, import_react2.createElement)("p", { className: "dsh-po-hint" }, "仅影响「提示词专家」会话模式。")), /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-disclosures" }, /* @__PURE__ */ (0, import_react2.createElement)(
    Disclosure,
    {
      section: "expert-prompt",
      title: "角色与工作规则",
      hint: "定义该模式的身份、工作方式和输出习惯",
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
    /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-reset-copy" }, /* @__PURE__ */ (0, import_react2.createElement)("h4", { id: "dsh-po-reset-confirm-title" }, "恢复插件的全部默认设置？"), /* @__PURE__ */ (0, import_react2.createElement)("p", { id: "dsh-po-reset-confirm-desc" }, "将把插件的全局配置一次恢复为内置默认：清除旧版自动优化偏好，把「思考档位」恢复为默认低档（开启低档思考），把左键动作恢复为「仅优化」、右键动作恢复为「优化并发送」，把「发送前等待」恢复为 3000 毫秒，并把兼容的默认改写角色切回「智能匹配」；还原改写规则、历史消息参数、改写角色和提示词专家的角色与工作规则。尚未保存的修改也会丢失，此操作无法撤销。")),
    /* @__PURE__ */ (0, import_react2.createElement)("div", { className: "dsh-po-reset-actions" }, /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-outline", onClick: cancelRestoreDefaults, disabled: resetting, autoFocus: true, "data-dsh-po-action": "cancel-restore-defaults" }, "取消"), /* @__PURE__ */ (0, import_react2.createElement)("button", { type: "button", className: "dsh-po-btn is-danger", onClick: () => {
      void confirmRestoreDefaults();
    }, disabled: !writable || resetting, "aria-busy": resetting ? "true" : "false", "data-dsh-po-action": "confirm-restore-defaults" }, resetting ? "恢复中…" : "确认恢复全部默认"))
  ) : null, resetFeedback === null ? null : /* @__PURE__ */ (0, import_react2.createElement)("p", { role: resetFeedback.tone === "error" ? "alert" : "status", className: `dsh-po-feedback is-${resetFeedback.tone}`, "data-dsh-po-reset-feedback": resetFeedback.tone }, resetFeedback.text));
}

// src/client/toast.js
var sequence = 0;
var current = null;
var listeners = /* @__PURE__ */ new Set();
var toastStore = {
  getSnapshot: () => current,
  subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
};
function emit() {
  for (const listener of [...listeners]) listener();
}
function showToast(text, level = "error") {
  sequence += 1;
  current = { seq: sequence, text: String(text ?? ""), level };
  emit();
}
function dismissToast() {
  if (current === null) return;
  current = null;
  emit();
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
.dsh-po-section+.dsh-po-section{margin-top:20px;padding-top:20px;border-top:0.5px solid var(--dsw-alias-border-l2)}
.dsh-po-section-title{margin:0;color:var(--dsw-alias-label-primary);font-size:14px;font-weight:600;line-height:1.5}
.dsh-po-section-heading{display:flex;flex-direction:column;gap:2px}
.dsh-po-fields{display:flex;flex-direction:column;margin-top:4px}
.dsh-po-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-po-fields>.dsh-po-field{padding:12px 0}
.dsh-po-fields>.dsh-po-field+.dsh-po-field{border-top:0.5px solid var(--dsw-alias-border-l2)}
/* Primary form follows DSH's native form-grid rhythm: two fields share one row, labels above controls. */
.dsh-po-primary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px 20px;margin-top:14px}
.dsh-po-primary-grid>.dsh-po-field{gap:7px}
.dsh-po-control{display:flex;flex-direction:column;gap:5px;min-width:0}
.dsh-po-select-row{display:flex;align-items:center;gap:6px;min-width:0}
.dsh-po-select-row>.dsh-po-select{flex:1 1 auto}
.dsh-po-refresh{height:34px;padding:0 7px;color:var(--dsw-alias-label-tertiary)}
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
.dsh-po-textarea.is-scene{min-height:150px}
.dsh-po-input::placeholder,.dsh-po-textarea::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
.dsh-po-select:disabled,.dsh-po-input:disabled,.dsh-po-textarea:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}
.dsh-po-select[aria-invalid="true"],.dsh-po-input[aria-invalid="true"],.dsh-po-textarea[aria-invalid="true"]{border-color:var(--dsw-alias-state-error-primary)}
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
.dsh-po-disclosure-copy{display:flex;flex:1 1 auto;min-width:0}
.dsh-po-disclosure-title{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5}
.dsh-po-disclosure-meta{display:inline-flex;align-items:center;flex:none;gap:8px}
.dsh-po-chevron{display:block;flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .16s ease}
.dsh-po-chevron.is-open{transform:rotate(180deg)}
.dsh-po-disclosure-panel{display:flex;flex-direction:column;min-width:0;padding:4px 0 18px}
.dsh-po-tag{display:inline-flex;align-items:center;flex:none;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:500;line-height:17px;white-space:nowrap}
.dsh-po-tag.is-neutral{padding-left:0;padding-right:0;background:transparent;color:var(--dsw-alias-label-tertiary);font-weight:400}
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
@media (max-width:960px){
.dsh-po-primary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:640px){
.dsh-po-form-grid{grid-template-columns:minmax(0,1fr)}
.dsh-po-primary-grid{grid-template-columns:minmax(0,1fr)}
.dsh-po-disclosure-head{gap:10px}
.dsh-po-editor-meta{flex-direction:column;gap:4px}
.dsh-po-scenes-intro{flex-direction:column;gap:10px}
.dsh-po-preview-bar{align-items:flex-start;flex-direction:column}
.dsh-po-reset-actions{justify-content:flex-start}
}
@media (prefers-reduced-motion:reduce){
.dsh-po-switch,.dsh-po-switch-thumb,.dsh-po-chevron,.dsh-po-disclosure-head,.dsh-po-btn,.dsh-po-scene-entry,.dsh-po-scene-row,.dsh-po-segmented button,.dsh-po-select,.dsh-po-input,.dsh-po-textarea,.dsh-po-reset-trigger{transition:none}
}
`;

// src/client/styles.js
var COMPOSER_CSS = `
/* Sole composer toolbar action: one optimize button plus its upward slide fan. */
.dsh-po-toolbar{position:relative;display:inline-flex;align-items:center;gap:2px;flex:none;min-width:0}
.dsh-po-presend{gap:6px;padding:0 8px;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-presend.is-on{color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-presend:disabled{opacity:.5;cursor:not-allowed}
.dsh-po-presend-track{position:relative;display:inline-block;flex:none;width:24px;height:14px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.35));transition:background .15s ease}
.dsh-po-presend.is-on .dsh-po-presend-track{background:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-presend-thumb{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,#fff);transition:transform .15s ease}
.dsh-po-presend.is-on .dsh-po-presend-thumb{transform:translateX(10px)}
.dsh-po-presend-label{font-size:12px;line-height:20px;white-space:nowrap}
.dsh-po-busy{animation:dsh-po-bar-in .18s ease-out}
.dsh-po-wait-track{position:absolute;left:12px;right:12px;bottom:3px;height:2px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#8b8f98) 26%,transparent);overflow:hidden}
.dsh-po-wait-fill{height:100%;border-radius:999px;background:var(--dsw-alias-state-business-primary,#4d6bfe);transition:width .25s linear}
.dsh-po-action.dsh-po-optimize.is-loading{animation:dsh-po-pulse 1.2s ease-in-out infinite}
@keyframes dsh-po-bar-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes dsh-po-pulse{0%,100%{opacity:1}50%{opacity:.72}}
.dsh-po-action{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;line-height:20px;font-weight:500;height:28px;padding:0 10px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease,box-shadow .15s ease}
.dsh-po-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
.dsh-po-action:disabled{opacity:.45;cursor:not-allowed}
.dsh-po-action svg{display:block;flex:none}
.dsh-po-action.dsh-po-optimize{width:auto;min-width:58px;padding:0 10px;flex:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;color:var(--dsw-alias-state-business-primary,#4d6bfe);box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 9%,transparent)}
.dsh-po-action.dsh-po-optimize:not(:disabled):hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 16%,transparent);color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-action.dsh-po-optimize[data-dsh-po-gesture="pressing"],.dsh-po-action.dsh-po-optimize[data-dsh-po-gesture="revealed"]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 20%,transparent);color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-action.dsh-po-optimize.is-arming{background:var(--dsw-alias-state-business-primary,#4d6bfe);color:var(--dsw-alias-label-primary-foreground,#fff)}
.dsh-po-action.dsh-po-optimize[data-dsh-po-gesture="cancelled"]{opacity:.6}
.dsh-po-visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.dsh-po-mode-fan{position:absolute;z-index:120;pointer-events:none;-webkit-user-select:none;user-select:none}
.dsh-po-mode-button{appearance:none;-webkit-appearance:none;position:absolute;box-sizing:border-box;width:88px;height:32px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.38));border-radius:999px;background:var(--dsw-alias-bg-layer-3,#1f1f24);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;font-weight:500;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,.28);pointer-events:none;cursor:pointer;animation:dsh-po-mode-pop .12s ease-out both;transition:background .1s ease,color .1s ease,border-color .1s ease,transform .1s ease}
.dsh-po-mode-button.is-selected{border-color:var(--dsw-alias-state-business-primary,#4d6bfe);background:var(--dsw-alias-state-business-primary,#4d6bfe);color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:600;transform:scale(1.06)}
@keyframes dsh-po-mode-pop{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){
.dsh-po-action,.dsh-po-mode-button{transition:none;animation:none}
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
.dsh-po-preview-bar{inset:auto 10px 8px auto;gap:8px;min-height:30px;padding:4px 6px 4px 12px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.38));border-radius:999px;background:var(--dsw-alias-bg-layer-3,#1f1f24);box-shadow:0 5px 18px rgba(0,0,0,.26);cursor:default}
.dsh-po-preview-bar .dsh-po-busy-spinner{width:15px;height:15px;border-width:1.8px}
.dsh-po-preview-bar .dsh-po-busy-copy{gap:0}
.dsh-po-preview-bar .dsh-po-busy-title{font-size:12px;line-height:16px}
.dsh-po-preview-bar .dsh-po-busy-meta{font-size:11px;line-height:15px}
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
.dsh-po-busy{animation:none}
.dsh-po-action.dsh-po-optimize.is-loading{animation:none}
.dsh-po-wait-fill{transition:none}
}
`;
var CSS = COMPOSER_CSS + SETTINGS_CSS;

// src/client/index.jsx
var inject = ["slots", "configForms", "conversation", "sessions"];
function useToastNotice() {
  return (0, import_react3.useSyncExternalStore)(toastStore.subscribe, toastStore.getSnapshot, toastStore.getSnapshot);
}
function PromptOptimizerToastEntry() {
  const notice = useToastNotice();
  if (notice === null) return null;
  return (0, import_react3.createElement)(import_client.Toast, {
    key: `dsh-po-toast-${notice.seq}`,
    text: notice.text,
    icon: (0, import_react3.createElement)(import_client.IconWarningOutlineRegular),
    holdMs: notice.level === "error" ? 6e3 : 3e3,
    onDone: dismissToast
  });
}
function apply(ctx) {
  const form = ctx.configForms.get(SETTINGS_ENTRY_ID);
  const controller = new PromptOptimizerController({ ctx, form, notifyMessage: (message, level) => showToast(message, level) });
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
  ctx.slots.inject("shell.overlay", () => ctx.slots.register({
    name: "shell.overlay",
    id: "prompt-optimizer-toast",
    order: 20
  }, PromptOptimizerToastEntry));
}

    })(module, exports, require);
    return module.exports;
  },
});
