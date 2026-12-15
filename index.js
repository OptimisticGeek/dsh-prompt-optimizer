/* Generated from src/host/index.js by scripts/build.mjs. */

// vendor/node_modules/@deepseek-ai/cosmokit/lib/index.js
function isNullable(value) {
  return value === null || value === void 0;
}
function isPlainObject(data) {
  return data && typeof data === "object" && !Array.isArray(data);
}
function filterKeys(object, filter) {
  return Object.fromEntries(Object.entries(object).filter(([key, value]) => filter(key, value)));
}
function mapValues(object, transform) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, transform(value, key)]));
}
function pick(source, keys, forced) {
  if (!keys) return { ...source };
  const result = {};
  for (const key of keys) if (forced || source[key] !== void 0) result[key] = source[key];
  return result;
}
var write = Symbol.for("cosmokit.volatile.write");
function snapshot(value, ancestors = /* @__PURE__ */ new Set()) {
  if (typeof value === "function") throw new TypeError("volatile config cannot contain functions");
  if (value === null || typeof value !== "object") return value;
  if (ancestors.has(value)) throw new TypeError("volatile config cannot contain cycles");
  ancestors.add(value);
  try {
    if (Array.isArray(value)) return Object.freeze(value.map((item) => snapshot(item, ancestors)));
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new TypeError("volatile config objects must be plain objects or arrays");
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, snapshot(item, ancestors)])));
  } finally {
    ancestors.delete(value);
  }
}
function createVolatile(value) {
  let current = snapshot(value);
  return Object.freeze({
    get: () => current,
    [write]: (value2) => {
      current = value2;
    }
  });
}
function isVolatile(value) {
  return typeof value === "object" && value !== null && write in value;
}
function is(type, value) {
  if (arguments.length === 1) return (value2) => is(type, value2);
  return type in globalThis && value instanceof globalThis[type] || Object.prototype.toString.call(value).slice(8, -1) === type;
}
function isArrayBufferLike(value) {
  return is("ArrayBuffer", value) || is("SharedArrayBuffer", value);
}
function isArrayBufferSource(value) {
  return isArrayBufferLike(value) || ArrayBuffer.isView(value);
}
var Binary;
(function(Binary2) {
  Binary2.is = isArrayBufferLike;
  Binary2.isSource = isArrayBufferSource;
  function fromSource(source) {
    if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    else return source;
  }
  Binary2.fromSource = fromSource;
  function toBase64(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("base64");
    let binary = "";
    const bytes = new Uint8Array(source);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  Binary2.toBase64 = toBase64;
  function fromBase64(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "base64"));
    return Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
  }
  Binary2.fromBase64 = fromBase64;
  function toHex(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("hex");
    return Array.from(new Uint8Array(source), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  Binary2.toHex = toHex;
  function fromHex(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "hex"));
    const hex = source.length % 2 === 0 ? source : source.slice(0, source.length - 1);
    const buffer = [];
    for (let i = 0; i < hex.length; i += 2) buffer.push(parseInt(`${hex[i]}${hex[i + 1]}`, 16));
    return Uint8Array.from(buffer).buffer;
  }
  Binary2.fromHex = fromHex;
})(Binary || (Binary = {}));
var base64ToArrayBuffer = Binary.fromBase64;
var arrayBufferToBase64 = Binary.toBase64;
var hexToArrayBuffer = Binary.fromHex;
var arrayBufferToHex = Binary.toHex;
function clone(source, refs = /* @__PURE__ */ new Map()) {
  if (!source || typeof source !== "object") return source;
  if (is("Date", source)) return new Date(source.valueOf());
  if (is("RegExp", source)) return new RegExp(source.source, source.flags);
  if (isArrayBufferLike(source)) return source.slice(0);
  if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
  const cached = refs.get(source);
  if (cached) return cached;
  if (Array.isArray(source)) {
    const result2 = [];
    refs.set(source, result2);
    source.forEach((value, index) => {
      result2[index] = Reflect.apply(clone, null, [value, refs]);
    });
    return result2;
  }
  const result = Object.create(Object.getPrototypeOf(source));
  refs.set(source, result);
  for (const key of Reflect.ownKeys(source)) {
    const descriptor = { ...Reflect.getOwnPropertyDescriptor(source, key) };
    if ("value" in descriptor) descriptor.value = Reflect.apply(clone, null, [descriptor.value, refs]);
    Reflect.defineProperty(result, key, descriptor);
  }
  return result;
}
function deepEqual(a, b, strict) {
  const ancestors = /* @__PURE__ */ new Set();
  function compare(a2, b2) {
    if (a2 === b2) return true;
    if (isVolatile(a2) || isVolatile(b2)) return isVolatile(a2) && isVolatile(b2);
    if (!strict && isNullable(a2) && isNullable(b2)) return true;
    if (typeof a2 !== typeof b2 || typeof a2 !== "object" || !a2 || !b2) return false;
    if (ancestors.has(a2)) return false;
    function check(test, then) {
      return test(a2) ? test(b2) ? then(a2, b2) : false : test(b2) ? false : void 0;
    }
    ancestors.add(a2);
    try {
      return check(Array.isArray, (a3, b3) => {
        if (a3.length !== b3.length) return false;
        for (let index = 0; index < a3.length; index++) if (!compare(a3[index], b3[index])) return false;
        return true;
      }) ?? check(is("Date"), (a3, b3) => a3.valueOf() === b3.valueOf()) ?? check(is("URL"), (a3, b3) => a3.href === b3.href) ?? check(is("RegExp"), (a3, b3) => a3.source === b3.source && a3.flags === b3.flags) ?? check(isArrayBufferLike, (a3, b3) => {
        if (a3.byteLength !== b3.byteLength) return false;
        const viewA = new Uint8Array(a3);
        const viewB = new Uint8Array(b3);
        for (let i = 0; i < viewA.length; i++) if (viewA[i] !== viewB[i]) return false;
        return true;
      }) ?? ((!strict || [a2, b2].every((value) => Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) && Object.keys({
        ...a2,
        ...b2
      }).every((key) => compare(a2[key], b2[key])));
    } finally {
      ancestors.delete(a2);
    }
  }
  return compare(a, b);
}
var Time;
(function(Time2) {
  Time2.millisecond = 1;
  Time2.second = 1e3;
  Time2.minute = Time2.second * 60;
  Time2.hour = Time2.minute * 60;
  Time2.day = Time2.hour * 24;
  Time2.week = Time2.day * 7;
  let timezoneOffset = (/* @__PURE__ */ new Date()).getTimezoneOffset();
  function setTimezoneOffset(offset) {
    timezoneOffset = offset;
  }
  Time2.setTimezoneOffset = setTimezoneOffset;
  function getTimezoneOffset() {
    return timezoneOffset;
  }
  Time2.getTimezoneOffset = getTimezoneOffset;
  function getDateNumber(date2 = /* @__PURE__ */ new Date(), offset) {
    if (typeof date2 === "number") date2 = new Date(date2);
    if (offset === void 0) offset = timezoneOffset;
    return Math.floor((date2.valueOf() / Time2.minute - offset) / 1440);
  }
  Time2.getDateNumber = getDateNumber;
  function fromDateNumber(value, offset) {
    const date2 = new Date(value * Time2.day);
    if (offset === void 0) offset = timezoneOffset;
    return new Date(+date2 + offset * Time2.minute);
  }
  Time2.fromDateNumber = fromDateNumber;
  const numeric = /\d+(?:\.\d+)?/.source;
  const timeRegExp = new RegExp(`^${[
    "w(?:eek(?:s)?)?",
    "d(?:ay(?:s)?)?",
    "h(?:our(?:s)?)?",
    "m(?:in(?:ute)?(?:s)?)?",
    "s(?:ec(?:ond)?(?:s)?)?"
  ].map((unit) => `(${numeric}${unit})?`).join("")}$`);
  function parseTime(source) {
    const capture = timeRegExp.exec(source);
    if (!capture) return 0;
    return (parseFloat(capture[1]) * Time2.week || 0) + (parseFloat(capture[2]) * Time2.day || 0) + (parseFloat(capture[3]) * Time2.hour || 0) + (parseFloat(capture[4]) * Time2.minute || 0) + (parseFloat(capture[5]) * Time2.second || 0);
  }
  Time2.parseTime = parseTime;
  function parseDate(date2) {
    const parsed = parseTime(date2);
    if (parsed) date2 = Date.now() + parsed;
    else if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).toLocaleDateString()}-${date2}`;
    else if (/^\d{1,2}-\d{1,2}-\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).getFullYear()}-${date2}`;
    return date2 ? new Date(date2) : /* @__PURE__ */ new Date();
  }
  Time2.parseDate = parseDate;
  function format(ms) {
    const abs = Math.abs(ms);
    if (abs >= Time2.day - Time2.hour / 2) return Math.round(ms / Time2.day) + "d";
    else if (abs >= Time2.hour - Time2.minute / 2) return Math.round(ms / Time2.hour) + "h";
    else if (abs >= Time2.minute - Time2.second / 2) return Math.round(ms / Time2.minute) + "m";
    else if (abs >= Time2.second) return Math.round(ms / Time2.second) + "s";
    return ms + "ms";
  }
  Time2.format = format;
  function toDigits(source, length = 2) {
    return source.toString().padStart(length, "0");
  }
  Time2.toDigits = toDigits;
  function template(template2, time = /* @__PURE__ */ new Date()) {
    return template2.replace("yyyy", time.getFullYear().toString()).replace("yy", time.getFullYear().toString().slice(2)).replace("MM", toDigits(time.getMonth() + 1)).replace("dd", toDigits(time.getDate())).replace("hh", toDigits(time.getHours())).replace("mm", toDigits(time.getMinutes())).replace("ss", toDigits(time.getSeconds())).replace("SSS", toDigits(time.getMilliseconds(), 3));
  }
  Time2.template = template;
})(Time || (Time = {}));

