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
function validateVolatileSchema(schema, path3 = [], blocked = false, seen = /* @__PURE__ */ new Map()) {
  const states = seen.get(schema) ?? /* @__PURE__ */ new Set();
  if (states.has(blocked)) return;
  states.add(blocked);
  seen.set(schema, states);
  if (schema.meta?.volatile && blocked) throw new ValidationError("volatile fields require a fixed object path without an enclosing volatile field", { path: path3 });
  const nested = blocked || !!schema.meta?.volatile;
  if (schema.dict) for (const [key, child] of Object.entries(schema.dict)) validateVolatileSchema(child, [...path3, key], nested, seen);
  if (schema.sKey) validateVolatileSchema(schema.sKey, [...path3, "<key>"], true, seen);
  if (schema.inner && (schema.type !== "lazy" || schema.inner[kSchema])) validateVolatileSchema(schema.inner, [...path3, "*"], true, seen);
  if (schema.list) for (let index = 0; index < schema.list.length; index++) validateVolatileSchema(schema.list[index], [...path3, String(index)], true, seen);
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

// src/host/prompt-files.js
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// src/shared/prompt.js
var PLUGIN_ID = "dsh-prompt-optimizer";
var API_PREFIX = "/api/dsh-prompt-optimizer";
var SMART_GROUP_ID = "smart";
var SMART_GROUP_LABEL = "智能匹配";
var DEFAULT_SELECTED_GROUP_ID = SMART_GROUP_ID;
var MAX_INPUT_CHARS = 2e4;
var MAX_SYSTEM_PROMPT_CHARS = 2e4;
var MAX_OUTPUT_TOKENS = 4096;
var OPTIMIZER_TIMEOUT_MS = 6e4;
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
    let role2;
    try {
      role2 = parseScenePromptFile(id, sceneFiles?.[id]);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith(filename + ":")) throw error;
      throw new Error(filename + ": " + (error?.message || "invalid role file"));
    }
    if (role2.label.length > MAX_GROUP_LABEL_CHARS) throw new Error(filename + ": label exceeds " + MAX_GROUP_LABEL_CHARS + " characters");
    if (role2.description.length > MAX_GROUP_DESCRIPTION_CHARS) throw new Error(filename + ": description exceeds " + MAX_GROUP_DESCRIPTION_CHARS + " characters");
    if (role2.prompt.length > MAX_GROUP_PROMPT_CHARS) throw new Error(filename + ": prompt exceeds " + MAX_GROUP_PROMPT_CHARS + " characters");
    scenes.push(Object.freeze({ id, label: role2.label, description: role2.description, prompt: role2.prompt, enabled: true }));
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
    const json2 = JSON.stringify(groups);
    return json2 === DEFAULT_PROMPT_GROUPS_JSON2 ? "" : json2;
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

// src/shared/expert-prompt.js
var EXPERT_PROMPT_SERVICE = "promptOptimizerExpertPrompt";
var EXPERT_PROMPT_FILENAME = "expert_default.md";
var MAX_EXPERT_PROMPT_CHARS = 64e3;
function normalizeExpertPrompt(raw) {
  return String(raw ?? "").replace(/^\uFEFF/u, "").replace(/\r\n?/g, "\n").trim();
}
function resolveExpertPrompt(raw, defaultPrompt) {
  const normalized = normalizeExpertPrompt(raw);
  return normalized === "" ? normalizeExpertPrompt(defaultPrompt) : normalized;
}

// src/host/prompt-files.js
var PROMPT_FILES = Object.freeze({
  smart: SMART_PROMPT_FILENAME,
  expert: EXPERT_PROMPT_FILENAME,
  scenes: Object.freeze(Object.fromEntries(BUILTIN_SCENE_IDS.map((id) => [id, id + "_default.md"])))
});
function resolvePromptDirectory() {
  const override = typeof process.env.DSH_PROMPT_DIR === "string" && process.env.DSH_PROMPT_DIR.trim() !== "" ? path.resolve(process.env.DSH_PROMPT_DIR) : void 0;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = override === void 0 ? [path.join(here, "prompt"), path.join(here, "..", "..", "prompt")] : [override];
  const found = candidates.find((directory) => existsSync(path.join(directory, SMART_PROMPT_FILENAME)));
  if (found === void 0) throw new Error("无法定位 prompt 目录（需要 " + SMART_PROMPT_FILENAME + "）：" + candidates.join(" ; "));
  return found;
}
var PROMPT_DIRECTORY = resolvePromptDirectory();
function readPromptFile(directory, filename) {
  const file = path.join(directory, filename);
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch (error) {
    throw new Error("无法读取提示词文件：" + file, { cause: error });
  }
  const text = normalizePromptAsset(raw);
  if (text === "") throw new Error("提示词文件为空：" + file);
  return text;
}
function loadPromptAssets(directory = PROMPT_DIRECTORY) {
  return {
    smartDefault: readPromptFile(directory, PROMPT_FILES.smart),
    expertDefault: normalizeExpertPrompt(readPromptFile(directory, PROMPT_FILES.expert)),
    sceneFiles: Object.fromEntries(BUILTIN_SCENE_IDS.map((id) => [id, readPromptFile(directory, PROMPT_FILES.scenes[id])]))
  };
}
var promptAssets = loadPromptAssets();
var promptKit = createPromptKit(promptAssets);
var DEFAULT_EXPERT_PROMPT = promptAssets.expertDefault;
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