// vendor/node_modules/@deepseek-ai/schemastery/lib/index.mjs
var kSchema = Symbol.for("schemastery");
var kValidationError = Symbol.for("ValidationError");
globalThis.__schemastery_index__ ??= 0;
globalThis.__schemastery_refs__ = void 0;
var ValidationError = class extends TypeError {
  options;
  name = "ValidationError";
  constructor(message, options) {
    let prefix = "$";
    for (const segment of options.path || []) if (typeof segment === "string") prefix += "." + segment;
    else if (typeof segment === "number") prefix += "[" + segment + "]";
    else if (typeof segment === "symbol") prefix += `[Symbol(${segment.toString()})]`;
    if (prefix.startsWith(".")) prefix = prefix.slice(1);
    super((prefix === "$" ? "" : `${prefix} `) + message);
    this.options = options;
  }
  static is(error) {
    return !!error?.[kValidationError];
  }
};
Object.defineProperty(ValidationError.prototype, kValidationError, { value: true });
var Schema = function(options) {
  const schema = function(data, options2 = {}) {
    return Schema.resolve(data, schema, options2)[0];
  };
  if (options.refs) {
    const refs = mapValues(options.refs, (options2) => new Schema(options2));
    const getRef = (uid) => refs[uid];
    for (const key in refs) {
      const options2 = refs[key];
      options2.sKey = getRef(options2.sKey);
      options2.inner = getRef(options2.inner);
      options2.list = options2.list && options2.list.map(getRef);
      options2.dict = options2.dict && mapValues(options2.dict, getRef);
    }
    return refs[options.uid];
  }
  Object.assign(schema, options);
  if (typeof schema.callback === "string") try {
    schema.callback = new Function("return " + schema.callback)();
  } catch {
  }
  Object.defineProperty(schema, "uid", { value: globalThis.__schemastery_index__++ });
  Object.setPrototypeOf(schema, Schema.prototype);
  schema.meta ||= {};
  schema.toString = schema.toString.bind(schema);
  return schema;
};
Schema.prototype = Object.create(Function.prototype);
Schema.prototype[kSchema] = true;
Object.defineProperty(Schema.prototype, "~standard", { get() {
  return {
    version: 1,
    vendor: "schemastery",
    validate: (value) => {
      try {
        return { value: Schema.resolve(value, this, {})[0] };
      } catch (error) {
        if (ValidationError.is(error)) return { issues: [{
          message: error.message,
          path: error.options.path
        }] };
        throw error;
      }
    }
  };
} });
Schema.ValidationError = ValidationError;
Schema.prototype.toJSON = function toJSON() {
  if (globalThis.__schemastery_refs__) {
    globalThis.__schemastery_refs__[this.uid] ??= JSON.parse(JSON.stringify({ ...this }));
    return this.uid;
  }
  globalThis.__schemastery_refs__ = { [this.uid]: { ...this } };
  globalThis.__schemastery_refs__[this.uid] = JSON.parse(JSON.stringify({ ...this }));
  const result = {
    uid: this.uid,
    refs: globalThis.__schemastery_refs__
  };
  globalThis.__schemastery_refs__ = void 0;
  return result;
};
Schema.prototype.set = function set(key, value) {
  this.dict[key] = value;
  return this;
};
Schema.prototype.push = function push(value) {
  this.list.push(value);
  return this;
};
function mergeDesc(original, messages) {
  const result = typeof original === "string" ? { "": original } : { ...original };
  for (const locale in messages) {
    const value = messages[locale];
    if (value?.$description || value?.$desc) result[locale] = value.$description || value.$desc;
    else if (typeof value === "string") result[locale] = value;
  }
  return result;
}
function getInner(value) {
  return value?.$value ?? value?.$inner;
}
function extractKeys(data) {
  return filterKeys(data ?? {}, (key) => !key.startsWith("$"));
}
Schema.prototype.i18n = function i18n(messages) {
  const schema = Schema(this);
  const desc = mergeDesc(schema.meta.description, messages);
  if (Object.keys(desc).length) schema.meta.description = desc;
  if (schema.dict) schema.dict = mapValues(schema.dict, (inner, key) => {
    return inner.i18n(mapValues(messages, (data) => getInner(data)?.[key] ?? data?.[key]));
  });
  if (schema.list) schema.list = schema.list.map((inner, index) => {
    return inner.i18n(mapValues(messages, (data = {}) => {
      if (Array.isArray(getInner(data))) return getInner(data)[index];
      if (Array.isArray(data)) return data[index];
      return extractKeys(data);
    }));
  });
  if (schema.inner) schema.inner = schema.inner.i18n(mapValues(messages, (data) => {
    if (getInner(data)) return getInner(data);
    return extractKeys(data);
  }));
  if (schema.sKey) schema.sKey = schema.sKey.i18n(mapValues(messages, (data) => data?.$key));
  return schema;
};
Schema.prototype.extra = function extra(key, value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
};
for (const key of [
  "required",
  "disabled",
  "collapse",
  "hidden",
  "loose"
]) Object.assign(Schema.prototype, { [key](value = true) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.deprecated = function deprecated() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "deprecated",
    type: "danger"
  });
  return schema;
};
Schema.prototype.experimental = function experimental() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "experimental",
    type: "warning"
  });
  return schema;
};
Schema.prototype.pattern = function pattern(regexp) {
  const schema = Schema(this);
  const pattern2 = pick(regexp, ["source", "flags"]);
  schema.meta = {
    ...schema.meta,
    pattern: pattern2
  };
  return schema;
};
Schema.prototype.simplify = function simplify(value) {
  if (isVolatile(value)) value = value.get();
  if (deepEqual(value, this.meta.default, this.type === "dict")) return null;
  if (isNullable(value)) return value;
  if (this.type === "object" || this.type === "dict") {
    const result = {};
    for (const key in value) {
      const item = (this.type === "object" ? this.dict[key] : this.inner)?.simplify(value[key]);
      if (this.type === "dict" || !isNullable(item)) result[key] = item;
    }
    if (deepEqual(result, this.meta.default, this.type === "dict")) return null;
    return result;
  } else if (this.type === "array" || this.type === "tuple") {
    const result = [];
    value.forEach((value2, index) => {
      const schema = this.type === "array" ? this.inner : this.list[index];
      const item = schema ? schema.simplify(value2) : value2;
      result.push(item);
    });
    return result;
  } else if (this.type === "intersect") {
    const result = {};
    for (const item of this.list) Object.assign(result, item.simplify(value));
    return result;
  } else if (this.type === "union") for (const schema of this.list) try {
    Schema.resolve(value, schema, {});
    return schema.simplify(value);
  } catch {
  }
  return value;
};
Schema.prototype.toString = function toString(inline) {
  return formatters[this.type]?.(this, inline) ?? `Schema<${this.type}>`;
};
Schema.prototype.role = function role(role, extra2) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    role,
    extra: extra2
  };
  return schema;
};
for (const key of [
  "default",
  "link",
  "comment",
  "description",
  "max",
  "min",
  "step"
]) Object.assign(Schema.prototype, { [key](value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.volatile = function volatile() {
  if (this.meta.volatile) throw new TypeError("volatile schema is already wrapped");
  return this.extra("volatile", true);
};
var resolvers = {};
var checkedVolatile = Symbol("checked-volatile-schema");
function validateVolatileSchema(schema, path = [], blocked = false, seen = /* @__PURE__ */ new Map()) {
  const states = seen.get(schema) ?? /* @__PURE__ */ new Set();
  if (states.has(blocked)) return;
  states.add(blocked);
  seen.set(schema, states);
  if (schema.meta?.volatile && blocked) throw new ValidationError("volatile fields require a fixed object path without an enclosing volatile field", { path });
  const nested = blocked || !!schema.meta?.volatile;
  if (schema.dict) for (const [key, child] of Object.entries(schema.dict)) validateVolatileSchema(child, [...path, key], nested, seen);
  if (schema.sKey) validateVolatileSchema(schema.sKey, [...path, "<key>"], true, seen);
  if (schema.inner && (schema.type !== "lazy" || schema.inner[kSchema])) validateVolatileSchema(schema.inner, [...path, "*"], true, seen);
  if (schema.list) for (let index = 0; index < schema.list.length; index++) validateVolatileSchema(schema.list[index], [...path, String(index)], true, seen);
}
Schema.extend = function extend(type, resolve2) {
  resolvers[type] = resolve2;
};
Schema.resolve = function resolve(data, schema, options = {}, strict = false) {
  if (!schema) return [data];
  if (!options[checkedVolatile]) {
    validateVolatileSchema(schema, options.path);
    options = {
      ...options,
      [checkedVolatile]: true
    };
  }
  if (schema.meta?.volatile) {
    const inner = Schema(schema);
    inner.meta = {
      ...schema.meta,
      volatile: false
    };
    const [value, adapted] = Schema.resolve(data, inner, options, strict);
    try {
      return [createVolatile(value), adapted];
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : String(error), options);
    }
  }
  if (options.ignore?.(data, schema)) return [data];
  if (isNullable(data) && schema.type !== "lazy") {
    if (schema.meta.required) throw new ValidationError(`missing required value`, options);
    let current = schema;
    let fallback = schema.meta.default;
    while (current?.type === "intersect" && isNullable(fallback)) {
      current = current.list[0];
      fallback = current?.meta.default;
    }
    if (isNullable(fallback)) return [data];
    data = clone(fallback);
  }
  const callback = resolvers[schema.type];
  if (!callback) throw new ValidationError(`unsupported type "${schema.type}"`, options);
  try {
    return callback(data, schema, options, strict);
  } catch (error) {
    if (!schema.meta.loose) throw error;
    return [schema.meta.default];
  }
};
Schema.from = function from(source) {
  if (isNullable(source)) return Schema.any();
  else if ([
    "string",
    "number",
    "boolean"
  ].includes(typeof source)) return Schema.const(source).required();
  else if (source[kSchema]) return source;
  else if (typeof source === "function") switch (source) {
    case String:
      return Schema.string().required();
    case Number:
      return Schema.number().required();
    case Boolean:
      return Schema.boolean().required();
    case Function:
      return Schema.function().required();
    default:
      return Schema.is(source).required();
  }
  else throw new TypeError(`cannot infer schema from ${source}`);
};
Schema.lazy = function lazy(builder) {
  const toJSON2 = () => {
    if (!schema.inner[kSchema]) {
      schema.inner = schema.builder();
      schema.inner.meta = {
        ...schema.meta,
        ...schema.inner.meta
      };
    }
    return schema.inner.toJSON();
  };
  const schema = new Schema({
    type: "lazy",
    builder,
    inner: { toJSON: toJSON2 }
  });
  return schema;
};
Schema.natural = function natural() {
  return Schema.number().step(1).min(0);
};
Schema.percent = function percent() {
  return Schema.number().step(0.01).min(0).max(1).role("slider");
};
Schema.date = function date() {
  return Schema.union([Schema.is(Date), Schema.transform(Schema.string().role("datetime"), (value, options) => {
    const date2 = new Date(value);
    if (isNaN(+date2)) throw new ValidationError(`invalid date "${value}"`, options);
    return date2;
  }, true)]);
};
Schema.regExp = function regExp(flag = "") {
  return Schema.union([Schema.is(RegExp), Schema.transform(Schema.string().role("regexp", { flag }), (value, options) => {
    try {
      return new RegExp(value, flag);
    } catch (e) {
      throw new ValidationError(e.message, options);
    }
  }, true)]);
};
Schema.arrayBuffer = function arrayBuffer(encoding) {
  return Schema.union([
    Schema.is(ArrayBuffer),
    Schema.is(SharedArrayBuffer),
    Schema.transform(Schema.any(), (value, options) => {
      if (Binary.isSource(value)) return Binary.fromSource(value);
      throw new ValidationError(`expected ArrayBufferSource but got ${value}`, options);
    }, true),
    ...encoding ? [Schema.transform(Schema.string(), (value, options) => {
      try {
        return encoding === "base64" ? Binary.fromBase64(value) : Binary.fromHex(value);
      } catch (e) {
        throw new ValidationError(e.message, options);
      }
    }, true)] : []
  ]);
};
Schema.extend("lazy", (data, schema, options, strict) => {
  if (!schema.inner[kSchema]) {
    schema.inner = schema.builder();
    schema.inner.meta = {
      ...schema.meta,
      ...schema.inner.meta
    };
    validateVolatileSchema(schema.inner, options.path, true);
  }
  return Schema.resolve(data, schema.inner, options, strict);
});
Schema.extend("any", (data) => {
  return [data];
});
Schema.extend("never", (data, _, options) => {
  throw new ValidationError(`expected nullable but got ${data}`, options);
});
Schema.extend("const", (data, { value }, options) => {
  if (deepEqual(data, value)) return [value];
  throw new ValidationError(`expected ${value} but got ${data}`, options);
});
function checkWithinRange(data, meta, description, options, skipMin = false) {
  const { max = Infinity, min = -Infinity } = meta;
  if (data > max) throw new ValidationError(`expected ${description} <= ${max} but got ${data}`, options);
  if (data < min && !skipMin) throw new ValidationError(`expected ${description} >= ${min} but got ${data}`, options);
}
Schema.extend("string", (data, { meta }, options) => {
  if (typeof data !== "string") throw new ValidationError(`expected string but got ${data}`, options);
  if (meta.pattern) {
    const regexp = new RegExp(meta.pattern.source, meta.pattern.flags);
    if (!regexp.test(data)) throw new ValidationError(`expect string to match regexp ${regexp}`, options);
  }
  checkWithinRange(data.length, meta, "string length", options);
  return [data];
});
function decimalShift(data, digits) {
  const str = data.toString();
  if (str.includes("e")) return data * Math.pow(10, digits);
  const index = str.indexOf(".");
  if (index === -1) return data * Math.pow(10, digits);
  const frac = str.slice(index + 1);
  const integer = str.slice(0, index);
  if (frac.length <= digits) return +(integer + frac.padEnd(digits, "0"));
  return +(integer + frac.slice(0, digits) + "." + frac.slice(digits));
}
function isMultipleOf(data, min, step) {
  step = Math.abs(step);
  if (!/^\d+\.\d+$/.test(step.toString())) return (data - min) % step === 0;
  const index = step.toString().indexOf(".");
  const digits = step.toString().slice(index + 1).length;
  return Math.abs(decimalShift(data, digits) - decimalShift(min, digits)) % decimalShift(step, digits) === 0;
}
Schema.extend("number", (data, { meta }, options) => {
  if (typeof data !== "number") throw new ValidationError(`expected number but got ${data}`, options);
  checkWithinRange(data, meta, "number", options);
  const { step } = meta;
  if (step && !isMultipleOf(data, meta.min ?? 0, step)) throw new ValidationError(`expected number multiple of ${step} but got ${data}`, options);
  return [data];
});
Schema.extend("boolean", (data, _, options) => {
  if (typeof data === "boolean") return [data];
  throw new ValidationError(`expected boolean but got ${data}`, options);
});
Schema.extend("bitset", (data, { bits, meta }, options) => {
  let value = 0, keys = [];
  if (typeof data === "number") {
    value = data;
    for (const key in bits) if (data & bits[key]) keys.push(key);
  } else if (Array.isArray(data)) {
    keys = data;
    for (const key of keys) {
      if (typeof key !== "string") throw new ValidationError(`expected string but got ${key}`, options);
      if (key in bits) value |= bits[key];
    }
  } else throw new ValidationError(`expected number or array but got ${data}`, options);
  if (value === meta.default) return [value];
  return [value, keys];
});
Schema.extend("function", (data, _, options) => {
  if (typeof data === "function") return [data];
  throw new ValidationError(`expected function but got ${data}`, options);
});
Schema.extend("is", (data, { constructor }, options) => {
  if (typeof constructor === "function") {
    if (data instanceof constructor) return [data];
    throw new ValidationError(`expected ${constructor.name} but got ${data}`, options);
  } else {
    if (isNullable(data)) throw new ValidationError(`expected ${constructor} but got ${data}`, options);
    let prototype = Object.getPrototypeOf(data);
    while (prototype) {
      if (prototype.constructor?.name === constructor) return [data];
      prototype = Object.getPrototypeOf(prototype);
    }
    throw new ValidationError(`expected ${constructor} but got ${data}`, options);
  }
});
function property(data, key, schema, options) {
  try {
    const [value, adapted] = Schema.resolve(data[key], schema, {
      ...options,
      path: [...options.path || [], key]
    });
    if (adapted !== void 0) data[key] = adapted;
    return value;
  } catch (e) {
    if (!options?.autofix) throw e;
    delete data[key];
    return schema.meta.volatile ? createVolatile(schema.meta.default) : schema.meta.default;
  }
}
Schema.extend("array", (data, { inner, meta }, options) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  checkWithinRange(data.length, meta, "array length", options, !isNullable(inner.meta.default));
  return [data.map((_, index) => property(data, index, inner, options))];
});
Schema.extend("dict", (data, { inner, sKey }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in data) {
    let rKey;
    try {
      rKey = Schema.resolve(key, sKey, options)[0];
    } catch (error) {
      if (strict) continue;
      throw error;
    }
    result[rKey] = property(data, key, inner, options);
    data[rKey] = data[key];
    if (key !== rKey) delete data[key];
  }
  return [result];
});
Schema.extend("tuple", (data, { list }, options, strict) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  const result = list.map((inner, index) => property(data, index, inner, options));
  if (strict) return [result];
  result.push(...data.slice(list.length));
  return [result];
});
function merge(result, data) {
  for (const key in data) {
    if (key in result) continue;
    result[key] = data[key];
  }
}
Schema.extend("object", (data, { dict }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in dict) {
    const value = property(data, key, dict[key], options);
    if (!isNullable(value) || key in data) result[key] = value;
  }
  if (!strict) merge(result, data);
  return [result];
});
Schema.extend("union", (data, { list, toString: toString2 }, options, strict) => {
  const messages = [];
  for (const inner of list) try {
    return Schema.resolve(data, inner, options, strict);
  } catch (error) {
    messages.push(error);
  }
  throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
});
Schema.extend("intersect", (data, { list, toString: toString2 }, options, strict) => {
  if (!list.length) return [data];
  let result;
  for (const inner of list) {
    const value = Schema.resolve(data, inner, options, true)[0];
    if (isNullable(value)) continue;
    if (isNullable(result)) result = value;
    else if (typeof result !== typeof value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
    else if (typeof value === "object") merge(result ??= {}, value);
    else if (result !== value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
  }
  if (!strict && isPlainObject(data)) merge(result, data);
  return [result];
});
Schema.extend("transform", (data, { inner, callback, preserve }, options) => {
  const [result, adapted = data] = Schema.resolve(data, inner, options, true);
  if (preserve) return [callback(result)];
  else return [callback(result), callback(adapted)];
});
var formatters = {};
function defineMethod(name2, keys, format) {
  formatters[name2] = format;
  Object.assign(Schema, { [name2](...args) {
    const schema = new Schema({ type: name2 });
    keys.forEach((key, index) => {
      switch (key) {
        case "sKey":
          schema.sKey = args[index] ?? Schema.string();
          break;
        case "inner":
          schema.inner = Schema.from(args[index]);
          break;
        case "list":
          schema.list = args[index].map(Schema.from);
          break;
        case "dict":
          schema.dict = mapValues(args[index], Schema.from);
          break;
        case "bits":
          schema.bits = {};
          for (const key2 in args[index]) {
            if (typeof args[index][key2] !== "number") continue;
            schema.bits[key2] = args[index][key2];
          }
          break;
        case "callback": {
          const callback = schema.callback = args[index];
          callback["toJSON"] ||= () => callback.toString();
          break;
        }
        case "constructor": {
          const constructor = schema.constructor = args[index];
          if (typeof constructor === "function") constructor["toJSON"] ||= () => constructor["name"];
          break;
        }
        default:
          schema[key] = args[index];
      }
    });
    if (name2 === "object" || name2 === "dict") schema.meta.default = {};
    else if (name2 === "array" || name2 === "tuple") schema.meta.default = [];
    else if (name2 === "bitset") schema.meta.default = 0;
    return schema;
  } });
}
defineMethod("is", ["constructor"], ({ constructor }) => {
  if (typeof constructor === "function") return constructor.name;
  else return constructor;
});
defineMethod("any", [], () => "any");
defineMethod("never", [], () => "never");
defineMethod("const", ["value"], ({ value }) => typeof value === "string" ? JSON.stringify(value) : value);
defineMethod("string", [], () => "string");
defineMethod("number", [], () => "number");
defineMethod("boolean", [], () => "boolean");
defineMethod("bitset", ["bits"], () => "bitset");
defineMethod("function", [], () => "function");
defineMethod("array", ["inner"], ({ inner }) => `${inner.toString(true)}[]`);
defineMethod("dict", ["inner", "sKey"], ({ inner, sKey }) => `{ [key: ${sKey.toString()}]: ${inner.toString()} }`);
defineMethod("tuple", ["list"], ({ list }) => `[${list.map((inner) => inner.toString()).join(", ")}]`);
defineMethod("object", ["dict"], ({ dict }) => {
  if (Object.keys(dict).length === 0) return "{}";
  return `{ ${Object.entries(dict).map(([key, inner]) => {
    return `${key}${inner.meta.required ? "" : "?"}: ${inner.toString()}`;
  }).join(", ")} }`;
});
defineMethod("union", ["list"], ({ list }, inline) => {
  const result = list.map(({ toString: format }) => format()).join(" | ");
  return inline ? `(${result})` : result;
});
defineMethod("intersect", ["list"], ({ list }) => {
  return `${list.map((inner) => inner.toString(true)).join(" & ")}`;
});
defineMethod("transform", [
  "inner",
  "callback",
  "preserve"
], ({ inner }, isInner) => inner.toString(isInner));

// src/shared/prompt.js
var PLUGIN_ID = "dsh-prompt-optimizer";
var API_PREFIX = "/api/dsh-prompt-optimizer";
var SMART_GROUP_ID = "smart";
var SMART_GROUP_LABEL = "智能优化";
var DEFAULT_SELECTED_GROUP_ID = SMART_GROUP_ID;
var PROMPT_GROUPS_SCHEMA_VERSION = 7;
var MAX_INPUT_CHARS = 2e4;
var MAX_SYSTEM_PROMPT_CHARS = 2e4;
var MAX_OUTPUT_TOKENS = 4096;
var OPTIMIZER_TIMEOUT_MS = 6e4;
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
function buildOptimizationSystemPrompt({ basePrompt, groups } = {}) {
  const base = normalizeSystemPrompt(basePrompt) || DEFAULT_SYSTEM_PROMPT;
  const list = Array.isArray(groups) ? groups : parsePromptGroups(groups);
  const scenes = list.map((group) => {
    const body = String(group.prompt ?? "").replace(/\r\n?/g, "\n").split("\n").map((line) => `> ${line}`).join("\n");
    return `### ${group.label}
${body}`;
  }).join("\n\n");
  return scenes === "" ? base : `${base}

${scenes}`;
}
function buildOptimizationUserPrompt(text, { smart = true, sceneLabel } = {}) {
  const label = typeof sceneLabel === "string" ? sceneLabel.trim() : "";
  const instruction = smart === true || label === "" ? "请根据内容的场景智能优化" : `请使用“${label}”场景`;
  return `请优化以下提示词，${instruction}：
${text}`;
}
function stripMarkdownFormatting(raw) {
  const stash = [];
  const hold = (value) => {
    const token = `${stash.length}`;
    stash.push(value);
    return token;
  };
  let text = String(raw ?? "").replace(/\r\n?/g, "\n");
  text = text.replace(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/gm, (_, code) => hold(code.replace(/\n$/, "")));
  text = text.replace(/^[ \t]*(?:```|~~~).*$/gm, "");
  text = text.replace(/`([^`\n]+)`/g, (_, code) => hold(code));
  text = text.replace(/!\[([^\]\n]*)\]\(([^\s)]+)(?:\s+["'][^"']*["'])?\)/g, (_, alt, url) => alt === "" ? url : `${alt}（${url}）`);
  text = text.replace(/\[([^\]\n]+)\]\(([^\s)]+)(?:\s+["'][^"']*["'])?\)/g, (_, label, url) => label === url ? url : `${label}（${url}）`);
  text = text.replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)+\|?[ \t]*$/gm, "");
  text = text.replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (line, inner) => inner.split("|").map((cell) => cell.trim()).join(" ｜ "));
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "").replace(/[ \t]+#{1,6}[ \t]*$/gm, "");
  text = text.replace(/^[ \t]*(?:>[ \t]?)+/gm, "");
  text = text.replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, "");
  text = text.replace(/^([ \t]*)[-*+][ \t]+\[([ xX])\][ \t]+/gm, (_, indent, mark) => `${indent}${mark.toLowerCase() === "x" ? "☑" : "☐"} `);
  text = text.replace(/^([ \t]*)[-*+][ \t]+/gm, "$1• ");
  text = text.replace(/\*\*\*([^*\n]+?)\*\*\*/g, "$1");
  text = text.replace(/\*\*([^*\n]+?)\*\*/g, "$1");
  text = text.replace(/__([^_\n]*[\s\u3400-\u9fff][^_\n]*?)__/g, "$1");
  text = text.replace(/~~([^~\n]+?)~~/g, "$1");
  text = text.replace(/(^|[^*\w])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?=$|[^*\w])/gm, "$1$2");
  text = text.replace(/(^|[\s(（【])_([^_\n]*[\s\u3400-\u9fff][^_\n]*?)_(?=$|[\s)）】，。；！？])/gm, "$1$2");
  text = text.replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, "$1");
  text = text.replace(/<!--[\s\S]*?-->/g, "");
  text = text.replace(/<\/?(?:strong|b|em|i|u|s|del|code|mark|span|br|p|div)(?:\s[^>]*)?\/?>/gi, "");
  for (let pass = 0; pass < 3 && text.includes(""); pass += 1) text = text.replace(/\uE000(\d+)\uE001/g, (_, index) => stash[Number(index)] ?? "");
  return text.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}
function sanitizeOptimizedText(raw) {
  let text = String(raw ?? "").replace(/^\uFEFF/u, "").replace(/\r\n?/g, "\n").trim();
  const fenced = /^```[^\r\n]*\r?\n([\s\S]*?)\r?\n```\s*$/u.exec(text);
  if (fenced !== null) text = fenced[1].trim();
  text = stripMarkdownFormatting(text);
  const quotePairs = [["“", "”"], ["‘", "’"], ['"', '"'], ["'", "'"]];
  for (const [open, close] of quotePairs) {
    if (text.length >= 2 && text.startsWith(open) && text.endsWith(close)) {
      const inner = text.slice(open.length, text.length - close.length).trim();
      if (inner !== "") {
        text = inner;
        break;
      }
    }
  }
  return text.trim();
}

// src/host/optimizer.js
var OptimizerError = class extends Error {
  constructor(code, message, status = 502, cause) {
    super(message, cause === void 0 ? void 0 : { cause });
    this.name = "OptimizerError";
    this.code = code;
    this.status = status;
  }
};
var KNOWN_MESSAGES = {
  EMPTY_INPUT: "请先输入需要优化的内容。",
  INPUT_TOO_LONG: "输入内容过长，请精简后重试。",
  EMPTY_SYSTEM_PROMPT: "优化器的 system prompt 不能为空，请在插件配置中填写或恢复默认。",
  NO_MODEL: "未找到可用的模型，请先在 DSH 中选择模型或配置默认模型。",
  LLM_UNAVAILABLE: "模型服务尚未就绪，请稍后重试。",
  TIMEOUT: "模型响应超时，原始文本未改动，请稍后重试。",
  EMPTY_RESPONSE: "模型没有返回可用的优化结果，原始文本未改动，请重试。",
  OUTPUT_TRUNCATED: "优化结果超出长度上限，原始文本未改动，请缩短输入后重试。",
  UNEXPECTED_OUTPUT: "模型返回了非文本结果，原始文本未改动，请重试。",
  MISSING_CREDENTIAL: "当前模型缺少凭据，请先在 DSH 中登录或配置 API Key。",
  INVALID_CREDENTIAL: "当前模型的凭据无效，请检查 DSH 的登录状态或 API Key。",
  AUTH: "模型认证失败，请检查 DSH 的登录状态或 API Key。",
  RATE_LIMIT: "模型请求过于频繁，请稍后重试。",
  QUOTA: "模型额度不足，请检查账户余额或配额。",
  ACCOUNT_QUOTA: "模型额度不足，请检查账户余额或配额。",
  CONTEXT_WINDOW_EXCEEDED: "输入内容超过模型上下文长度，请精简后重试。",
  NO_ADAPTER: "当前选择的模型不可用，请检查 DSH 的模型配置。",
  NETWORK: "无法连接到模型服务，请检查网络后重试。",
  EMPTY_OPTIMIZED: "模型返回了空结果，原始文本未改动，请重试。"
};
function publicMessageForCode(code, fallback) {
  if (typeof code === "string" && KNOWN_MESSAGES[code] !== void 0) return KNOWN_MESSAGES[code];
  if (typeof code === "string" && /^HTTP_\d+$/u.test(code)) {
    return `模型服务返回错误（HTTP ${code.slice(5)}），请稍后重试。`;
  }
  const detail = String(fallback ?? "").trim();
  return detail === "" ? "优化失败，原始文本未改动，请稍后重试。" : detail.slice(0, 300);
}
function resolveModelRoute(ctx, sessionId) {
  const service = (name2) => {
    try {
      return ctx?.get?.(name2) ?? ctx?.[name2];
    } catch {
      return void 0;
    }
  };
  const valid = (selection) => selection !== null && typeof selection === "object" && typeof selection.provider === "string" && selection.provider !== "" && typeof selection.model === "string" && selection.model !== "";
  if (typeof sessionId === "string" && sessionId !== "") {
    try {
      const agent = service("agents")?.get?.(sessionId);
      const selection = agent?.model?.current?.() ?? agent?.agent?.model?.current?.();
      if (valid(selection)) return { provider: selection.provider, model: selection.model };
    } catch {
    }
  }
  try {
    const selection = service("agentDefaultModel")?.currentSelection?.();
    if (valid(selection)) return { provider: selection.provider, model: selection.model };
  } catch {
  }
  return void 0;
}
function readConfigValue(ref, fallback) {
  if (ref !== null && typeof ref === "object" && typeof ref.get === "function") {
    const value = ref.get();
    return value === void 0 ? fallback : value;
  }
  return ref === void 0 ? fallback : ref;
}
var OPTIMIZATION_REASONING_EFFORT = "high";
async function selectReasoningEffort({ llm, route, signal } = {}) {
  if (!llm || typeof llm.resolveModelInfo !== "function" || !route || typeof route.provider !== "string" || typeof route.model !== "string") return void 0;
  let info;
  try {
    info = await llm.resolveModelInfo(route.provider, route.model, signal);
  } catch (error) {
    if (signal?.aborted) throw new OptimizerError("TIMEOUT", KNOWN_MESSAGES.TIMEOUT, 504, error);
    return void 0;
  }
  const reasoning = info?.reasoning;
  const efforts = Array.isArray(reasoning?.efforts) ? reasoning.efforts.map((effort) => effort?.id).filter((id) => typeof id === "string" && id !== "") : [];
  if (efforts.length === 0) return void 0;
  for (const preferred of [OPTIMIZATION_REASONING_EFFORT, route.reasoningEffort, reasoning?.defaultEffort]) {
    if (typeof preferred === "string" && efforts.includes(preferred)) return preferred;
  }
  const nonOff = efforts.filter((effort) => effort !== "off");
  return nonOff.length > 0 ? nonOff[nonOff.length - 1] : efforts[efforts.length - 1];
}
async function streamModelText({ llm, route, systemPrompt, messages, signal, maxTokens, reasoningEffort }) {
  if (!llm || typeof llm.stream !== "function") throw new OptimizerError("LLM_UNAVAILABLE", KNOWN_MESSAGES.LLM_UNAVAILABLE, 503);
  if (!route || typeof route.provider !== "string" || typeof route.model !== "string") {
    throw new OptimizerError("NO_MODEL", KNOWN_MESSAGES.NO_MODEL, 503);
  }
  const partials = /* @__PURE__ */ new Map();
  const order = [];
  const ensure = (index, type) => {
    let partial = partials.get(index);
    if (partial === void 0) {
      partial = { type, text: "", closed: false };
      partials.set(index, partial);
      order.push(index);
    }
    return partial;
  };
  let finish;
  let usage;
  const options = {
    provider: route.provider,
    model: route.model,
    system: systemPrompt,
    messages,
    maxTokens,
    ...typeof reasoningEffort === "string" && reasoningEffort !== "" ? { reasoningEffort } : {},
    ...signal === void 0 ? {} : { signal }
  };
  let stream;
  try {
    stream = llm.stream(options);
  } catch (error) {
    if (signal?.aborted) throw new OptimizerError("TIMEOUT", KNOWN_MESSAGES.TIMEOUT, 504, error);
    const code = typeof error?.code === "string" ? error.code : "OPTIMIZE_FAILED";
    throw new OptimizerError(code, publicMessageForCode(code, error?.message), 502, error);
  }
  try {
    for await (const chunk of stream) {
      if (chunk?.type === "text-delta") {
        const partial = ensure(chunk.index, "text");
        if (partial.type === "text" && !partial.closed) partial.text += chunk.text;
      } else if (chunk?.type === "block-start") {
        ensure(chunk.index, chunk.blockType);
      } else if (chunk?.type === "block-end") {
        const partial = ensure(chunk.index, chunk.block?.type);
        if (!partial.closed) {
          partial.closed = true;
          if (chunk.block?.type === "text" && typeof chunk.block.text === "string") partial.text = chunk.block.text;
        }
      } else if (chunk?.type === "usage") {
        usage = chunk.usage;
      } else if (chunk?.type === "finish") {
        finish = chunk.reason;
      }
    }
  } catch (error) {
    if (signal?.aborted) throw new OptimizerError("TIMEOUT", KNOWN_MESSAGES.TIMEOUT, 504, error);
    const code = typeof error?.code === "string" ? error.code : "OPTIMIZE_FAILED";
    throw new OptimizerError(code, publicMessageForCode(code, error?.message), 502, error);
  }
  if (signal?.aborted) throw new OptimizerError("TIMEOUT", KNOWN_MESSAGES.TIMEOUT, 504);
  if (finish === void 0) throw new OptimizerError("EMPTY_RESPONSE", KNOWN_MESSAGES.EMPTY_RESPONSE, 502);
  if (finish.kind === "error" || finish.kind === "aborted") {
    const failure = finish.failure ?? {};
    const code = typeof failure.code === "string" ? failure.code : "OPTIMIZE_FAILED";
    throw new OptimizerError(code, publicMessageForCode(code, failure.message), code === "TIMEOUT" ? 504 : 502);
  }
  if (finish.kind === "max-tokens") throw new OptimizerError("OUTPUT_TRUNCATED", KNOWN_MESSAGES.OUTPUT_TRUNCATED, 502);
  if (finish.kind !== "stop") throw new OptimizerError("UNEXPECTED_OUTPUT", KNOWN_MESSAGES.UNEXPECTED_OUTPUT, 502);
  const textPartials = order.filter((index) => partials.get(index).type === "text").map((index) => partials.get(index).text);
  if (textPartials.length === 0) throw new OptimizerError("EMPTY_RESPONSE", KNOWN_MESSAGES.EMPTY_RESPONSE, 502);
  return { text: textPartials.join(""), usage: usage ?? null };
}
async function runOptimization({ llm, route, systemPrompt, text, signal, maxTokens = MAX_OUTPUT_TOKENS, reasoningEffort, smart = true, sceneLabel }) {
  const effort = reasoningEffort === void 0 ? await selectReasoningEffort({ llm, route, signal }) : reasoningEffort;
  const result = await streamModelText({
    llm,
    route,
    systemPrompt,
    signal,
    maxTokens,
    reasoningEffort: effort,
    messages: [{ role: "user", content: [{ type: "text", text: buildOptimizationUserPrompt(text, { smart, sceneLabel }) }] }]
  });
  const optimizedText = sanitizeOptimizedText(result.text);
  if (optimizedText === "") throw new OptimizerError("EMPTY_OPTIMIZED", KNOWN_MESSAGES.EMPTY_OPTIMIZED, 502);
  return { optimizedText, usage: result.usage, reasoningEffort: effort ?? null };
}