// src/shared/reasoning-config.js
var DEFAULT_REASONING_EFFORT = "low";
function normalizeReasoningEffort(value, fallback = "") {
  const effort = typeof value === "string" ? value.trim() : "";
  return effort === "" ? fallback : effort;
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
  SYSTEM_PROMPT_TOO_LONG: "智能提示词超出长度上限，请在插件配置中缩短后重试。",
  EXPERT_PROMPT_TOO_LONG: "提示词专家的自定义提示词超出长度上限，请在插件配置中缩短后重试。",
  NO_MODEL: "未找到可用的模型，请先在 DSH 中选择模型或配置默认模型。",
  LLM_UNAVAILABLE: "模型服务尚未就绪，请稍后重试。",
  TIMEOUT: "模型响应超时，原始文本未改动，请稍后重试。",
  EMPTY_RESPONSE: "模型没有返回可用的优化结果，原始文本未改动，请重试。",
  OUTPUT_TRUNCATED: "优化结果超出长度上限，原始文本未改动，请缩短输入后重试。",
  UNEXPECTED_OUTPUT: "模型返回了非文本结果，原始文本未改动，请重试。",
  EMPTY_OPTIMIZED: "模型返回了空结果，原始文本未改动，请重试。",
  MODEL_MISSING_INPUT: "模型反馈没有收到待优化原文，原始文本未改动，请重试。"
};
var GENERIC_MESSAGE = "优化失败，原始文本未改动，请稍后重试。";
var STATUS_BY_CODE = Object.freeze({
  EMPTY_INPUT: 400,
  INPUT_TOO_LONG: 413,
  SYSTEM_PROMPT_TOO_LONG: 400,
  EXPERT_PROMPT_TOO_LONG: 400,
  NO_MODEL: 503,
  LLM_UNAVAILABLE: 503,
  TIMEOUT: 504
});
function publicMessageForCode(code) {
  return typeof code === "string" && Object.hasOwn(KNOWN_MESSAGES, code) ? KNOWN_MESSAGES[code] : GENERIC_MESSAGE;
}
function publicError(code, cause) {
  const known = typeof code === "string" && Object.hasOwn(KNOWN_MESSAGES, code) ? code : "OPTIMIZE_FAILED";
  return new OptimizerError(known, publicMessageForCode(known), STATUS_BY_CODE[known] ?? 502, cause);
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
var EMPTY_INPUT_META_REPLY = /^(?:待优化(?:正文|原文)(?:内容)?(?:为空|缺失|未提供)|(?:未|没有)(?:看到|收到|提供|检测到|识别到).{0,12}待优化(?:正文|原文)|请(?:先)?(?:粘贴|提供|输入|补充|发送).{0,12}(?:待优化(?:正文|原文)|需要改写的原文))/u;
var OPTIMIZATION_REASONING_EFFORT = "low";
var OPTIMIZER_OUTPUT_TOKEN_CEILING = 16384;
var OPTIMIZER_OUTPUT_TOKENS_PER_INPUT_CHAR = 2;
var OPTIMIZER_TIMEOUT_MS_PER_EXTRA_OUTPUT_TOKEN = 16;
function desiredOutputTokens(text) {
  const chars = typeof text === "string" ? text.length : 0;
  const scaled = Math.ceil(chars * OPTIMIZER_OUTPUT_TOKENS_PER_INPUT_CHAR);
  return Math.min(OPTIMIZER_OUTPUT_TOKEN_CEILING, Math.max(MAX_OUTPUT_TOKENS, scaled));
}
function outputTokenBudgetFor(text, modelDefaultMaxTokens) {
  const desired = desiredOutputTokens(text);
  if (Number.isSafeInteger(modelDefaultMaxTokens) && modelDefaultMaxTokens > 0) return Math.min(desired, modelDefaultMaxTokens);
  return Math.min(desired, MAX_OUTPUT_TOKENS);
}
function optimizationTimeoutMsFor(text) {
  const extraTokens = Math.max(0, desiredOutputTokens(text) - MAX_OUTPUT_TOKENS);
  return OPTIMIZER_TIMEOUT_MS + extraTokens * OPTIMIZER_TIMEOUT_MS_PER_EXTRA_OUTPUT_TOKEN;
}
async function resolveOptimizationModelInfo({ llm, route, signal } = {}) {
  if (!llm || typeof llm.resolveModelInfo !== "function" || !route || typeof route.provider !== "string" || typeof route.model !== "string") return void 0;
  let info;
  try {
    info = await llm.resolveModelInfo(route.provider, route.model, signal);
  } catch (error) {
    if (signal?.aborted) throw publicError("TIMEOUT", error);
    return void 0;
  }
  if (signal?.aborted) throw publicError("TIMEOUT");
  return info;
}
function pickOptimizationReasoningEffort(info, preferredEffort) {
  const efforts = Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts.map((effort) => effort?.id).filter((id) => typeof id === "string" && id !== "") : [];
  if (efforts.length === 0) return void 0;
  const wanted = normalizeReasoningEffort(preferredEffort);
  if (wanted !== "" && efforts.includes(wanted)) return wanted;
  const enabled = efforts.filter((effort) => effort !== "off");
  return enabled.length > 0 ? enabled[0] : efforts[0];
}
async function streamModelText({ llm, route, systemPrompt, messages, signal, maxTokens, reasoningEffort, onDelta }) {
  if (!llm || typeof llm.stream !== "function") throw publicError("LLM_UNAVAILABLE");
  if (!route || typeof route.provider !== "string" || typeof route.model !== "string") throw publicError("NO_MODEL");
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
  const visibleText = () => order.filter((index) => partials.get(index).type === "text").map((index) => partials.get(index).text).join("");
  let lastNotified = "";
  const notify = () => {
    if (typeof onDelta !== "function") return;
    const text = visibleText();
    if (text === lastNotified) return;
    lastNotified = text;
    onDelta(text);
  };
  let finish;
  const options = {
    provider: route.provider,
    model: route.model,
    system: systemPrompt,
    messages,
    maxTokens,
    temperature: 0,
    ...typeof reasoningEffort === "string" && reasoningEffort !== "" ? { reasoningEffort } : {},
    ...signal === void 0 ? {} : { signal }
  };
  let stream;
  try {
    stream = llm.stream(options);
  } catch (error) {
    throw signal?.aborted === true ? publicError("TIMEOUT", error) : publicError(error?.code, error);
  }
  try {
    for await (const chunk of stream) {
      if (chunk?.type === "text-delta") {
        const partial = ensure(chunk.index, "text");
        if (partial.type === "text" && !partial.closed) {
          partial.text += chunk.text;
          notify();
        }
      } else if (chunk?.type === "block-start") {
        ensure(chunk.index, chunk.blockType);
      } else if (chunk?.type === "block-end") {
        const partial = ensure(chunk.index, chunk.block?.type);
        if (!partial.closed) {
          partial.closed = true;
          if (chunk.block?.type === "text" && typeof chunk.block.text === "string") partial.text = chunk.block.text;
          notify();
        }
      } else if (chunk?.type === "finish") {
        finish = chunk.reason;
      }
    }
  } catch (error) {
    throw signal?.aborted === true ? publicError("TIMEOUT", error) : publicError(error?.code, error);
  }
  if (signal?.aborted === true) throw publicError("TIMEOUT");
  if (finish === void 0) throw publicError("EMPTY_RESPONSE");
  if (finish.kind === "error" || finish.kind === "aborted") throw publicError(finish.failure?.code);
  if (finish.kind === "max-tokens") throw publicError("OUTPUT_TRUNCATED");
  if (finish.kind !== "stop") throw publicError("UNEXPECTED_OUTPUT");
  if (order.filter((index) => partials.get(index).type === "text").length === 0) throw publicError("EMPTY_RESPONSE");
  return visibleText();
}
function compressBlankLines(value) {
  return String(value ?? "").replace(/\r\n?/g, "\n").split("\n").filter((line) => line.trim() !== "").join("\n");
}
async function runOptimization({ llm, route, systemPrompt, smartPrompt, conversationContext, text, signal, maxTokens, reasoningEffort, reasoningPreference, onDelta }) {
  const info = reasoningEffort === void 0 || maxTokens === void 0 ? await resolveOptimizationModelInfo({ llm, route, signal }) : void 0;
  const effort = reasoningEffort === void 0 ? pickOptimizationReasoningEffort(info, reasoningPreference ?? OPTIMIZATION_REASONING_EFFORT) : reasoningEffort;
  const tokenBudget = maxTokens === void 0 ? outputTokenBudgetFor(text, info?.defaultMaxTokens) : maxTokens;
  const raw = await streamModelText({
    llm,
    route,
    systemPrompt,
    signal,
    maxTokens: tokenBudget,
    reasoningEffort: effort,
    onDelta,
    messages: [{ role: "user", content: [{ type: "text", text: buildOptimizationUserPrompt(text, { smartPrompt, conversationContext }) }] }]
  });
  const optimizedText = compressBlankLines(String(raw ?? "").trim());
  if (optimizedText === "") throw publicError("EMPTY_OPTIMIZED");
  if (EMPTY_INPUT_META_REPLY.test(optimizedText)) throw publicError("MODEL_MISSING_INPUT");
  return { optimizedText };
}

// src/host/auxiliary-route.js
var AUXILIARY_MODEL_SERVICE = "auxiliaryModel";
function getAuxiliaryModelService(ctx) {
  try {
    return ctx?.get?.(AUXILIARY_MODEL_SERVICE) ?? ctx?.[AUXILIARY_MODEL_SERVICE] ?? void 0;
  } catch {
    return void 0;
  }
}
function validRoute(selection) {
  return selection !== null && typeof selection === "object" && typeof selection.provider === "string" && selection.provider !== "" && typeof selection.model === "string" && selection.model !== "";
}
async function resolveSharedAuxiliaryRoute({ service, llm, signal }) {
  try {
    const config = service?.config;
    const selection = typeof config?.model?.get === "function" ? config.model.get() : void 0;
    if (validRoute(selection)) return { provider: selection.provider, model: selection.model };
    if (selection === "automatic" && typeof llm?.isModelInCatalog === "function") {
      for (const candidate of Array.isArray(config?.candidates) ? config.candidates : []) {
        if (!validRoute(candidate)) continue;
        if (signal?.aborted === true) return void 0;
        try {
          if (await llm.isModelInCatalog(candidate.provider, candidate.model)) {
            return { provider: candidate.provider, model: candidate.model };
          }
        } catch {
        }
      }
    }
  } catch {
  }
  return void 0;
}
async function resolveEffectiveModelRoute({ ctx, sessionId, modelSource, signal } = {}) {
  const primary = resolveModelRoute(ctx, sessionId);
  const service = getAuxiliaryModelService(ctx);
  const auxiliaryAvailable = service !== void 0;
  if (modelSource !== "auxiliary" || service === void 0) {
    return { route: primary, source: "primary", auxiliaryAvailable };
  }
  const llm = ctx?.llm ?? ctx?.get?.("llm");
  const route = await resolveSharedAuxiliaryRoute({ service, llm, signal });
  if (route === void 0) return { route: primary, source: "primary", auxiliaryAvailable: true };
  return { route, source: "auxiliary", auxiliaryAvailable: true };
}

// src/host/compat.js
import { createHash } from "node:crypto";
var LEGACY_SYSTEM_PROMPT_HASHES = Object.freeze([
  // 2026-12-16 persisted five-scene base (574 chars) observed in the desktop profile.
  "2cffd2bb78fe31f6c5e4fbe550243c7107575468fde52e6e6835b6028ee747ed",
  // Last six-scene base before the restrained rewrite (786 chars).
  "cf011e5f1db2fb3aca10cd84e13e97ea921176831b8e132b6071e5e9e75ae15f",
  // Earlier committed base (2011 chars).
  "8cf3159c10a53af0c9b74752d330e66a29ecedb4d31f8b1d88581e77e57eb5df",
  // Restrained base (783 chars) shipped before the routing-exit and length-follow rewrite.
  "530eee74ea25fd4058c29c2c7ae72528bac0d389bfaeb4ee44568e86b693c1fe"
]);
var LEGACY_GROUPS_JSON_HASHES = Object.freeze([
  // Persisted five-scene catalogue without the later communication scene.
  "c178eeb0f800af89b5f29439f4e8deb5e1d7c081b140f8dc9c4727e930e4ead6",
  // Last six-scene exhaustive catalogue before the restrained rewrite.
  "143166608caf4d8b35f8e362d452e94ebada28367ae70ce452815f4a7fd4a288",
  // Earlier committed five-scene catalogue.
  "5e1c6c83f1f88d652cd531ae592319f12066dd2d063ad3321b8be83cf19c90b4",
  // Restrained six-scene catalogue shipped before the three-beat scene rewrite.
  "8afaf129806755a6fb9294f211c35d24851da72b952860dc8f5e293b8f083fa8"
]);
function fingerprint(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
function migrateLegacySystemPrompt(raw) {
  if (typeof raw !== "string") return raw;
  const normalized = normalizeSystemPrompt(raw);
  if (normalized === "" || normalized === DEFAULT_SMART_PROMPT) return "";
  return LEGACY_SYSTEM_PROMPT_HASHES.includes(fingerprint(normalized)) ? "" : raw;
}
function migrateLegacyGroupsJson(raw) {
  if (typeof raw !== "string") return raw;
  const normalized = raw.replace(/^\uFEFF/u, "").trim();
  if (normalized === "" || normalized === DEFAULT_PROMPT_GROUPS_JSON) return "";
  return LEGACY_GROUPS_JSON_HASHES.includes(fingerprint(normalized)) ? "" : raw;
}

// src/host/optimization-log.js
import { appendFileSync, existsSync as existsSync2, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import path2 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
var LOG_LEVELS = Object.freeze(["debug", "info", "warn", "error"]);
var LOG_DIRECTORY_ENV = "DSH_PROMPT_OPTIMIZER_LOG_DIR";
function resolvePluginRoot() {
  const here = path2.dirname(fileURLToPath2(import.meta.url));
  const candidates = [here, path2.join(here, "..", "..")];
  return candidates.find((directory) => existsSync2(path2.join(directory, "prompt", "smart_default.md"))) ?? candidates[candidates.length - 1];
}
function resolveLogDirectory() {
  const override = typeof process.env[LOG_DIRECTORY_ENV] === "string" ? process.env[LOG_DIRECTORY_ENV].trim() : "";
  return override === "" ? path2.join(resolvePluginRoot(), "logs") : path2.resolve(override);
}
function pad(value) {
  return String(value).padStart(2, "0");
}
function logFilenameFor(date2) {
  return `${date2.getFullYear()}-${pad(date2.getMonth() + 1)}-${pad(date2.getDate())}.log`;
}
function logFilePathFor(date2 = /* @__PURE__ */ new Date()) {
  return path2.join(resolveLogDirectory(), logFilenameFor(date2));
}
var LOG_RETENTION_DAYS = 30;
var RETENTION_MS = LOG_RETENTION_DAYS * 24 * 60 * 60 * 1e3;
function pruneOldLogFiles(now = /* @__PURE__ */ new Date()) {
  const directory = resolveLogDirectory();
  const removed = [];
  try {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isFile() || !/^\d{4}-\d{2}-\d{2}\.log$/.test(entry.name)) continue;
      const fileDate = Date.parse(`${entry.name.slice(0, 10)}T00:00:00`);
      if (Number.isNaN(fileDate)) continue;
      if (now.getTime() - fileDate > RETENTION_MS) {
        try {
          unlinkSync(path2.join(directory, entry.name));
          removed.push(entry.name);
        } catch {
        }
      }
    }
  } catch {
  }
  return removed;
}
function appendOptimizationLog(record) {
  const file = logFilePathFor(new Date(record.timestamp ?? Date.now()));
  mkdirSync(path2.dirname(file), { recursive: true });
  pruneOldLogFiles();
  appendFileSync(file, JSON.stringify(record) + "\n", "utf8");
  return file;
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
    const name2 = field === "userLabel" ? "老板消息标识" : field === "agentLabel" ? "员工消息标识" : "省略标记";
    const max = HISTORY_CONFIG_LIMITS[field].maxChars;
    if (typeof raw !== "string") errors[field] = `${name2}必须是文本。`;
    else if (field !== "omissionMark" && text === "") errors[field] = `${name2}不能为空。`;
    else if (Array.from(text).length > max) errors[field] = `${name2}不能超过 ${max} 个字符。`;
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

// src/host/conversation-context.js
var MAX_CONTEXT_ROUNDS = DEFAULT_HISTORY_CONFIG.maxRounds;
var MAX_AGENT_MESSAGE_CHARS = DEFAULT_HISTORY_CONFIG.agentTailChars;
var RELAXED_AGENT_THRESHOLD_CHARS = DEFAULT_HISTORY_CONFIG.relaxThresholdChars;
var MAX_RELAXED_AGENT_MESSAGE_CHARS = DEFAULT_HISTORY_CONFIG.relaxedAgentTailChars;
var MAX_CONTEXT_CHARS = DEFAULT_HISTORY_CONFIG.maxTotalChars;
var CONTEXT_USER_LABEL = DEFAULT_HISTORY_CONFIG.userLabel;
var CONTEXT_AGENT_LABEL = DEFAULT_HISTORY_CONFIG.agentLabel;
var CONTEXT_TRUNCATION_MARK = DEFAULT_HISTORY_CONFIG.omissionMark;
function characterCount(value) {
  return Array.from(value).length;
}
function visibleMessageText(messageOrContent) {
  const content = Array.isArray(messageOrContent) ? messageOrContent : messageOrContent?.content;
  if (!Array.isArray(content)) return "";
  return content.filter((block) => block?.type === "text" && typeof block.text === "string").map((block) => block.text).join("");
}
function extractConversationRounds(events) {
  if (!Array.isArray(events)) return [];
  const rounds = [];
  let active;
  for (const event of events) {
    if (event === null || typeof event !== "object") continue;
    const data = event.data;
    if (event.type === "turn/start") {
      active = { turn: data?.turn, userText: "", agentText: "" };
      continue;
    }
    if (active === void 0) continue;
    if (event.type === "turn/end") {
      if (data?.turn !== active.turn) continue;
      if (data?.reason?.kind === "completed" && active.userText.trim() !== "" && active.agentText.trim() !== "") {
        rounds.push({ userText: active.userText, agentText: active.agentText });
      }
      active = void 0;
      continue;
    }
    if (event.surfaceOp !== void 0 && event.surfaceOp !== "append") continue;
    if (event.type === "user/message") {
      if (data?.source?.kind !== "user") continue;
      const text = visibleMessageText(data);
      if (text.trim() !== "") active.userText = text;
      continue;
    }
    if (event.type === "assistant/message" && data?.turn === active.turn) {
      active.agentText = visibleMessageText(data?.message);
    }
  }
  return rounds;
}
function truncateAgentMessage(text, maxChars = MAX_AGENT_MESSAGE_CHARS, omissionMark = CONTEXT_TRUNCATION_MARK) {
  const chars = Array.from(String(text ?? ""));
  if (chars.length <= maxChars) return chars.join("");
  const mark = String(omissionMark ?? "");
  return (mark === "" ? "" : mark + "\n") + chars.slice(-maxChars).join("");
}
function renderRound(round, config, agentChars = config.agentTailChars) {
  return config.userLabel + round.userText + "\n" + config.agentLabel + truncateAgentMessage(round.agentText, agentChars, config.omissionMark);
}
function resolveConfig(options) {
  if (options === void 0) return DEFAULT_HISTORY_CONFIG;
  const checked = validateHistoryConfig(options);
  return checked.ok ? checked.value : DEFAULT_HISTORY_CONFIG;
}
function buildConversationContext(rounds, options) {
  if (!Array.isArray(rounds)) return "";
  const config = resolveConfig(options);
  const eligible = rounds.filter((round) => round !== null && typeof round === "object" && typeof round.userText === "string" && round.userText.trim() !== "" && typeof round.agentText === "string" && round.agentText.trim() !== "");
  const selected = [];
  let used = 0;
  for (let index = eligible.length - 1; index >= 0 && selected.length < config.maxRounds; index -= 1) {
    const round = eligible[index];
    const text = renderRound(round, config);
    const separator = selected.length === 0 ? 0 : 1;
    const length = characterCount(text);
    if (used + separator + length > config.maxTotalChars) break;
    selected.unshift({ round, text });
    used += separator + length;
  }
  if (selected.length > 0 && used < config.relaxThresholdChars) {
    const newest = selected[selected.length - 1];
    const expanded = renderRound(newest.round, config, config.relaxedAgentTailChars);
    const extra2 = characterCount(expanded) - characterCount(newest.text);
    if (expanded !== newest.text && used + extra2 <= config.maxTotalChars) {
      newest.text = expanded;
      used += extra2;
    }
  }
  return selected.map((item) => item.text).join("\n");
}
function optionalService(ctx, name2) {
  try {
    return ctx?.get?.(name2) ?? ctx?.[name2];
  } catch {
    return void 0;
  }
}
var HISTORY_EVENT_TAIL_WINDOW = 2e3;
async function readSessionEvents(ctx, sessionId) {
  if (typeof sessionId !== "string" || sessionId === "") return [];
  let session;
  try {
    const agent = optionalService(ctx, "agents")?.get?.(sessionId);
    session = agent?.session ?? agent?.agent?.session;
  } catch {
  }
  if (session === void 0) {
    try {
      session = optionalService(ctx, "sessions")?.get?.(sessionId);
    } catch {
    }
  }
  try {
    if (typeof session?.readEvents === "function") {
      const total = typeof session.seq === "number" ? session.seq : void 0;
      const fromSeq = total !== void 0 && total > HISTORY_EVENT_TAIL_WINDOW ? Math.max(0, total - HISTORY_EVENT_TAIL_WINDOW) : void 0;
      return await session.readEvents(fromSeq);
    }
    return typeof session?.snapshotEvents === "function" ? session.snapshotEvents() : [];
  } catch {
    return [];
  }
}
async function readConversationContext(ctx, sessionId, options) {
  try {
    return buildConversationContext(extractConversationRounds(await readSessionEvents(ctx, sessionId)), options);
  } catch {
    return "";
  }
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

// src/shared/mouse-strategy.js
var OPTIMIZE_MOUSE_ACTIONS = Object.freeze([
  Object.freeze({ id: "off", label: "关闭" }),
  Object.freeze({ id: "optimize", label: "仅优化" }),
  Object.freeze({ id: "send", label: "优化并发送" })
]);
var OPTIMIZE_MOUSE_ACTION_IDS = Object.freeze(OPTIMIZE_MOUSE_ACTIONS.map((action) => action.id));
var DEFAULT_OPTIMIZE_MOUSE_ACTIONS = Object.freeze({ left: "optimize", right: "send" });
var DEFAULT_OPTIMIZE_SEND_DELAY_MS = 3e3;
var LEGACY_STRATEGY_ACTIONS = Object.freeze({
  disabled: Object.freeze({ left: "off", right: "off" }),
  "left-only": Object.freeze({ left: "optimize", right: "off" }),
  "left-only-right-send": Object.freeze({ left: "optimize", right: "send" }),
  "left-send-right-only": Object.freeze({ left: "send", right: "optimize" })
});

// src/host/index.js
var name = PLUGIN_ID;
var inject = ["llm"];
var Config = Schema.object({
  /** Editable smart prompt; empty follows the built-in default. */
  systemPrompt: Schema.string().default("").volatile(),
  /** Editable 提示词专家 persona; empty follows prompt/expert_default.md. Read live by the integrated preset. */
  expertPrompt: Schema.string().default("").volatile(),
  /** Retired automatic-send preference kept only for saved-config compatibility; never read or shown. */
  optimizeBeforeSend: Schema.boolean().default(false).volatile(),
  /** Retired two-state preference read only to migrate old configs into optimizeMouseStrategy. */
  optimizeMouseButtonsSwapped: Schema.boolean().default(false).volatile(),
  /** Retired preset id kept only to migrate existing saved configs into the two independent actions. */
  optimizeMouseStrategy: Schema.string().default("").volatile(),
  /** Independent left-button action: off | optimize | send. Default preserves optimize-only. */
  optimizeMouseLeftAction: Schema.string().default(DEFAULT_OPTIMIZE_MOUSE_ACTIONS.left).volatile(),
  /** Independent right-button action: off | optimize | send. Default preserves optimize-and-send. */
  optimizeMouseRightAction: Schema.string().default(DEFAULT_OPTIMIZE_MOUSE_ACTIONS.right).volatile(),
  /** Countdown after a successful streamed rewrite before an explicit auto-send submits. */
  optimizeSendDelayMs: Schema.number().default(DEFAULT_OPTIMIZE_SEND_DELAY_MS).volatile(),
  /** Selected adapter-owned reasoning effort: default low (thinking on); off closes thinking. */
  reasoningEffort: Schema.string().default(DEFAULT_REASONING_EFFORT).volatile(),
  /** Optimizer model source: 'auxiliary' (default) follows DSH's shared auxiliary model; 'primary' uses the session model. Releases without the auxiliary-model service always resolve to the primary model. */
  modelSource: Schema.string().default(DEFAULT_MODEL_SOURCE).volatile(),
  /** When enabled, a native send of an un-optimized draft is rewritten once before submitting; already-optimized drafts pass through untouched. Default off. */
  preSendOptimize: Schema.boolean().default(false).volatile(),
  /** Composer scene selection: 'smart' injects all scenes for routing; any real group id injects only that scene. */
  selectedGroupId: Schema.string().default(DEFAULT_SELECTED_GROUP_ID).volatile(),
  /** Editable scenes as a JSON array string; empty follows the built-in catalogue. */
  groupsJson: Schema.string().default("").volatile(),
  /** Editable history-injection parameters as JSON; empty follows the built-in defaults. */
  historyConfigJson: Schema.string().default("").volatile(),
  /** Retired workflow setting kept only so older saved configs still parse; never read or shown. */
  iterationProfilesJson: Schema.string().default("").volatile(),
  /** Retired workflow setting kept only so older saved configs still parse; never read or shown. */
  iterationProfileId: Schema.string().default("").volatile(),
  /** Retired workflow setting kept only so older saved configs still parse; never read or shown. */
  autoIterateWithoutAsking: Schema.boolean().default(false).volatile()
});
function json(data, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}
function errorResponse(error) {
  const failure = error instanceof OptimizerError ? error : publicError(error?.code, error);
  return json({ ok: false, error: { code: failure.code, message: failure.message } }, failure.status);
}
function writeOptimizationLog(ctx, record) {
  try {
    appendOptimizationLog(record);
  } catch (error) {
    ctx?.logger?.warn?.(`${PLUGIN_ID}: failed to write optimization log`);
  }
}
function currentReasoningEffort(config) {
  return normalizeReasoningEffort(readConfigValue(config?.reasoningEffort, DEFAULT_REASONING_EFFORT), DEFAULT_REASONING_EFFORT);
}
function currentModelSource(config) {
  return normalizeModelSource(readConfigValue(config?.modelSource, DEFAULT_MODEL_SOURCE));
}
async function handleReasoningEffortsRequest(ctx, config, request) {
  let sessionId;
  try {
    sessionId = new URL(request.url).searchParams.get("sessionId")?.trim() || void 0;
  } catch {
  }
  const modelSource = currentModelSource(config);
  const { route, source, auxiliaryAvailable } = await resolveEffectiveModelRoute({ ctx, sessionId, modelSource });
  if (route === void 0) {
    return json({ ok: false, error: { code: "NO_MODEL", message: "未找到当前会话或默认模型，无法读取思考档位。" } }, 503);
  }
  const llm = ctx?.llm ?? ctx?.get?.("llm");
  if (!llm || typeof llm.resolveModelInfo !== "function") {
    return json({ ok: false, error: { code: "MODEL_EFFORTS_UNAVAILABLE", message: "无法读取当前模型的思考档位，优化将沿用默认策略。" } }, 502);
  }
  let info;
  try {
    info = await llm.resolveModelInfo(route.provider, route.model);
  } catch {
    ctx?.logger?.warn?.(`${PLUGIN_ID}: failed to read model reasoning efforts`);
    return json({ ok: false, error: { code: "MODEL_EFFORTS_UNAVAILABLE", message: "无法读取当前模型的思考档位，优化将沿用默认策略。" } }, 502);
  }
  const seen = /* @__PURE__ */ new Set();
  const efforts = [];
  for (const effort of Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : []) {
    if (effort === null || typeof effort !== "object" || typeof effort.id !== "string" || effort.id.trim() === "" || seen.has(effort.id)) continue;
    seen.add(effort.id);
    const name2 = typeof effort.name === "string" && effort.name.trim() !== "" ? effort.name : effort.id;
    efforts.push({
      id: effort.id,
      name: name2,
      ...typeof effort.description === "string" && effort.description !== "" ? { description: effort.description } : {}
    });
  }
  const defaultEffort = typeof info?.reasoning?.defaultEffort === "string" && seen.has(info.reasoning.defaultEffort) ? info.reasoning.defaultEffort : void 0;
  return json({
    ok: true,
    model: {
      provider: route.provider,
      id: route.model,
      name: typeof info?.name === "string" && info.name.trim() !== "" ? info.name : route.model
    },
    efforts,
    ...defaultEffort === void 0 ? {} : { defaultEffort },
    modelSource,
    effectiveSource: source,
    auxiliaryAvailable
  });
}
function currentSystemPrompt(config) {
  const prompt = resolveSmartPrompt(migrateLegacySystemPrompt(readConfigValue(config?.systemPrompt, "")));
  if (prompt.length > MAX_SYSTEM_PROMPT_CHARS) throw publicError("SYSTEM_PROMPT_TOO_LONG");
  return prompt;
}
function currentExpertPrompt(config) {
  const raw = readConfigValue(config?.expertPrompt, "");
  const prompt = resolveExpertPrompt(raw, DEFAULT_EXPERT_PROMPT);
  if (prompt.length > MAX_EXPERT_PROMPT_CHARS) throw publicError("EXPERT_PROMPT_TOO_LONG");
  return prompt;
}
function currentOptimizationProfile(config, requestedGroupId) {
  const smartPrompt = currentSystemPrompt(config);
  const groups = parsePromptGroups(migrateLegacyGroupsJson(readConfigValue(config?.groupsJson, "")));
  const selectedGroupId = readConfigValue(config?.selectedGroupId, DEFAULT_SELECTED_GROUP_ID);
  const preferredId = typeof requestedGroupId === "string" && requestedGroupId !== "" ? requestedGroupId : selectedGroupId;
  const group = resolveSelectedGroup(groups, preferredId);
  const smart = isSmartGroupId(group.id);
  return {
    group,
    groups,
    enabledGroups: enabledPromptGroups(groups),
    smart,
    smartPrompt,
    systemPrompt: buildOptimizationSystemPrompt({
      smartPrompt,
      groups,
      groupId: smart ? void 0 : group.id
    })
  };
}
async function handleOptimizeRequest(ctx, config, request) {
  const startedAt = Date.now();
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: { code: "INVALID_JSON", message: "请求体不是合法 JSON。" } }, 400);
  }
  const text = body?.text;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : void 0;
  const mode = body?.mode === "send" || body?.mode === "auto" ? "send" : "manual";
  if (typeof text !== "string" || text.trim() === "") return errorResponse(publicError("EMPTY_INPUT"));
  if (text.length > MAX_INPUT_CHARS) return errorResponse(publicError("INPUT_TOO_LONG"));
  const controller = new AbortController();
  let timeout;
  const clientSignal = request.signal;
  const abortOnClientCancel = () => {
    controller.abort();
  };
  if (clientSignal !== void 0) {
    if (clientSignal.aborted) controller.abort();
    else clientSignal.addEventListener("abort", abortOnClientCancel, { once: true });
  }
  try {
    const { route, source: modelSourceUsed } = await resolveEffectiveModelRoute({ ctx, sessionId, modelSource: currentModelSource(config), signal: controller.signal });
    if (route === void 0) throw publicError("NO_MODEL");
    const llm = ctx?.llm ?? ctx?.get?.("llm");
    const { group, systemPrompt, smartPrompt } = currentOptimizationProfile(config, body?.groupId);
    const historyConfig = parseHistoryConfig(readConfigValue(config?.historyConfigJson, ""));
    const conversationContext = await readConversationContext(ctx, sessionId, historyConfig);
    timeout = setTimeout(() => controller.abort(), optimizationTimeoutMsFor(text));
    timeout.unref?.();
    const { optimizedText } = await runOptimization({
      llm,
      route,
      text,
      signal: controller.signal,
      smartPrompt,
      systemPrompt,
      conversationContext,
      reasoningPreference: currentReasoningEffort(config)
    });
    writeOptimizationLog(ctx, {
      timestamp: new Date(startedAt).toISOString(),
      level: "info",
      mode,
      durationMs: Date.now() - startedAt,
      success: true,
      sessionId,
      groupId: group.id,
      modelSource: modelSourceUsed,
      model: `${route.provider}/${route.model}`,
      contextChars: Array.from(conversationContext).length,
      before: text,
      after: optimizedText
    });
    return json({ ok: true, optimizedText, group: { id: group.id, label: group.label } });
  } catch (error) {
    if (clientSignal?.aborted) {
      writeOptimizationLog(ctx, {
        timestamp: new Date(startedAt).toISOString(),
        level: "warn",
        mode,
        durationMs: Date.now() - startedAt,
        success: false,
        errorCode: "CLIENT_ABORTED",
        sessionId,
        before: text,
        after: null
      });
      return json({ ok: false, error: { code: "CLIENT_ABORTED", message: "请求已取消。" } }, 499);
    }
    const failure = error instanceof OptimizerError ? error : publicError(controller.signal.aborted ? "TIMEOUT" : error?.code, error);
    writeOptimizationLog(ctx, {
      timestamp: new Date(startedAt).toISOString(),
      level: "error",
      mode,
      durationMs: Date.now() - startedAt,
      success: false,
      errorCode: failure.code,
      sessionId,
      before: text,
      after: null
    });
    ctx?.logger?.warn?.(`${PLUGIN_ID}: optimization failed (${failure.code})`);
    return errorResponse(failure);
  } finally {
    clearTimeout(timeout);
    clientSignal?.removeEventListener("abort", abortOnClientCancel);
  }
}
function serverSentEvent(event, payload) {
  return `event: ${event}
data: ${JSON.stringify(payload)}

`;
}
var DELTA_PREVIEW_THROTTLE_MS = 60;
async function handleOptimizeStreamRequest(ctx, config, request) {
  const startedAt = Date.now();
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: { code: "INVALID_JSON", message: "请求体不是合法 JSON。" } }, 400);
  }
  const text = body?.text;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : void 0;
  const mode = body?.mode === "send" || body?.mode === "auto" ? "send" : "manual";
  if (typeof text !== "string" || text.trim() === "") return errorResponse(publicError("EMPTY_INPUT"));
  if (text.length > MAX_INPUT_CHARS) return errorResponse(publicError("INPUT_TOO_LONG"));
  const runtime = new AbortController();
  let timeout;
  let lastDeltaSentAt = 0;
  const clientSignal = request.signal;
  const encoder = new TextEncoder();
  let closed = false;
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearTimeout(timeout);
    clientSignal?.removeEventListener("abort", onClientAbort);
  };
  function onClientAbort() {
    closed = true;
    runtime.abort();
  }
  if (clientSignal?.aborted) onClientAbort();
  else clientSignal?.addEventListener("abort", onClientAbort, { once: true });
  const stream = new ReadableStream({
    start(output) {
      let streamClosed = false;
      const send = (event, payload) => {
        if (closed || streamClosed) return;
        try {
          output.enqueue(encoder.encode(serverSentEvent(event, payload)));
        } catch {
          closed = true;
        }
      };
      const finish = () => {
        cleanup();
        if (streamClosed) return;
        streamClosed = true;
        try {
          output.close();
        } catch {
        }
      };
      const run = async () => {
        try {
          if (closed || runtime.signal.aborted) return;
          const { route, source: modelSourceUsed } = await resolveEffectiveModelRoute({ ctx, sessionId, modelSource: currentModelSource(config), signal: runtime.signal });
          if (route === void 0) throw publicError("NO_MODEL");
          const llm = ctx?.llm ?? ctx?.get?.("llm");
          const { group, systemPrompt, smartPrompt } = currentOptimizationProfile(config, body?.groupId);
          const historyConfig = parseHistoryConfig(readConfigValue(config?.historyConfigJson, ""));
          const conversationContext = await readConversationContext(ctx, sessionId, historyConfig);
          timeout = setTimeout(() => runtime.abort(), optimizationTimeoutMsFor(text));
          timeout.unref?.();
          const { optimizedText } = await runOptimization({
            llm,
            route,
            text,
            signal: runtime.signal,
            smartPrompt,
            systemPrompt,
            conversationContext,
            reasoningPreference: currentReasoningEffort(config),
            onDelta(raw) {
              if (closed || runtime.signal.aborted) return;
              const preview = compressBlankLines(String(raw ?? "").trim());
              if (preview === "") return;
              const now = Date.now();
              if (lastDeltaSentAt !== 0 && now - lastDeltaSentAt < DELTA_PREVIEW_THROTTLE_MS) return;
              lastDeltaSentAt = now;
              send("delta", { text: preview });
            }
          });
          if (closed || runtime.signal.aborted) return;
          writeOptimizationLog(ctx, {
            timestamp: new Date(startedAt).toISOString(),
            level: "info",
            mode,
            durationMs: Date.now() - startedAt,
            success: true,
            sessionId,
            groupId: group.id,
            modelSource: modelSourceUsed,
            model: `${route.provider}/${route.model}`,
            contextChars: Array.from(conversationContext).length,
            before: text,
            after: optimizedText
          });
          send("done", { ok: true, optimizedText, group: { id: group.id, label: group.label } });
        } catch (error) {
          const clientAborted = clientSignal?.aborted === true;
          const failure = error instanceof OptimizerError ? error : publicError(runtime.signal.aborted ? "TIMEOUT" : error?.code, error);
          writeOptimizationLog(ctx, {
            timestamp: new Date(startedAt).toISOString(),
            level: clientAborted ? "warn" : "error",
            mode,
            durationMs: Date.now() - startedAt,
            success: false,
            errorCode: clientAborted ? "CLIENT_ABORTED" : failure.code,
            sessionId,
            before: text,
            after: null
          });
          if (!clientAborted) {
            ctx?.logger?.warn?.(`${PLUGIN_ID}: optimization stream failed (${failure.code})`);
            send("error", { ok: false, error: { code: failure.code, message: failure.message } });
          }
        } finally {
          finish();
        }
      };
      void run();
    },
    cancel() {
      closed = true;
      runtime.abort();
      cleanup();
    }
  });
  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "connection": "keep-alive",
      "x-accel-buffering": "no"
    }
  });
}
function apply(ctx, config) {
  if (typeof ctx.provide === "function") {
    ctx.provide(EXPERT_PROMPT_SERVICE, {
      current: () => {
        try {
          return currentExpertPrompt(config);
        } catch (error) {
          ctx.logger?.warn?.(`${PLUGIN_ID}: expert prompt unavailable (${error?.code ?? "UNKNOWN"}), using the built-in default`);
          return DEFAULT_EXPERT_PROMPT;
        }
      }
    });
  }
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
      path: `${API_PREFIX}/optimize/stream`,
      methods: ["POST"],
      requestBody: "buffered",
      fetch: (request) => handleOptimizeStreamRequest(ctx, config, request)
    }));
    scoped.effect(() => scoped.connection.fetch.register({
      path: `${API_PREFIX}/reasoning-efforts`,
      methods: ["GET"],
      requestBody: "buffered",
      fetch: (request) => handleReasoningEffortsRequest(ctx, config, request)
    }));
  });
}
export {
  Config,
  apply,
  currentExpertPrompt,
  currentModelSource,
  currentOptimizationProfile,
  currentReasoningEffort,
  currentSystemPrompt,
  handleOptimizeRequest,
  handleOptimizeStreamRequest,
  handleReasoningEffortsRequest,
  inject,
  name
};