// src/host/index.js
var name = PLUGIN_ID;
var inject = ["llm"];
var Config = Schema.object({
  /** Shared quality standard (system prompt) prepended to every group. */
  systemPrompt: Schema.string().default(DEFAULT_SYSTEM_PROMPT).volatile(),
  /** Single merged option 发送前优化: optimize before sending and send the optimized message. */
  optimizeBeforeSend: Schema.boolean().default(false).volatile(),
  /** How long transient operation notices stay visible; 0 keeps them until dismissed. */
  noticeDurationMs: Schema.number().step(1).min(0).max(MAX_NOTICE_DURATION_MS).default(DEFAULT_NOTICE_DURATION_MS).volatile(),
  /** Composer scene selection: 'smart' appends the intelligent-optimization instruction; any other id names that concrete scene. */
  selectedGroupId: Schema.string().default(DEFAULT_SELECTED_GROUP_ID).volatile(),
  /** Editable groups as a JSON array string: [{ id, label, description, prompt }]. */
  groupsJson: Schema.string().default(DEFAULT_PROMPT_GROUPS_JSON).volatile()
});
function json(data, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}
function errorResponse(error) {
  const known = error instanceof OptimizerError ? error : void 0;
  const code = known?.code ?? (typeof error?.code === "string" ? error.code : "OPTIMIZE_FAILED");
  let status = known?.status ?? (code === "NO_MODEL" || code === "LLM_UNAVAILABLE" ? 503 : 502);
  if (code === "NO_MODEL" || code === "LLM_UNAVAILABLE") status = 503;
  if (code === "TIMEOUT") status = 504;
  const message = known?.message ?? publicMessageForCode(code, error?.message);
  return json({ ok: false, error: { code, message } }, status);
}
function statusForPublicError(code) {
  if (code === "NO_MODEL" || code === "LLM_UNAVAILABLE") return 503;
  if (code === "TIMEOUT") return 504;
  return 502;
}
function currentSystemPrompt(config) {
  const raw = readConfigValue(config?.systemPrompt, DEFAULT_SYSTEM_PROMPT);
  const prompt = resolveStoredSystemPrompt(raw);
  if (prompt === "" || prompt.length > MAX_SYSTEM_PROMPT_CHARS) throw new OptimizerError("EMPTY_SYSTEM_PROMPT", publicMessageForCode("EMPTY_SYSTEM_PROMPT"), 400);
  return prompt;
}
function currentOptimizationProfile(config, requestedGroupId) {
  const basePrompt = currentSystemPrompt(config);
  const groups = parsePromptGroups(readConfigValue(config?.groupsJson, DEFAULT_PROMPT_GROUPS_JSON));
  const selectedGroupId = readConfigValue(config?.selectedGroupId, DEFAULT_SELECTED_GROUP_ID);
  const preferredId = typeof requestedGroupId === "string" && requestedGroupId !== "" ? requestedGroupId : selectedGroupId;
  const smart = isSmartGroupId(preferredId);
  const group = smart ? { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL } : findPromptGroup(groups, preferredId);
  return { group, groups, smart, systemPrompt: buildOptimizationSystemPrompt({ basePrompt, groups }) };
}
async function handleOptimizeRequest(ctx, config, request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: { code: "INVALID_JSON", message: "请求体不是合法 JSON。" } }, 400);
  }
  const text = body?.text;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : void 0;
  if (typeof text !== "string" || text.trim() === "") {
    return errorResponse(new OptimizerError("EMPTY_INPUT", publicMessageForCode("EMPTY_INPUT"), 400));
  }
  if (text.length > MAX_INPUT_CHARS) {
    return json({ ok: false, error: { code: "INPUT_TOO_LONG", message: `输入内容过长（最多 ${MAX_INPUT_CHARS} 个字符），请精简后重试。` } }, 413);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OPTIMIZER_TIMEOUT_MS);
  timeout.unref?.();
  const clientSignal = request.signal;
  const abortOnClientCancel = () => {
    controller.abort();
  };
  if (clientSignal !== void 0) {
    if (clientSignal.aborted) controller.abort();
    else clientSignal.addEventListener("abort", abortOnClientCancel, { once: true });
  }
  try {
    const route = resolveModelRoute(ctx, sessionId);
    if (route === void 0) throw new OptimizerError("NO_MODEL", publicMessageForCode("NO_MODEL"), 503);
    const llm = ctx?.llm ?? ctx?.get?.("llm");
    const startedAt = Date.now();
    const { group, smart, systemPrompt } = currentOptimizationProfile(config, body?.groupId);
    const result = await runOptimization({
      llm,
      route,
      systemPrompt,
      text,
      signal: controller.signal,
      smart,
      sceneLabel: smart ? void 0 : group.label
    });
    return json({
      ok: true,
      optimizedText: result.optimizedText,
      model: { provider: route.provider, model: route.model },
      group: { id: group.id, label: group.label },
      usage: result.usage,
      reasoning: { optimization: result.reasoningEffort ?? null },
      durationMs: Date.now() - startedAt
    });
  } catch (error) {
    if (clientSignal?.aborted) {
      return json({ ok: false, error: { code: "CLIENT_ABORTED", message: "请求已取消。" } }, 499);
    }
    let failure = error;
    if (controller.signal.aborted && !(error instanceof OptimizerError)) {
      failure = new OptimizerError("TIMEOUT", publicMessageForCode("TIMEOUT"), 504, error);
    } else if (!(error instanceof OptimizerError)) {
      const code = typeof error?.code === "string" ? error.code : "OPTIMIZE_FAILED";
      failure = new OptimizerError(code, publicMessageForCode(code, error?.message), statusForPublicError(code), error);
    }
    ctx?.logger?.warn?.(`${PLUGIN_ID}: optimization failed (${failure.code})`);
    return errorResponse(failure);
  } finally {
    clearTimeout(timeout);
    clientSignal?.removeEventListener("abort", abortOnClientCancel);
  }
}
function apply(ctx, config) {
  ctx.inject(["settings"], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber));
  });
  ctx.inject(["connection"], (scoped) => {
    scoped.effect(() => scoped.connection.fetch.register({
      path: `${API_PREFIX}/optimize`,
      methods: ["POST"],
      requestBody: "buffered",
      fetch: (request) => handleOptimizeRequest(ctx, config, request)
    }));
    scoped.effect(() => scoped.connection.fetch.register({
      path: `${API_PREFIX}/health`,
      methods: ["GET"],
      fetch: () => json({ ok: true, plugin: PLUGIN_ID, version: "1.0.0" })
    }));
  });
}
export {
  Config,
  apply,
  currentOptimizationProfile,
  currentSystemPrompt,
  handleOptimizeRequest,
  inject,
  name
};
