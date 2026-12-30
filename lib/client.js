window.__ModuleLoader__.load({ id: "@daweifu/capability-menu", factory: (require) => {
var module = { exports: {} };
var exports = module.exports;

Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
//#region \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
		key = keys[i];
		if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
			get: ((k) => from[k]).bind(null, key),
			enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
		});
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
//#endregion
let react = require("react");
let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
_deepseek_ai_dsh_client_ui_primitives = __toESM(_deepseek_ai_dsh_client_ui_primitives, 1);
let react_jsx_runtime = require("react/jsx-runtime");
//#region src/client/remote-mount.ts
/** Own asynchronous mounting without extending the plugin activation promise. */
function createRemoteMount(mount, resolve) {
	let state = { status: "loading" };
	let disposed = false;
	let started = false;
	let cleanup;
	const listeners = /* @__PURE__ */ new Set();
	const release = async (dispose) => {
		try {
			await dispose();
		} catch (error) {
			console.error("[capability-menu] remote disposal failed:", error);
		}
	};
	const run = async () => {
		try {
			const dispose = await mount();
			if (disposed) {
				await release(dispose);
				return;
			}
			cleanup = dispose;
			const remote = resolve();
			if (remote === void 0) throw new Error("capabilityPolicy remote unavailable after mounting");
			state = {
				status: "ready",
				remote
			};
		} catch (error) {
			if (disposed) return;
			console.error("[capability-menu] $mount failed:", error);
			state = {
				status: "error",
				error: String(error)
			};
		}
		if (!disposed) for (const listener of listeners) try {
			listener();
		} catch (error) {
			console.error("[capability-menu] remote state listener failed:", error);
		}
	};
	return {
		start() {
			if (started || disposed) return;
			started = true;
			run();
		},
		dispose() {
			if (disposed) return;
			disposed = true;
			listeners.clear();
			if (cleanup) {
				const dispose = cleanup;
				cleanup = void 0;
				release(dispose);
			}
		},
		getSnapshot: () => state,
		subscribe(listener) {
			if (disposed) return () => {};
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
	};
}
//#endregion
//#region src/client/policy-save-queue.ts
/** Coalesce clicks, serialize writes, and retain failed changes for explicit retry. */
var PolicySaveQueue = class {
	save;
	changed;
	delay;
	pending = /* @__PURE__ */ new Map();
	timer;
	writing;
	inFlight = /* @__PURE__ */ new Map();
	revision = 0;
	error = null;
	constructor(save, changed, delay = 1500) {
		this.save = save;
		this.changed = changed;
		this.delay = delay;
	}
	get dirty() {
		return this.pending.size > 0 || this.writing !== void 0;
	}
	get choices() {
		return [...new Map([...this.inFlight, ...this.pending]).values()];
	}
	enqueue(changes) {
		for (const change of changes) this.pending.set(JSON.stringify([change.kind, change.id]), change);
		this.revision++;
		this.error = null;
		clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			this.timer = void 0;
			this.flush();
		}, this.delay);
		this.changed();
	}
	async flush() {
		clearTimeout(this.timer);
		this.timer = void 0;
		if (this.writing) {
			await this.writing;
			if (!this.error && this.timer === void 0) await this.flush();
			return;
		}
		if (!this.pending.size) return;
		const batch = this.pending;
		this.inFlight = batch;
		this.pending = /* @__PURE__ */ new Map();
		this.error = null;
		this.writing = Promise.resolve().then(() => this.save([...batch.values()])).catch((error) => {
			for (const [key, choice] of batch) if (!this.pending.has(key)) this.pending.set(key, choice);
			this.error = error;
		});
		this.changed();
		await this.writing;
		this.writing = void 0;
		this.inFlight = /* @__PURE__ */ new Map();
		this.changed();
	}
};
//#endregion
//#region src/client/catalog-client.ts
/** Unwrap a RemoteResult-like, throwing a readable error on failure. */
function unwrap(result, what) {
	if (!result.ok) throw new Error(`${what} failed: ${result.error.code}: ${result.error.message}`);
	return result.value;
}
/**
* Unwrap a RemoteResult-like for a user-facing mutation.
*
* The policy service's messages are already written for the person at the
* dialog (Chinese, naming the offending path), so the RPC name and error code
* that `unwrap` adds for diagnostics are dropped here: they would surface as
* `capabilityPolicy.addSkillLocation failed: <code>: 目录中没有 SKILL.md：…`
* in a dialog that is otherwise plain Chinese.
*/
function unwrapMessage$1(result) {
	if (!result.ok) throw new Error(result.error.message);
	return result.value;
}
const EMPTY_SNAPSHOT_RETRY_DELAYS = [
	250,
	500,
	1e3,
	1500
];
/**
* Grace period for reloads caused by editing the MCP patch.
*
* Editing the MCP patch makes dsh hot-reload this plugin, and for the few
* seconds that takes the whole `capabilityPolicy/*` surface answers
* `gateway/service-unavailable`. The sum (9.5s) is longer than an observed
* reload (~8s).
*/
const TRANSIENT_CALL_RETRY_DELAYS = [
	500,
	1e3,
	2e3,
	3e3,
	3e3
];
/** Host failures that can clear once the reload lands. A 404 is permanent. */
function isTransientHostFailure(error) {
	const text = error instanceof Error ? error.message : String(error);
	return /gateway\/(?:service-unavailable|context-(?:unavailable|failed))\b/.test(text) || /transport failure[^\n]*HTTP (?:502|503|504)\b/.test(text);
}
/**
* Run one host call, retrying failures that can clear after a plugin reload.
*
* Anything else — a rejected write, a malformed argument — surfaces on the first
* attempt: retrying those would only delay the error the operator needs to see.
*/
async function withTransientRetry(work, retryDelays = TRANSIENT_CALL_RETRY_DELAYS) {
	for (let attempt = 0;; attempt += 1) try {
		return await work();
	} catch (error) {
		const delayMs = retryDelays[attempt];
		if (delayMs === void 0 || !isTransientHostFailure(error)) throw error;
		await new Promise((resolve) => setTimeout(resolve, delayMs));
	}
}
/** Read one authoritative classification list for the caller’s mode. */
async function readSnapshot(remote) {
	return { rows: unwrap(await remote.classifyAll(), "capabilityPolicy.classifyAll") };
}
/**
* Load the classification list, retrying an empty result briefly because
* built-in tools can register just after the settings section mounts.
* Non-empty results remain authoritative and return immediately.
*/
async function loadSnapshot(remote, retryDelays = EMPTY_SNAPSHOT_RETRY_DELAYS) {
	let snapshot = await withTransientRetry(() => readSnapshot(remote));
	for (const delayMs of retryDelays) {
		if (snapshot.rows.length > 0) break;
		await new Promise((resolve) => setTimeout(resolve, delayMs));
		snapshot = await withTransientRetry(() => readSnapshot(remote));
	}
	return snapshot;
}
/** Wait briefly for an MCP's tools to enter the host catalog after registration. */
async function waitForMcpTools(remote, serverName, retryDelays) {
	const prefix = `mcp__${serverName}__`;
	const hasServerTools = (snapshot) => snapshot.rows.some((row) => row.kind === "tool" && row.id.startsWith(prefix));
	let snapshot = await withTransientRetry(() => readSnapshot(remote));
	if (hasServerTools(snapshot)) return snapshot;
	for (const delayMs of retryDelays) {
		await new Promise((resolve) => setTimeout(resolve, delayMs));
		snapshot = await withTransientRetry(() => readSnapshot(remote));
		if (hasServerTools(snapshot)) return snapshot;
	}
}
//#endregion
//#region src/client/preset-policy-saves.ts
/** Plugin-owned queues outlive panels and navigation. Every write captures its preset. */
var PresetPolicySaves = class {
	remote;
	queues = /* @__PURE__ */ new Map();
	listeners = /* @__PURE__ */ new Set();
	version = 0;
	constructor(remote) {
		this.remote = remote;
	}
	getSnapshot = () => this.version;
	subscribe = (listener) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};
	forPreset(preset) {
		if (!preset.trim()) throw new Error("A resolved session preset is required");
		let queue = this.queues.get(preset);
		if (!queue) {
			queue = new PolicySaveQueue(async (changes) => {
				unwrap(await this.remote().setPolicyChoices(preset, changes), "setPolicyChoices");
			}, () => {
				this.version++;
				for (const listener of this.listeners) listener();
			});
			this.queues.set(preset, queue);
		}
		return queue;
	}
	get failures() {
		return [...this.queues].filter(([, queue]) => queue.error != null);
	}
	get dirty() {
		return [...this.queues.values()].some((queue) => queue.dirty);
	}
	async flush() {
		await Promise.all([...this.queues.values()].map((queue) => queue.flush()));
	}
};
//#endregion
//#region node_modules/.pnpm/@deepseek-ai+dsh-agent-preset-registry@0.4.0-rc.2_56a0bbc4cf34180d749c31caf6138408/node_modules/@deepseek-ai/dsh-agent-preset-registry/lib/types/display.js
/**
* Display resolution for roster presets, shared by every surface that renders
* preset names: shipped presets resolve through locale dictionary keys, and
* user-authored metadata is never translated. A pure fold with no runtime imports, so
* browser bundles inline it and the Host uses the same single home for which
* shipped id carries which copy key.
* @module @deepseek-ai/dsh-agent-preset-registry/display
*/
const BUILT_IN_PRESET_KEYS = {
	standard: {
		name: "presetStandardName",
		description: "presetStandardDescription"
	},
	chat: {
		name: "presetChatName",
		description: "presetChatDescription"
	},
	ptc: {
		name: "presetPtcName",
		description: "presetPtcDescription"
	},
	minimal: {
		name: "presetMinimalName",
		description: "presetMinimalDescription"
	},
	cordis: {
		name: "presetCordisName",
		description: "presetCordisDescription"
	}
};
/**
* Whether a roster row is one of the shipped presets whose copy the dictionaries carry.
* A shipped preset publishes no `name`; a declaration that names itself owns its copy.
* @param preset - roster row.
* @returns true for a shipped preset id without a published name.
*/
function isBuiltInPreset(preset) {
	return preset.name === void 0 && BUILT_IN_PRESET_KEYS[preset.id] !== void 0;
}
/**
* Resolve preset display copy without making user-authored metadata translatable.
* @param preset - roster row whose copy is being rendered.
* @param t - active locale lookup covering {@link BuiltInPresetCopyKey}.
* @returns localized copy for a known shipped preset, otherwise declaration metadata.
*/
function presetDisplayText(preset, t) {
	const keys = isBuiltInPreset(preset) ? BUILT_IN_PRESET_KEYS[preset.id] : void 0;
	if (keys !== void 0) return {
		name: t(keys.name),
		description: t(keys.description)
	};
	return {
		name: preset.name ?? preset.id,
		...preset.description === void 0 ? {} : { description: preset.description }
	};
}
//#endregion
//#region src/client/mode-names.ts
/** Read-only host names. Policy identity always remains the original preset id. */
var ModeNames = class {
	read;
	t;
	rows = /* @__PURE__ */ new Map();
	listeners = /* @__PURE__ */ new Set();
	version = 0;
	loading;
	status = "idle";
	notify() {
		this.version++;
		for (const listener of this.listeners) listener();
	}
	constructor(read, t) {
		this.read = read;
		this.t = t;
	}
	getSnapshot = () => this.version;
	subscribe = (listener) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};
	get ids() {
		return [...this.rows.keys()];
	}
	name = (id) => {
		const row = this.rows.get(id);
		return row ? presetDisplayText(row, this.t).name || id : id;
	};
	load = () => {
		if (this.loading) return this.loading;
		this.status = "loading";
		this.notify();
		this.loading = this.read().then((rows) => {
			this.rows = new Map(rows.map((row) => [row.id, row]));
			this.status = "ready";
			this.notify();
		}).catch((error) => {
			this.status = "error";
			this.notify();
			console.warn("[capability-menu] mode names unavailable:", error);
		}).finally(() => {
			this.loading = void 0;
		});
		return this.loading;
	};
};
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
	const numericValues = Object.values(entries).filter((v) => typeof v === "number");
	return Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
}
function joinValues(array, separator = "|") {
	return array.map((val) => stringifyPrimitive(val)).join(separator);
}
function jsonStringifyReplacer(_, value) {
	if (typeof value === "bigint") return value.toString();
	return value;
}
function cached(getter) {
	return { get value() {
		{
			const value = getter();
			Object.defineProperty(this, "value", { value });
			return value;
		}
	} };
}
function nullish(input) {
	return input === null || input === void 0;
}
function cleanRegex(source) {
	const start = source.startsWith("^") ? 1 : 0;
	const end = source.endsWith("$") ? source.length - 1 : source.length;
	return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
	const ratio = val / step;
	const roundedRatio = Math.round(ratio);
	const tolerance = 4 * Number.EPSILON * Math.max(Math.abs(ratio), 1);
	if (Math.abs(ratio - roundedRatio) < tolerance) return 0;
	return ratio - roundedRatio;
}
function assignProp(target, prop, value) {
	Object.defineProperty(target, prop, {
		value,
		writable: true,
		enumerable: true,
		configurable: true
	});
}
function mergeDefs(...defs) {
	const mergedDescriptors = {};
	for (const def of defs) {
		const descriptors = Object.getOwnPropertyDescriptors(def);
		Object.assign(mergedDescriptors, descriptors);
	}
	return Object.defineProperties({}, mergedDescriptors);
}
function esc(str) {
	return JSON.stringify(str);
}
function slugify(input) {
	return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
const captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
function isObject(data) {
	return typeof data === "object" && data !== null && !Array.isArray(data);
}
const allowsEval = /* @__PURE__*/ cached(() => {
	if (globalConfig.jitless) return false;
	if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) return false;
	try {
		new Function("");
		return true;
	} catch (_) {
		return false;
	}
});
function isPlainObject$1(o) {
	if (isObject(o) === false) return false;
	const ctor = o.constructor;
	if (ctor === void 0) return true;
	if (typeof ctor !== "function") return true;
	const prot = ctor.prototype;
	if (isObject(prot) === false) return false;
	if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) return false;
	return true;
}
function shallowClone(o) {
	if (isPlainObject$1(o)) return { ...o };
	if (Array.isArray(o)) return [...o];
	if (o instanceof Map) return new Map(o);
	if (o instanceof Set) return new Set(o);
	return o;
}
const propertyKeyTypes = /* @__PURE__*/ new Set([
	"string",
	"number",
	"symbol"
]);
function escapeRegex(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
	const cl = new inst._zod.constr(def ?? inst._zod.def);
	if (!def || params?.parent) cl._zod.parent = inst;
	return cl;
}
function normalizeParams(_params) {
	const params = _params;
	if (!params) return {};
	if (typeof params === "string") return { error: () => params };
	if (params?.message !== void 0) {
		if (params?.error !== void 0) throw new Error("Cannot specify both `message` and `error` params");
		params.error = params.message;
	}
	delete params.message;
	if (typeof params.error === "string") return {
		...params,
		error: () => params.error
	};
	return params;
}
function stringifyPrimitive(value) {
	if (typeof value === "bigint") return value.toString() + "n";
	if (typeof value === "string") return `"${value}"`;
	return `${value}`;
}
function optionalKeys(shape) {
	return Object.keys(shape).filter((k) => {
		return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
	});
}
const NUMBER_FORMAT_RANGES = /*@__PURE__*/ (() => ({
	safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
	int32: [-2147483648, 2147483647],
	uint32: [0, 4294967295],
	float32: [-34028234663852886e22, 34028234663852886e22],
	float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
}))();
function pick(schema, mask) {
	const currDef = schema._zod.def;
	const checks = currDef.checks;
	if (checks && checks.length > 0) throw new Error(".pick() cannot be used on object schemas containing refinements");
	return clone(schema, mergeDefs(schema._zod.def, {
		get shape() {
			const newShape = {};
			for (const key of Reflect.ownKeys(mask)) {
				if (!Object.prototype.hasOwnProperty.call(currDef.shape, key)) throw new Error(`Unrecognized key: "${String(key)}"`);
				if (!mask[key]) continue;
				assignProp(newShape, key, currDef.shape[key]);
			}
			assignProp(this, "shape", newShape);
			return newShape;
		},
		checks: []
	}));
}
function omit(schema, mask) {
	const currDef = schema._zod.def;
	const checks = currDef.checks;
	if (checks && checks.length > 0) throw new Error(".omit() cannot be used on object schemas containing refinements");
	return clone(schema, mergeDefs(schema._zod.def, {
		get shape() {
			const newShape = { ...schema._zod.def.shape };
			for (const key of Reflect.ownKeys(mask)) {
				if (!Object.prototype.hasOwnProperty.call(currDef.shape, key)) throw new Error(`Unrecognized key: "${String(key)}"`);
				if (!mask[key]) continue;
				delete newShape[key];
			}
			assignProp(this, "shape", newShape);
			return newShape;
		},
		checks: []
	}));
}
function extend(schema, shape) {
	if (!isPlainObject$1(shape)) throw new Error("Invalid input to extend: expected a plain object");
	const checks = schema._zod.def.checks;
	if (checks && checks.length > 0) {
		const existingShape = schema._zod.def.shape;
		for (const key of Reflect.ownKeys(shape)) if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
	}
	return clone(schema, mergeDefs(schema._zod.def, { get shape() {
		const _shape = {
			...schema._zod.def.shape,
			...shape
		};
		assignProp(this, "shape", _shape);
		return _shape;
	} }));
}
function safeExtend(schema, shape) {
	if (!isPlainObject$1(shape)) throw new Error("Invalid input to safeExtend: expected a plain object");
	return clone(schema, mergeDefs(schema._zod.def, { get shape() {
		const _shape = {
			...schema._zod.def.shape,
			...shape
		};
		assignProp(this, "shape", _shape);
		return _shape;
	} }));
}
function merge(a, b) {
	if (!b?._zod?.def) throw new Error("Invalid input to merge: expected an object schema. To merge a plain shape, use `.extend()`.");
	if (a._zod.def.checks?.length) throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
	return clone(a, mergeDefs(a._zod.def, {
		get shape() {
			const _shape = {
				...a._zod.def.shape,
				...b._zod.def.shape
			};
			assignProp(this, "shape", _shape);
			return _shape;
		},
		get catchall() {
			return b._zod.def.catchall;
		},
		checks: b._zod.def.checks ?? []
	}));
}
function partial(Class, schema, mask, name = "partial") {
	const checks = schema._zod.def.checks;
	if (checks && checks.length > 0) throw new Error(`.${name}() cannot be used on object schemas containing refinements`);
	return clone(schema, mergeDefs(schema._zod.def, {
		get shape() {
			const oldShape = schema._zod.def.shape;
			const shape = { ...oldShape };
			if (mask) for (const key of Reflect.ownKeys(mask)) {
				if (!Object.prototype.hasOwnProperty.call(oldShape, key)) throw new Error(`Unrecognized key: "${String(key)}"`);
				if (!mask[key]) continue;
				shape[key] = Class ? new Class({
					type: "optional",
					innerType: oldShape[key]
				}) : oldShape[key];
			}
			else for (const key of Reflect.ownKeys(oldShape)) shape[key] = Class ? new Class({
				type: "optional",
				innerType: oldShape[key]
			}) : oldShape[key];
			assignProp(this, "shape", shape);
			return shape;
		},
		checks: []
	}));
}
function required(Class, schema, mask) {
	return clone(schema, mergeDefs(schema._zod.def, { get shape() {
		const oldShape = schema._zod.def.shape;
		const shape = { ...oldShape };
		if (mask) for (const key of Reflect.ownKeys(mask)) {
			if (!Object.prototype.hasOwnProperty.call(shape, key)) throw new Error(`Unrecognized key: "${String(key)}"`);
			if (!mask[key]) continue;
			shape[key] = new Class({
				type: "nonoptional",
				innerType: oldShape[key]
			});
		}
		else for (const key of Reflect.ownKeys(oldShape)) shape[key] = new Class({
			type: "nonoptional",
			innerType: oldShape[key]
		});
		assignProp(this, "shape", shape);
		return shape;
	} }));
}
function aborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue !== true) return true;
	return false;
}
function explicitlyAborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue === false) return true;
	return false;
}
function prefixIssues(path, issues) {
	return issues.map((iss) => {
		var _a;
		(_a = iss).path ?? (_a.path = []);
		iss.path.unshift(path);
		return iss;
	});
}
function unwrapMessage(message) {
	return typeof message === "string" ? message : message?.message;
}
function attachSchema(issues, start, inst) {
	var _a;
	for (let i = start; i < issues.length; i++) (_a = issues[i]).schema ?? (_a.schema = inst);
}
function finalizeIssue(iss, ctx, config) {
	var _a;
	const traits = iss.inst?._zod?.traits;
	if (traits?.has("$ZodType")) {
		if (traits.has("$ZodCheck")) (_a = iss).schema ?? (_a.schema = iss.inst);
		else iss.schema = iss.inst;
	}
	const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
	const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
	const { inst: _inst, schema: _schema, continue: _continue, input: _input, ...rest } = iss;
	rest.path ?? (rest.path = []);
	rest.message = message;
	if (ctx?.reportInput) rest.input = _input;
	return rest;
}
const highSurrogate = /[\uD800-\uDBFF]/;
function codePointLength(str) {
	const units = str.length;
	if (!highSurrogate.test(str)) return units;
	let count = units;
	for (let i = 0; i < units - 1; i++) if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320) {
		count--;
		i++;
	}
	return count;
}
function getLengthableOrigin(input) {
	if (Array.isArray(input)) return "array";
	if (typeof input === "string") return "string";
	return "unknown";
}
function parsedType(data) {
	const t = typeof data;
	switch (t) {
		case "number": return Number.isNaN(data) ? "nan" : "number";
		case "object": {
			if (data === null) return "null";
			if (Array.isArray(data)) return "array";
			const obj = data;
			if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor) return obj.constructor.name;
		}
	}
	return t;
}
function issue(...args) {
	const [iss, input, inst] = args;
	if (typeof iss === "string") return {
		message: iss,
		code: "custom",
		input,
		inst
	};
	return { ...iss };
}
/**
* Installs a trait's members on its prototype. Each value builds that member for the instance on first read; the built value shadows the accessor as an own property, so a detached `const { parse } = schema` keeps working.
*
* Call this from a `proto` initializer, which runs once per prototype — never per instance.
*/
function members(proto, table) {
	for (const key in table) {
		const desc = Object.getOwnPropertyDescriptor(table, key);
		if (desc.get) Object.defineProperty(proto, key, {
			...desc,
			enumerable: false
		});
		else defineBound(proto, key, desc.value);
	}
}
/** Shadows a prototype member with an own value, so a getter that builds from the instance runs once. */
function own(inst, key, value, enumerable = true) {
	Object.defineProperty(inst, key, {
		configurable: true,
		writable: true,
		enumerable,
		value
	});
	return value;
}
/** Like {@link own}, for a member that was never an own data property and has to stay out of `Object.keys`. */
function hide(inst, key, value) {
	return own(inst, key, value, false);
}
function defineBound(proto, key, fn) {
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			return this == null ? fn : own(this, key, fn.bind(this));
		},
		set(value) {
			own(this, key, value);
		}
	});
}
/** Returns the prototype to install on, or `undefined` if this group is already installed on it. */
function claim(inst, sentinel) {
	const proto = Object.getPrototypeOf(inst);
	return sentinel in proto ? void 0 : proto;
}
let installing;
let broke = false;
const breaker = {
	configurable: true,
	get() {
		broke = true;
	}
};
/**
* Installs a lazily-derived internal on the `_zod` prototype of `inst`'s
* constructor, computed from the internals object itself and cached there on
* first read. One accessor per constructor rather than one per instance.
*/
function defineLazyInternal(inst, key, compute) {
	const proto = Object.getPrototypeOf(inst._zod);
	if (key in proto && installing !== inst._zod) {
		installing = void 0;
		return;
	}
	installing = inst._zod;
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			Object.defineProperty(this, key, breaker);
			const outer = broke;
			broke = false;
			try {
				const value = compute(this);
				if (broke) delete this[key];
				else Object.defineProperty(this, key, {
					configurable: true,
					writable: true,
					value
				});
				broke = broke || outer;
				return value;
			} catch (err) {
				delete this[key];
				broke = broke || outer;
				throw err;
			}
		},
		set(value) {
			Object.defineProperty(this, key, {
				configurable: true,
				writable: true,
				value
			});
		}
	});
}
/**
* Installs `key` on `inst`'s prototype, computed by `make` on first read and cached there as an own
* data property. One accessor per constructor rather than one per instance, because an own accessor
* puts every instance after the first into v8 dictionary mode. The key doubles as the sentinel.
*/
function installLazyProp(inst, key, make, enumerable) {
	const proto = claim(inst, key);
	if (!proto) return;
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			const desc = {
				configurable: true,
				writable: true,
				enumerable,
				value: void 0
			};
			Object.defineProperty(this, key, desc);
			desc.value = make(this);
			Object.defineProperty(this, key, desc);
			return desc.value;
		},
		set(value) {
			Object.defineProperty(this, key, {
				configurable: true,
				writable: true,
				enumerable,
				value
			});
		}
	});
}
/** Marks the thunk `_catch` synthesises for a constant catch value. `Function.length` cannot tell that thunk from a user callback — rest and defaulted parameters both report arity 0 — and a user callback reads `ctx.error`, whose issues only finalize correctly against the caller's per-parse error map. Provenance can say what arity cannot. A plain string key rather than `Symbol.for`, whose call at module scope no bundler can prove pure — the same shape that anchored `urlCanParse` into every build. */
const CONSTANT_CATCH = "~constantCatch";
/** Wraps a constant catch value in a thunk tagged with {@link CONSTANT_CATCH}. */
function constantCatch(value) {
	const fn = () => value;
	fn[CONSTANT_CATCH] = true;
	return fn;
}
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/core.js
var _a$1;
const _zodDesc$1 = {
	value: void 0,
	enumerable: false
};
let _E = "captureStackTrace" in Error ? Error : null;
function newError(Definition) {
	const E = _E;
	if (E) {
		const saved = E.stackTraceLimit;
		if (typeof saved === "number") {
			try {
				E.stackTraceLimit = 0;
			} catch {
				_E = null;
				return new Definition();
			}
			try {
				return new Definition();
			} finally {
				E.stackTraceLimit = saved;
			}
		}
	}
	return new Definition();
}
function $constructor(name, initializer, proto, params) {
	const zodProto = {};
	function Internals(def) {
		this.def = def;
		this.constr = _;
		this.traits = /* @__PURE__ */ new Set();
	}
	Internals.prototype = zodProto;
	const protoMembers = proto;
	const initialized = protoMembers && /* @__PURE__ */ new WeakSet();
	function init(inst, def) {
		if (!inst._zod) {
			_zodDesc$1.value = new Internals(def);
			try {
				Object.defineProperty(inst, "_zod", _zodDesc$1);
			} finally {
				_zodDesc$1.value = void 0;
			}
		}
		if (inst._zod.traits.has(name)) return;
		inst._zod.traits.add(name);
		initializer(inst, def);
		if (initialized) {
			const own = Object.getPrototypeOf(inst);
			const ctorProto = inst._zod.constr.prototype;
			let up = own;
			while (up && up !== ctorProto) up = Object.getPrototypeOf(up);
			const target = up ?? own;
			if (!initialized.has(target)) {
				initialized.add(target);
				members(target, protoMembers);
			}
		}
		const proto = _.prototype;
		for (const k in proto) {
			if (!Object.prototype.hasOwnProperty.call(proto, k)) continue;
			if (!(k in inst)) inst[k] = proto[k].bind(inst);
		}
	}
	const Parent = params?.Parent ?? Object;
	class Definition extends Parent {}
	Object.defineProperty(Definition, "name", { value: name });
	function _(def) {
		const inst = params?.Parent ? newError(Definition) : this;
		init(inst, def);
		const deferred = inst._zod.deferred;
		if (deferred) {
			for (const fn of deferred) fn();
			inst._zod.deferred = void 0;
		}
		const pp = globalThis.__zod_globalConfig?.postProcessor;
		if (pp) pp(inst);
		return inst;
	}
	Object.defineProperty(_, "init", { value: init });
	Object.defineProperty(_, Symbol.hasInstance, { value: (inst) => {
		if (params?.Parent && inst instanceof params.Parent) return true;
		return inst?._zod?.traits?.has(name);
	} });
	Object.defineProperty(_, "name", { value: name });
	return _;
}
var $ZodAsyncError = class extends Error {
	constructor() {
		super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
	}
};
var $ZodEncodeError = class extends Error {
	constructor(name) {
		super(`Encountered unidirectional transform during encode: ${name}`);
		this.name = "ZodEncodeError";
	}
};
(_a$1 = globalThis).__zod_globalConfig ?? (_a$1.__zod_globalConfig = {});
const globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
	if (newConfig) Object.assign(globalConfig, newConfig);
	return globalConfig;
}
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/errors.js
function _getMessage() {
	const internals = this._zod;
	internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
	return internals.message;
}
function _setMessage(value) {
	this._zod.message = value;
}
const _messageDesc = {
	get: _getMessage,
	set: _setMessage,
	enumerable: true,
	configurable: true
};
const _zodDesc = {
	value: void 0,
	enumerable: false
};
const _issuesDesc = {
	value: void 0,
	enumerable: false
};
const _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
const initializer$1 = (inst, def) => {
	inst.name = "$ZodError";
	_zodDesc.value = inst._zod;
	Object.defineProperty(inst, "_zod", _zodDesc);
	_issuesDesc.value = def;
	Object.defineProperty(inst, "issues", _issuesDesc);
	_zodDesc.value = void 0;
	_issuesDesc.value = void 0;
	Object.defineProperty(inst, "message", _messageDesc);
	const proto = Object.getPrototypeOf(inst);
	if (!_installedToString.has(proto)) {
		_installedToString.add(proto);
		Object.defineProperty(proto, "toString", {
			configurable: true,
			enumerable: false,
			get() {
				const value = () => this.message;
				Object.defineProperty(this, "toString", {
					value,
					configurable: true,
					writable: true
				});
				return value;
			},
			set(value) {
				Object.defineProperty(this, "toString", {
					value,
					configurable: true,
					writable: true
				});
			}
		});
	}
};
const $ZodError = $constructor("$ZodError", initializer$1);
const $ZodRealError = $constructor("$ZodError", initializer$1, void 0, { Parent: Error });
/** Get-or-create `obj[key]` as an own data property. A path segment naming an inherited member
* ("toString", "constructor") would otherwise read through to the prototype, and assigning
* "__proto__" would hit the setter instead of creating a key. */
function node(obj, key, make) {
	if (!Object.prototype.hasOwnProperty.call(obj, key)) {
		if (key === "__proto__") Object.defineProperty(obj, key, {
			value: make(),
			writable: true,
			enumerable: true,
			configurable: true
		});
		else obj[key] = make();
	}
	return obj[key];
}
function flattenError(error, mapper = (issue) => issue.message) {
	const fieldErrors = {};
	const formErrors = [];
	for (const sub of error.issues) if (sub.path.length > 0) node(fieldErrors, sub.path[0], () => []).push(mapper(sub));
	else formErrors.push(mapper(sub));
	return {
		formErrors,
		fieldErrors
	};
}
function formatError(error, mapper = (issue) => issue.message) {
	const fieldErrors = { _errors: [] };
	const processError = (error, path = []) => {
		for (const issue of error.issues) if (issue.code === "invalid_union" && issue.errors.length) issue.errors.map((issues) => processError({ issues }, [...path, ...issue.path]));
		else if (issue.code === "invalid_key") processError({ issues: issue.issues }, [...path, ...issue.path]);
		else if (issue.code === "invalid_element") processError({ issues: issue.issues }, [...path, ...issue.path]);
		else {
			const fullpath = [...path, ...issue.path];
			if (fullpath.length === 0) fieldErrors._errors.push(mapper(issue));
			else {
				let curr = fieldErrors;
				let i = 0;
				while (i < fullpath.length) {
					const el = fullpath[i];
					const terminal = i === fullpath.length - 1;
					if (el === "_errors") {
						if (terminal) curr._errors.push(mapper(issue));
						i++;
						continue;
					}
					if (!Object.prototype.hasOwnProperty.call(curr, el)) Object.defineProperty(curr, el, {
						value: { _errors: [] },
						enumerable: true,
						writable: true,
						configurable: true
					});
					const node = curr[el];
					if (terminal) node._errors.push(mapper(issue));
					curr = node;
					i++;
				}
			}
		}
	};
	processError(error);
	return fieldErrors;
}
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/parse.js
function finalizeParams(callee, params) {
	return {
		callee: params?.callee ?? callee,
		Err: params?.Err
	};
}
const _parse = (_Err) => {
	const fn = (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			async: false
		} : { async: false };
		const result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) throw new $ZodAsyncError();
		if (result.issues.length) {
			const e = new ((_params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
			captureStackTrace(e, _params?.callee ?? fn);
			throw e;
		}
		return result.value;
	};
	return fn;
};
const _parseAsync = (_Err) => {
	const fn = async (schema, value, _ctx, params) => {
		const ctx = _ctx ? {
			..._ctx,
			async: true
		} : { async: true };
		let result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) result = await result;
		if (result.issues.length) {
			const e = new ((params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
			captureStackTrace(e, params?.callee ?? fn);
			throw e;
		}
		return result.value;
	};
	return fn;
};
const _safeParse = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: false
	} : { async: false };
	const result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) throw new $ZodAsyncError();
	return result.issues.length ? {
		success: false,
		error: new (_Err ?? $ZodError)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	} : {
		success: true,
		data: result.value
	};
};
const safeParse$1 = /* @__PURE__*/ _safeParse($ZodRealError);
const _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: true
	} : { async: true };
	let result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) result = await result;
	return result.issues.length ? {
		success: false,
		error: new _Err(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	} : {
		success: true,
		data: result.value
	};
};
const safeParseAsync$1 = /* @__PURE__*/ _safeParseAsync($ZodRealError);
const _encode = (_Err) => {
	const parse = _parse(_Err);
	const fn = (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			direction: "backward"
		} : { direction: "backward" };
		return parse(schema, value, ctx, finalizeParams(fn, _params));
	};
	return fn;
};
const _decode = (_Err) => {
	const parse = _parse(_Err);
	const fn = (schema, value, _ctx, _params) => {
		return parse(schema, value, _ctx, finalizeParams(fn, _params));
	};
	return fn;
};
const _encodeAsync = (_Err) => {
	const parseAsync = _parseAsync(_Err);
	const fn = async (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			direction: "backward"
		} : { direction: "backward" };
		return await parseAsync(schema, value, ctx, finalizeParams(fn, _params));
	};
	return fn;
};
const _decodeAsync = (_Err) => {
	const parseAsync = _parseAsync(_Err);
	const fn = async (schema, value, _ctx, _params) => {
		return await parseAsync(schema, value, _ctx, finalizeParams(fn, _params));
	};
	return fn;
};
const _safeEncode = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _safeParse(_Err)(schema, value, ctx);
};
const _safeDecode = (_Err) => (schema, value, _ctx) => {
	return _safeParse(_Err)(schema, value, _ctx);
};
const _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _safeParseAsync(_Err)(schema, value, ctx);
};
const _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
	return _safeParseAsync(_Err)(schema, value, _ctx);
};
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/regexes.js
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link cuid2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const cuid = /^[cC][0-9a-z]{6,}$/;
const cuid2 = /^[0-9a-z]+$/;
const ulid = /^[0-7][0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{25}$/;
const xid = /^[0-9a-vA-V]{20}$/;
const ksuid = /^[A-Za-z0-9]{27}$/;
const nanoid = /^[a-zA-Z0-9_-]{21}$/;
function nanoidOfLength(length) {
	return new RegExp(`^[a-zA-Z0-9_-]{${length}}$`);
}
/** ISO 8601-1 duration regex. Does not support the 8601-2 extensions like negative durations or fractional/negative components. */
const duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
/** A regex for any UUID-like identifier: 8-4-4-4-12 hex pattern */
const guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
/** Returns a regex for validating an RFC 9562/4122 UUID.
*
* @param version Optionally specify a version 1-8. If no version is specified, all versions are supported. */
const uuid = (version) => {
	if (!version) return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
	return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
/** Practical email validation */
const email = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
const _emoji$1 = `^[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$`;
function emoji() {
	return new RegExp(_emoji$1, "u");
}
const ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
const ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
const cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
const cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
const base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
const base64url = /^[A-Za-z0-9_-]*$/;
const httpProtocol = /^https?$/;
const e164 = /^\+[1-9]\d{6,14}$/;
const dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
/** Anchors a pattern source. The interpolation lives here rather than at the call site because
* esbuild will not drop a `@__PURE__` call whose own argument interpolates a variable, but it
* will drop `anchor(dateSource)`. Keeping it inline pinned `date` into every bundle. */
function anchor(source) {
	return new RegExp(`^${source}$`);
}
const date = /*@__PURE__*/ anchor(dateSource);
function timeSource(args) {
	const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
	return typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : args.seconds ? `${hhmm}:[0-5]\\d(?:\\.\\d+)?` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
}
function time(args) {
	return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
	const opts = ["Z"];
	if (args.offset) opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
	const qualified = `${timeSource({
		precision: args.precision,
		seconds: true
	})}(?:${opts.join("|")})`;
	const timeRegex = args.local ? `${qualified}|${timeSource({ precision: args.precision })}` : qualified;
	return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
const string$1 = (params) => {
	const regex = params ? `[\\s\\S]{${params?.minimum ?? 0},${params?.maximum ?? ""}}` : `[\\s\\S]*`;
	return new RegExp(`^${regex}$`);
};
const integer = /^-?\d+$/;
const number$1 = /^-?\d+(?:\.\d+)?$/;
const boolean$1 = /^(?:true|false)$/i;
const _undefined$2 = /^undefined$/i;
const lowercase = /^[^A-Z]*$/;
const uppercase = /^[^a-z]*$/;
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/checks.js
const $ZodCheck = /*@__PURE__*/ $constructor("$ZodCheck", (inst, def) => {
	var _a;
	inst._zod ?? (inst._zod = {});
	inst._zod.def = def;
	(_a = inst._zod).onattach ?? (_a.onattach = []);
});
/** Default `when` for length-based checks: run only on non-nullish values with a `length`. */
const _whenHasLength = (payload) => {
	const val = payload.value;
	return !nullish(val) && val.length !== void 0;
};
const numericOriginMap = {
	number: "number",
	bigint: "bigint",
	object: "date"
};
const $ZodCheckLessThan = /*@__PURE__*/ $constructor("$ZodCheckLessThan", (inst, def) => {
	$ZodCheck.init(inst, def);
	const origin = numericOriginMap[typeof def.value];
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		const curr = (def.inclusive ? bag.maximum : bag.exclusiveMaximum) ?? Number.POSITIVE_INFINITY;
		if (def.value < curr) {
			if (def.inclusive) bag.maximum = def.value;
			else bag.exclusiveMaximum = def.value;
		}
	});
	inst._zod.check = (payload) => {
		if (def.inclusive ? payload.value <= def.value : payload.value < def.value) return;
		payload.issues.push({
			origin: numericOriginMap[typeof payload.value] ?? origin,
			code: "too_big",
			maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
			input: payload.value,
			inclusive: def.inclusive,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckGreaterThan = /*@__PURE__*/ $constructor("$ZodCheckGreaterThan", (inst, def) => {
	$ZodCheck.init(inst, def);
	const origin = numericOriginMap[typeof def.value];
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		const curr = (def.inclusive ? bag.minimum : bag.exclusiveMinimum) ?? Number.NEGATIVE_INFINITY;
		if (def.value > curr) {
			if (def.inclusive) bag.minimum = def.value;
			else bag.exclusiveMinimum = def.value;
		}
	});
	inst._zod.check = (payload) => {
		if (def.inclusive ? payload.value >= def.value : payload.value > def.value) return;
		payload.issues.push({
			origin: numericOriginMap[typeof payload.value] ?? origin,
			code: "too_small",
			minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
			input: payload.value,
			inclusive: def.inclusive,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMultipleOf = /*@__PURE__*/ $constructor("$ZodCheckMultipleOf", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.onattach.push((inst) => {
		var _a;
		(_a = inst._zod.bag).multipleOf ?? (_a.multipleOf = def.value);
	});
	inst._zod.check = (payload) => {
		if (typeof payload.value !== typeof def.value) throw new Error("Cannot mix number and bigint in multiple_of check.");
		if (typeof payload.value === "bigint" ? def.value !== BigInt(0) && payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0) return;
		payload.issues.push({
			origin: typeof payload.value,
			code: "not_multiple_of",
			divisor: def.value,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckNumberFormat = /*@__PURE__*/ $constructor("$ZodCheckNumberFormat", (inst, def) => {
	$ZodCheck.init(inst, def);
	def.format = def.format || "float64";
	const isInt = def.format?.includes("int");
	const origin = isInt ? "int" : "number";
	const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.format = def.format;
		bag.minimum = minimum;
		bag.maximum = maximum;
		if (isInt) bag.pattern = integer;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (isInt) {
			if (!Number.isInteger(input)) {
				payload.issues.push({
					expected: origin,
					format: def.format,
					code: "invalid_type",
					continue: false,
					input,
					inst
				});
				return;
			}
			if (!Number.isSafeInteger(input)) {
				if (input > 0) payload.issues.push({
					input,
					code: "too_big",
					maximum: Number.MAX_SAFE_INTEGER,
					note: "Integers must be within the safe integer range.",
					inst,
					origin,
					inclusive: true,
					continue: !def.abort
				});
				else payload.issues.push({
					input,
					code: "too_small",
					minimum: Number.MIN_SAFE_INTEGER,
					note: "Integers must be within the safe integer range.",
					inst,
					origin,
					inclusive: true,
					continue: !def.abort
				});
				return;
			}
		}
		if (input < minimum) payload.issues.push({
			origin: "number",
			input,
			code: "too_small",
			minimum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
		if (input > maximum) payload.issues.push({
			origin: "number",
			input,
			code: "too_big",
			maximum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMaxLength = /*@__PURE__*/ $constructor("$ZodCheckMaxLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.onattach.push((inst) => {
		const curr = inst._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
		if (def.maximum < curr) inst._zod.bag.maximum = def.maximum;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		if ((typeof input === "string" && units > def.maximum ? codePointLength(input) : units) <= def.maximum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_big",
			maximum: def.maximum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMinLength = /*@__PURE__*/ $constructor("$ZodCheckMinLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.onattach.push((inst) => {
		const curr = inst._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
		if (def.minimum > curr) inst._zod.bag.minimum = def.minimum;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		if ((typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units) >= def.minimum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_small",
			minimum: def.minimum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckLengthEquals = /*@__PURE__*/ $constructor("$ZodCheckLengthEquals", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.minimum = def.length;
		bag.maximum = def.length;
		bag.length = def.length;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		const length = typeof input === "string" && units >= def.length && units <= def.length * 2 ? codePointLength(input) : units;
		if (length === def.length) return;
		const origin = getLengthableOrigin(input);
		const tooBig = length > def.length;
		payload.issues.push({
			origin,
			...tooBig ? {
				code: "too_big",
				maximum: def.length
			} : {
				code: "too_small",
				minimum: def.length
			},
			inclusive: true,
			exact: true,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckStringFormat = /*@__PURE__*/ $constructor("$ZodCheckStringFormat", (inst, def) => {
	var _a, _b;
	$ZodCheck.init(inst, def);
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.format = def.format;
		if (def.pattern) {
			bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
			bag.patterns.add(def.pattern);
		}
	});
	if (def.pattern) (_a = inst._zod).check ?? (_a.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: def.format,
			input: payload.value,
			...def.pattern ? { pattern: def.pattern.toString() } : {},
			inst,
			continue: !def.abort
		});
	});
	else (_b = inst._zod).check ?? (_b.check = () => {});
});
const $ZodCheckRegex = /*@__PURE__*/ $constructor("$ZodCheckRegex", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "regex",
			input: payload.value,
			pattern: def.pattern.toString(),
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckLowerCase = /*@__PURE__*/ $constructor("$ZodCheckLowerCase", (inst, def) => {
	def.pattern ?? (def.pattern = lowercase);
	$ZodCheckStringFormat.init(inst, def);
});
const $ZodCheckUpperCase = /*@__PURE__*/ $constructor("$ZodCheckUpperCase", (inst, def) => {
	def.pattern ?? (def.pattern = uppercase);
	$ZodCheckStringFormat.init(inst, def);
});
const $ZodCheckIncludes = /*@__PURE__*/ $constructor("$ZodCheckIncludes", (inst, def) => {
	$ZodCheck.init(inst, def);
	const escapedRegex = escapeRegex(def.includes);
	const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position},}${escapedRegex}` : escapedRegex);
	def.pattern = pattern;
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
		bag.patterns.add(pattern);
	});
	inst._zod.check = (payload) => {
		if (payload.value.includes(def.includes, def.position)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "includes",
			includes: def.includes,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckStartsWith = /*@__PURE__*/ $constructor("$ZodCheckStartsWith", (inst, def) => {
	$ZodCheck.init(inst, def);
	const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
	def.pattern ?? (def.pattern = pattern);
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
		bag.patterns.add(pattern);
	});
	inst._zod.check = (payload) => {
		if (payload.value.startsWith(def.prefix)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "starts_with",
			prefix: def.prefix,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckEndsWith = /*@__PURE__*/ $constructor("$ZodCheckEndsWith", (inst, def) => {
	$ZodCheck.init(inst, def);
	const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
	def.pattern ?? (def.pattern = pattern);
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
		bag.patterns.add(pattern);
	});
	inst._zod.check = (payload) => {
		if (payload.value.endsWith(def.suffix)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "ends_with",
			suffix: def.suffix,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckOverwrite = /*@__PURE__*/ $constructor("$ZodCheckOverwrite", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.check = (payload) => {
		payload.value = def.tx(payload.value);
	};
});
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/doc.js
var Doc = class {
	constructor(args = [], closed = {}) {
		this.content = [];
		this.indent = 0;
		this.args = args;
		this.closed = closed;
	}
	indented(fn) {
		this.indent += 1;
		fn(this);
		this.indent -= 1;
	}
	write(arg) {
		if (typeof arg === "function") {
			arg(this, { execution: "sync" });
			arg(this, { execution: "async" });
			return;
		}
		const lines = arg.split("\n").filter((x) => x);
		const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
		const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
		for (const line of dedented) this.content.push(line);
	}
	compile() {
		const F = Function;
		const content = this?.content ?? [``];
		return new F(...Object.keys(this.closed), `return function (${this.args.join(", ")}) {\n${content.join("\n")}\n};`)(...Object.values(this.closed));
	}
};
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/versions.js
const version = {
	major: 4,
	minor: 5,
	patch: 2
};
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/schemas.js
const $ZodType = /*@__PURE__*/ $constructor("$ZodType", (inst, def) => {
	var _a;
	inst ?? (inst = {});
	inst._zod.def = def;
	inst._zod.bag = inst._zod.bag || {};
	inst._zod.version = version;
	const defChecks = inst._zod.def.checks;
	const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
	for (const ch of checks) for (const fn of ch._zod.onattach) fn(inst);
	if (checks.length === 0) {
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred?.push(() => {
			inst._zod.run = inst._zod.parse;
		});
	} else {
		const runChecks = (payload, checks, ctx) => {
			if (payload.memo) return payload;
			let isAborted = aborted(payload);
			let asyncResult;
			for (const ch of checks) {
				if (ch._zod.def.when) {
					if (explicitlyAborted(payload)) continue;
					if (!ch._zod.def.when(payload)) continue;
				} else if (isAborted) continue;
				const currLen = payload.issues.length;
				const _ = ch._zod.check(payload);
				if (_ instanceof Promise && ctx?.async === false) throw new $ZodAsyncError();
				if (asyncResult || _ instanceof Promise) asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
					await _;
					if (payload.issues.length === currLen) return;
					attachSchema(payload.issues, currLen, inst);
					if (!isAborted) isAborted = aborted(payload, currLen);
				});
				else {
					if (payload.issues.length === currLen) continue;
					attachSchema(payload.issues, currLen, inst);
					if (!isAborted) isAborted = aborted(payload, currLen);
				}
			}
			if (asyncResult) return asyncResult.then(() => {
				return payload;
			});
			return payload;
		};
		const handleCanaryResult = (canary, payload, ctx) => {
			if (aborted(canary)) {
				canary.aborted = true;
				return canary;
			}
			const checkResult = runChecks(payload, checks, ctx);
			if (checkResult instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
			}
			return inst._zod.parse(checkResult, ctx);
		};
		inst._zod.run = (payload, ctx) => {
			if (ctx.skipChecks) return inst._zod.parse(payload, ctx);
			if (ctx.direction === "backward") {
				const canary = inst._zod.parse({
					value: payload.value,
					issues: []
				}, {
					...ctx,
					skipChecks: true
				});
				if (canary instanceof Promise) return canary.then((canary) => {
					return handleCanaryResult(canary, payload, ctx);
				});
				return handleCanaryResult(canary, payload, ctx);
			}
			const result = inst._zod.parse(payload, ctx);
			if (result instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return result.then((result) => runChecks(result, checks, ctx));
			}
			return runChecks(result, checks, ctx);
		};
	}
}, {
	get "~standard"() {
		return hide(this, "~standard", standardProps(this));
	},
	set "~standard"(value) {
		own(this, "~standard", value);
	}
});
/** The Standard Schema surface for `inst`. Shared so wrappers can extend it without forcing it. */
const toStandardResult = (r) => r.success ? { value: r.data } : { issues: r.error?.issues };
function standardProps(inst) {
	return {
		validate: (value) => {
			try {
				return toStandardResult(safeParse$1(inst, value));
			} catch (_) {
				return safeParseAsync$1(inst, value).then(toStandardResult);
			}
		},
		vendor: "zod",
		version: 1
	};
}
const $ZodString = /*@__PURE__*/ $constructor("$ZodString", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = [...inst?._zod.bag?.patterns ?? []].pop() ?? string$1(inst._zod.bag);
	inst._zod.parse = (payload, _) => {
		if (def.coerce) try {
			payload.value = String(payload.value);
		} catch (_) {}
		if (typeof payload.value === "string") return payload;
		payload.issues.push({
			expected: "string",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
const $ZodStringFormat = /*@__PURE__*/ $constructor("$ZodStringFormat", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	$ZodString.init(inst, def);
});
const $ZodGUID = /*@__PURE__*/ $constructor("$ZodGUID", (inst, def) => {
	def.pattern ?? (def.pattern = guid);
	$ZodStringFormat.init(inst, def);
});
const $ZodUUID = /*@__PURE__*/ $constructor("$ZodUUID", (inst, def) => {
	if (def.version) {
		const v = {
			v1: 1,
			v2: 2,
			v3: 3,
			v4: 4,
			v5: 5,
			v6: 6,
			v7: 7,
			v8: 8
		}[def.version];
		if (v === void 0) throw new Error(`Invalid UUID version: "${def.version}"`);
		def.pattern ?? (def.pattern = uuid(v));
	} else def.pattern ?? (def.pattern = uuid());
	$ZodStringFormat.init(inst, def);
});
const $ZodEmail = /*@__PURE__*/ $constructor("$ZodEmail", (inst, def) => {
	def.pattern ?? (def.pattern = email);
	$ZodStringFormat.init(inst, def);
});
/** Parses a URL for `$ZodURL`, applying the one guard the URL constructor cannot express. Returns the parsed URL, or a code naming the stage that rejected it — the runtime needs that distinction to pick an issue note, and compiled code only needs to know it is not a URL. */
function parseURLObject(trimmed, def) {
	if (!def.normalize && def.protocol?.source === httpProtocol.source && !/^https?:\/\//i.test(trimmed)) return 1;
	try {
		return new URL(trimmed);
	} catch {
		return 2;
	}
}
const asciiTabOrNewline = /[\t\n\r]/g;
/** The URL parser deletes every ASCII tab, LF and CR from its input before it parses, so `new URL("https://exa\nmple.com")` reports on `example.com`. Applying the same deletion to the returned value closes the half of that divergence which can move the host; the parser's other rewrite, stripping C0 controls at the edges, cannot. */
function stripTabAndNewline(value) {
	return value.replace(asciiTabOrNewline, "");
}
function urlHostnameOk(url, hostname) {
	hostname.lastIndex = 0;
	return hostname.test(url.hostname);
}
function urlProtocolOk(url, protocol) {
	protocol.lastIndex = 0;
	return protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol);
}
const $ZodURL = /*@__PURE__*/ $constructor("$ZodURL", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		try {
			const trimmed = payload.value.trim();
			const url = parseURLObject(trimmed, def);
			if (url === 1) {
				payload.issues.push({
					code: "invalid_format",
					format: "url",
					note: "Invalid URL format",
					input: payload.value,
					inst,
					continue: !def.abort
				});
				return;
			}
			if (url === 2) {
				payload.issues.push({
					code: "invalid_format",
					format: "url",
					input: payload.value,
					inst,
					continue: !def.abort
				});
				return;
			}
			if (def.hostname && !urlHostnameOk(url, def.hostname)) payload.issues.push({
				code: "invalid_format",
				format: "url",
				note: "Invalid hostname",
				pattern: def.hostname.source,
				input: payload.value,
				inst,
				continue: !def.abort
			});
			if (def.protocol && !urlProtocolOk(url, def.protocol)) payload.issues.push({
				code: "invalid_format",
				format: "url",
				note: "Invalid protocol",
				pattern: def.protocol.source,
				input: payload.value,
				inst,
				continue: !def.abort
			});
			payload.value = def.normalize ? url.href : stripTabAndNewline(trimmed);
			return;
		} catch (_) {
			payload.issues.push({
				code: "invalid_format",
				format: "url",
				input: payload.value,
				inst,
				continue: !def.abort
			});
		}
	};
});
const $ZodEmoji = /*@__PURE__*/ $constructor("$ZodEmoji", (inst, def) => {
	def.pattern ?? (def.pattern = emoji());
	$ZodStringFormat.init(inst, def);
});
const $ZodNanoID = /*@__PURE__*/ $constructor("$ZodNanoID", (inst, def) => {
	if (def.length !== void 0 && (!Number.isInteger(def.length) || def.length < 1)) throw new Error(`Invalid nanoid length: ${def.length}`);
	def.pattern ?? (def.pattern = def.length === void 0 ? nanoid : nanoidOfLength(def.length));
	$ZodStringFormat.init(inst, def);
});
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link $ZodCUID2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const $ZodCUID = /*@__PURE__*/ $constructor("$ZodCUID", (inst, def) => {
	def.pattern ?? (def.pattern = cuid);
	$ZodStringFormat.init(inst, def);
});
const $ZodCUID2 = /*@__PURE__*/ $constructor("$ZodCUID2", (inst, def) => {
	def.pattern ?? (def.pattern = cuid2);
	$ZodStringFormat.init(inst, def);
});
const $ZodULID = /*@__PURE__*/ $constructor("$ZodULID", (inst, def) => {
	def.pattern ?? (def.pattern = ulid);
	$ZodStringFormat.init(inst, def);
});
const $ZodXID = /*@__PURE__*/ $constructor("$ZodXID", (inst, def) => {
	def.pattern ?? (def.pattern = xid);
	$ZodStringFormat.init(inst, def);
});
const $ZodKSUID = /*@__PURE__*/ $constructor("$ZodKSUID", (inst, def) => {
	def.pattern ?? (def.pattern = ksuid);
	$ZodStringFormat.init(inst, def);
});
const $ZodISODateTime = /*@__PURE__*/ $constructor("$ZodISODateTime", (inst, def) => {
	def.pattern ?? (def.pattern = datetime(def));
	$ZodStringFormat.init(inst, def);
	if (def.local || def.precision === -1) {
		inst._zod.bag.laxFormat = true;
		inst._zod.onattach.push((s) => {
			s._zod.bag.laxFormat = true;
		});
	}
});
const $ZodISODate = /*@__PURE__*/ $constructor("$ZodISODate", (inst, def) => {
	def.pattern ?? (def.pattern = date);
	$ZodStringFormat.init(inst, def);
});
const $ZodISOTime = /*@__PURE__*/ $constructor("$ZodISOTime", (inst, def) => {
	def.pattern ?? (def.pattern = time(def));
	$ZodStringFormat.init(inst, def);
});
const $ZodISODuration = /*@__PURE__*/ $constructor("$ZodISODuration", (inst, def) => {
	def.pattern ?? (def.pattern = duration);
	$ZodStringFormat.init(inst, def);
});
const $ZodIPv4 = /*@__PURE__*/ $constructor("$ZodIPv4", (inst, def) => {
	def.pattern ?? (def.pattern = ipv4);
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.format = `ipv4`;
});
/** An IPv6 address is written with hex digits, colons and dots, and nothing else. The guard is what makes the check below an IPv6 check: `new URL("http://[...]")` parses an authority, not an address, so `@` and `\` re-delimit it and `"::@1\\"` validates against the host `0.0.0.1`. The URL parser also deletes ASCII tab, LF and CR rather than failing, which is how `"::1\n"` validated as `::1`. */
const ipv6Alphabet = /^[0-9a-fA-F:.]+$/;
function isValidIPv6(value) {
	if (!ipv6Alphabet.test(value)) return false;
	try {
		new URL(`http://[${value}]`);
		return true;
	} catch {
		return false;
	}
}
const $ZodIPv6 = /*@__PURE__*/ $constructor("$ZodIPv6", (inst, def) => {
	def.pattern ?? (def.pattern = ipv6);
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.format = `ipv6`;
	inst._zod.check = (payload) => {
		if (!isValidIPv6(payload.value)) payload.issues.push({
			code: "invalid_format",
			format: "ipv6",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCIDRv4 = /*@__PURE__*/ $constructor("$ZodCIDRv4", (inst, def) => {
	def.pattern ?? (def.pattern = cidrv4);
	$ZodStringFormat.init(inst, def);
});
function isValidCIDRv6(value) {
	const parts = value.split("/");
	if (parts.length !== 2) return false;
	const [address, prefix] = parts;
	if (!prefix) return false;
	const prefixNum = Number(prefix);
	if (`${prefixNum}` !== prefix) return false;
	if (prefixNum < 0 || prefixNum > 128) return false;
	return isValidIPv6(address);
}
const $ZodCIDRv6 = /*@__PURE__*/ $constructor("$ZodCIDRv6", (inst, def) => {
	def.pattern ?? (def.pattern = cidrv6);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (!isValidCIDRv6(payload.value)) payload.issues.push({
			code: "invalid_format",
			format: "cidrv6",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
function isValidBase64(data) {
	if (data === "") return true;
	if (/\s/.test(data)) return false;
	if (data.length % 4 !== 0) return false;
	try {
		atob(data);
		return true;
	} catch {
		return false;
	}
}
const $ZodBase64 = /*@__PURE__*/ $constructor("$ZodBase64", (inst, def) => {
	def.pattern ?? (def.pattern = base64);
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.contentEncoding = "base64";
	inst._zod.check = (payload) => {
		if (isValidBase64(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "base64",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
function isValidBase64URL(data) {
	if (!base64url.test(data)) return false;
	const base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
	return isValidBase64(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
}
const $ZodBase64URL = /*@__PURE__*/ $constructor("$ZodBase64URL", (inst, def) => {
	def.pattern ?? (def.pattern = base64url);
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.contentEncoding = "base64url";
	inst._zod.check = (payload) => {
		if (isValidBase64URL(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "base64url",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodE164 = /*@__PURE__*/ $constructor("$ZodE164", (inst, def) => {
	def.pattern ?? (def.pattern = e164);
	$ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
	try {
		const tokensParts = token.split(".");
		if (tokensParts.length !== 3) return false;
		const [header] = tokensParts;
		if (!header) return false;
		const parsedHeader = JSON.parse(atob(header));
		if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT") return false;
		if (!parsedHeader.alg) return false;
		if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm)) return false;
		return true;
	} catch {
		return false;
	}
}
const $ZodJWT = /*@__PURE__*/ $constructor("$ZodJWT", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (isValidJWT(payload.value, def.alg)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "jwt",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodNumber = /*@__PURE__*/ $constructor("$ZodNumber", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = inst._zod.bag.pattern ?? number$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Number(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) return payload;
		const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
		payload.issues.push({
			expected: "number",
			code: "invalid_type",
			input,
			inst,
			...received ? { received } : {}
		});
		return payload;
	};
});
const $ZodNumberFormat = /*@__PURE__*/ $constructor("$ZodNumberFormat", (inst, def) => {
	$ZodCheckNumberFormat.init(inst, def);
	$ZodNumber.init(inst, def);
});
const $ZodBoolean = /*@__PURE__*/ $constructor("$ZodBoolean", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = boolean$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Boolean(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "boolean") return payload;
		payload.issues.push({
			expected: "boolean",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodUndefined = /*@__PURE__*/ $constructor("$ZodUndefined", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = _undefined$2;
	inst._zod.values = /* @__PURE__ */ new Set([void 0]);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (typeof input === "undefined") return payload;
		payload.issues.push({
			expected: "undefined",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodUnknown = /*@__PURE__*/ $constructor("$ZodUnknown", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload) => payload;
});
const $ZodNever = /*@__PURE__*/ $constructor("$ZodNever", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		payload.issues.push({
			expected: "never",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
const $ZodVoid = /*@__PURE__*/ $constructor("$ZodVoid", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (typeof input === "undefined") return payload;
		payload.issues.push({
			expected: "void",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
function handleArrayResult(result, final, index) {
	if (result.issues.length) final.issues.push(...prefixIssues(index, result.issues));
	final.value[index] = result.value;
}
const $ZodArray = /*@__PURE__*/ $constructor("$ZodArray", (inst, def) => {
	$ZodType.init(inst, def);
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!Array.isArray(input)) {
			payload.issues.push({
				expected: "array",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = memo ? memo.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
		const proms = [];
		for (let i = 0; i < input.length; i++) {
			const item = input[i];
			const result = def.element._zod.run({
				value: item,
				issues: []
			}, ctx);
			if (result instanceof Promise) proms.push(result.then((result) => handleArrayResult(result, payload, i)));
			else handleArrayResult(result, payload, i);
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
});
function handlePropertyResult(result, final, key, input, optin, optout) {
	const isPresent = key in input;
	const isOptionalOut = optout === "optional";
	if (!isPresent && isOptionalOut && optin === "optional") return;
	if (result.issues.length) {
		if (optin !== void 0 && isOptionalOut && !isPresent) return;
		final.issues.push(...prefixIssues(key, result.issues));
	}
	if (!isPresent && optin === void 0) {
		if (!result.issues.length) final.issues.push({
			code: "invalid_type",
			expected: "nonoptional",
			input: void 0,
			path: [key]
		});
		return;
	}
	if (result.value === void 0) {
		if (isPresent) final.value[key] = void 0;
	} else final.value[key] = result.value;
}
const NO_SYMBOL_KEYS = [];
function normalizeDef(def) {
	const keys = Object.keys(def.shape);
	const ownSymbols = Object.getOwnPropertySymbols(def.shape);
	const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
	const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
	for (const k of allKeys) if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
	const okeys = optionalKeys(def.shape);
	return {
		...def,
		allKeys,
		symbolKeys,
		keySet: new Set(keys),
		numKeys: keys.length,
		optionalKeys: new Set(okeys)
	};
}
function handleCatchall(proms, input, payload, ctx, def, inst) {
	const unrecognized = [];
	const keySet = def.keySet;
	const _catchall = def.catchall._zod;
	const t = _catchall.def.type;
	const optin = _catchall.optin;
	const optout = _catchall.optout;
	for (const key in input) {
		if (keySet.has(key)) continue;
		if (key === "__proto__") {
			if (t === "never") unrecognized.push(key);
			continue;
		}
		if (t === "never") {
			unrecognized.push(key);
			continue;
		}
		const r = _catchall.run({
			value: input[key],
			issues: []
		}, ctx);
		if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
		else handlePropertyResult(r, payload, key, input, optin, optout);
	}
	if (unrecognized.length) payload.issues.push({
		code: "unrecognized_keys",
		keys: unrecognized,
		input,
		inst,
		continue: true
	});
	if (!proms.length) return payload;
	return Promise.all(proms).then(() => {
		return payload;
	});
}
const propShapes = /* @__PURE__ */ new WeakMap();
const $ZodObject = /*@__PURE__*/ $constructor("$ZodObject", (inst, def) => {
	$ZodType.init(inst, def);
	if (!Object.getOwnPropertyDescriptor(def, "shape")?.get) {
		const sh = def.shape;
		propShapes.set(def, sh);
		Object.defineProperty(def, "shape", { get: () => {
			const newSh = { ...sh };
			Object.defineProperty(def, "shape", { value: newSh });
			propShapes.set(def, newSh);
			return newSh;
		} });
	}
	const _normalized = cached(() => normalizeDef(def));
	defineLazyInternal(inst, "propValues", (zod) => {
		const shape = zod.def.shape;
		const propValues = {};
		for (const key in shape) {
			const field = shape[key]._zod;
			if (field.values) {
				if (!Object.prototype.hasOwnProperty.call(propValues, key)) assignProp(propValues, key, /* @__PURE__ */ new Set());
				for (const v of field.values) propValues[key].add(v);
				if (field.optin !== void 0) propValues[key].add(void 0);
			}
		}
		return propValues;
	});
	const isObject$1 = isObject;
	const catchall = def.catchall;
	let value;
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$1(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
		const proms = [];
		const shape = value.shape;
		for (const key of value.allKeys) {
			if (key === "__proto__") continue;
			const el = shape[key];
			const optin = el._zod.optin;
			const optout = el._zod.optout;
			const r = el._zod.run({
				value: input[key],
				issues: []
			}, ctx);
			if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
			else handlePropertyResult(r, payload, key, input, optin, optout);
		}
		if (!catchall) return proms.length ? Promise.all(proms).then(() => payload) : payload;
		return handleCatchall(proms, input, payload, ctx, _normalized.value, inst);
	};
});
const $ZodObjectJIT = /*@__PURE__*/ $constructor("$ZodObjectJIT", (inst, def) => {
	$ZodObject.init(inst, def);
	const superParse = inst._zod.parse;
	const _normalized = cached(() => normalizeDef(def));
	const memo = globalConfig.memoizer;
	const generateFastpass = (shape) => {
		const normalized = _normalized.value;
		const syms = normalized.symbolKeys;
		const doc = new Doc(["payload", "ctx"], {
			shape,
			inst,
			memo,
			syms
		});
		const parseStr = (k) => `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
		const prefixStr = (id, k) => `
          for (let i = 0; i < ${id}.issues.length; i++) {
            const iss = ${id}.issues[i];
            iss.path = iss.path ? [${k}, ...iss.path] : [${k}];
            payload.issues.push(iss);
          }`;
		doc.write(`const input = payload.value;`);
		const ids = Object.create(null);
		let counter = 0;
		for (const key of normalized.allKeys) ids[key] = `key_${counter++}`;
		doc.write(memo ? `const newResult = memo.alloc(inst, payload, {}, ctx);` : `const newResult = {};`);
		for (const key of normalized.allKeys) {
			if (key === "__proto__") continue;
			const id = ids[key];
			const k = typeof key === "symbol" ? `syms[${syms.indexOf(key)}]` : esc(key);
			const isPresent = `${k} in input`;
			const schema = shape[key];
			const optin = schema?._zod?.optin;
			const isOptionalIn = optin !== void 0;
			const isOptionalOut = schema?._zod?.optout === "optional";
			doc.write(`const ${id} = ${parseStr(k)};`);
			if (isOptionalIn && isOptionalOut) {
				const assign = optin === "optional" ? `${id}_present` : `${id}.value !== undefined || ${id}_present`;
				doc.write(`
        const ${id}_present = ${isPresent};
        if (!${id}.issues.length || ${id}_present) {
          if (${id}.issues.length) {${prefixStr(id, k)}
          }

          if (${assign}) {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
			} else if (!isOptionalIn) doc.write(`
        const ${id}_present = ${isPresent};
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
        }

        if (${id}_present) {
          newResult[${k}] = ${id}.value;
        }

      `);
			else doc.write(`
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
        
        if (${id}.value === undefined) {
          if (${isPresent}) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }

      `);
		}
		doc.write(`payload.value = newResult;`);
		doc.write(`return payload;`);
		return doc.compile();
	};
	let fastpass;
	const isObject$2 = isObject;
	const jit = !globalConfig.jitless;
	const fastEnabled = jit && allowsEval.value;
	const catchall = def.catchall;
	let value;
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$2(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
			if (!fastpass) fastpass = generateFastpass(def.shape);
			payload = fastpass(payload, ctx);
			if (!catchall) return payload;
			return handleCatchall([], input, payload, ctx, value, inst);
		}
		return superParse(payload, ctx);
	};
});
function handleUnionResults(results, final, inst, ctx) {
	for (const result of results) if (result.issues.length === 0) {
		final.value = result.value;
		return final;
	}
	const nonaborted = results.filter((r) => !aborted(r));
	if (nonaborted.length === 1) {
		final.value = nonaborted[0].value;
		return nonaborted[0];
	}
	final.issues.push({
		code: "invalid_union",
		input: final.value,
		inst,
		errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	});
	return final;
}
const $ZodUnion = /*@__PURE__*/ $constructor("$ZodUnion", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0);
	defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
	defineLazyInternal(inst, "values", (zod) => {
		if (zod.def.options.every((o) => o._zod.values)) return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
	});
	defineLazyInternal(inst, "pattern", (zod) => {
		if (zod.def.options.every((o) => o._zod.pattern)) {
			const patterns = zod.def.options.map((o) => o._zod.pattern);
			return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
		}
	});
	const first = def.options.length === 1 ? def.options[0]._zod.run : null;
	inst._zod.parse = (payload, ctx) => {
		if (first) return first(payload, ctx);
		let async = false;
		const results = [];
		for (const option of def.options) {
			const result = option._zod.run({
				value: payload.value,
				issues: []
			}, ctx);
			if (result instanceof Promise) {
				results.push(result);
				async = true;
			} else {
				if (result.issues.length === 0) return result;
				results.push(result);
			}
		}
		if (!async) return handleUnionResults(results, payload, inst, ctx);
		return Promise.all(results).then((results) => {
			return handleUnionResults(results, payload, inst, ctx);
		});
	};
});
const $ZodIntersection = /*@__PURE__*/ $constructor("$ZodIntersection", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		const left = def.left._zod.run({
			value: input,
			issues: []
		}, ctx);
		const right = def.right._zod.run({
			value: input,
			issues: []
		}, ctx);
		if (left instanceof Promise || right instanceof Promise) return Promise.all([left, right]).then(([left, right]) => {
			return handleIntersectionResults(payload, left, right);
		});
		return handleIntersectionResults(payload, left, right);
	};
});
function mergeValues(a, b) {
	if (a === b) return {
		valid: true,
		data: a
	};
	if (a instanceof Date && b instanceof Date && +a === +b) return {
		valid: true,
		data: a
	};
	if (isPlainObject$1(a) && isPlainObject$1(b)) {
		const bKeys = Object.keys(b);
		const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
		const newObj = {
			...a,
			...b
		};
		if (Object.prototype.hasOwnProperty.call(newObj, "__proto__")) delete newObj.__proto__;
		for (const key of sharedKeys) {
			if (key === "__proto__") continue;
			const sharedValue = mergeValues(a[key], b[key]);
			if (!sharedValue.valid) return {
				valid: false,
				mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
			};
			newObj[key] = sharedValue.data;
		}
		return {
			valid: true,
			data: newObj
		};
	}
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return {
			valid: false,
			mergeErrorPath: []
		};
		const newArray = [];
		for (let index = 0; index < a.length; index++) {
			const itemA = a[index];
			const itemB = b[index];
			const sharedValue = mergeValues(itemA, itemB);
			if (!sharedValue.valid) return {
				valid: false,
				mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
			};
			newArray.push(sharedValue.data);
		}
		return {
			valid: true,
			data: newArray
		};
	}
	return {
		valid: false,
		mergeErrorPath: []
	};
}
function handleIntersectionResults(result, left, right) {
	const unrecKeys = /* @__PURE__ */ new Map();
	let unrecIssue;
	const keyIssues = /* @__PURE__ */ new Map();
	const collect = (iss, side) => {
		let keys;
		if (iss.code === "unrecognized_keys" && !iss.path?.length) {
			unrecIssue ?? (unrecIssue = iss);
			keys = iss.keys;
		} else if (iss.code === "invalid_key" && iss.origin === "record" && iss.path?.length === 1) {
			const k = String(iss.path[0]);
			if (!keyIssues.has(k)) keyIssues.set(k, iss);
			keys = [k];
		} else return false;
		for (const k of keys) {
			if (!unrecKeys.has(k)) unrecKeys.set(k, {});
			unrecKeys.get(k)[side] = true;
		}
		return true;
	};
	for (const iss of left.issues) if (!collect(iss, "l")) result.issues.push(iss);
	for (const iss of right.issues) if (!collect(iss, "r")) result.issues.push(iss);
	const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
	if (bothKeys.length) {
		const aggregated = unrecIssue ? bothKeys.filter((k) => unrecIssue.keys.includes(k)) : [];
		if (aggregated.length) result.issues.push({
			...unrecIssue,
			keys: aggregated
		});
		for (const k of bothKeys) if (!aggregated.includes(k) && keyIssues.has(k)) result.issues.push(keyIssues.get(k));
	}
	const merged = mergeValues(left.value, right.value);
	if (!merged.valid) {
		if (aborted(result)) return result;
		throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
	}
	result.value = merged.data;
	return result;
}
const $ZodRecord = /*@__PURE__*/ $constructor("$ZodRecord", (inst, def) => {
	$ZodType.init(inst, def);
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!isPlainObject$1(input)) {
			payload.issues.push({
				expected: "record",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		const proms = [];
		const values = def.keyType._zod.values;
		if (values && !def.partial) {
			payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
			const recordKeys = /* @__PURE__ */ new Set();
			for (const key of values) if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
				recordKeys.add(typeof key === "number" ? key.toString() : key);
				if (key === "__proto__") continue;
				const keyResult = def.keyType._zod.run({
					value: key,
					issues: []
				}, ctx);
				if (keyResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
				if (keyResult.issues.length) {
					payload.issues.push({
						code: "invalid_key",
						origin: "record",
						issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
						input: key,
						path: [key],
						inst
					});
					continue;
				}
				const outKey = keyResult.value;
				if (outKey === "__proto__") continue;
				const result = def.valueType._zod.run({
					value: input[key],
					issues: []
				}, ctx);
				if (result instanceof Promise) proms.push(result.then((result) => {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}));
				else {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}
			}
			let unrecognized;
			for (const key in input) if (!recordKeys.has(key)) {
				if (def.mode === "loose") {
					if (key === "__proto__") continue;
					payload.value[key] = input[key];
				} else {
					unrecognized = unrecognized ?? [];
					unrecognized.push(key);
				}
			}
			if (unrecognized && unrecognized.length > 0) payload.issues.push({
				code: "unrecognized_keys",
				input,
				inst,
				keys: unrecognized,
				continue: true
			});
		} else {
			payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
			let unrecognized;
			for (const key of Reflect.ownKeys(input)) {
				if (key === "__proto__") continue;
				if (!Object.prototype.propertyIsEnumerable.call(input, key)) continue;
				let keyResult = def.keyType._zod.run({
					value: key,
					issues: []
				}, ctx);
				if (keyResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
				if (typeof key === "string" && number$1.test(key) && keyResult.issues.length) {
					const retryResult = def.keyType._zod.run({
						value: Number(key),
						issues: []
					}, ctx);
					if (retryResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
					if (retryResult.issues.length === 0) keyResult = retryResult;
				}
				if (keyResult.issues.length) {
					if (def.mode === "loose") payload.value[key] = input[key];
					else if (values) {
						unrecognized = unrecognized ?? [];
						unrecognized.push(key);
					} else payload.issues.push({
						code: "invalid_key",
						origin: "record",
						issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
						input: key,
						path: [key],
						inst
					});
					continue;
				}
				const outKey = keyResult.value;
				if (outKey === "__proto__") continue;
				const result = def.valueType._zod.run({
					value: input[key],
					issues: []
				}, ctx);
				if (result instanceof Promise) proms.push(result.then((result) => {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}));
				else {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}
			}
			if (unrecognized && unrecognized.length > 0) payload.issues.push({
				code: "unrecognized_keys",
				input,
				inst,
				keys: unrecognized,
				continue: true
			});
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
});
const $ZodEnum = /*@__PURE__*/ $constructor("$ZodEnum", (inst, def) => {
	$ZodType.init(inst, def);
	const values = getEnumValues(def.entries);
	const valuesSet = new Set(values);
	inst._zod.values = valuesSet;
	const patternValues = values.filter((k) => propertyKeyTypes.has(typeof k));
	inst._zod.pattern = new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (valuesSet.has(input)) return payload;
		payload.issues.push({
			code: "invalid_value",
			values,
			input,
			inst
		});
		return payload;
	};
});
const $ZodLiteral = /*@__PURE__*/ $constructor("$ZodLiteral", (inst, def) => {
	$ZodType.init(inst, def);
	const values = new Set(def.values);
	inst._zod.values = values;
	inst._zod.pattern = new RegExp(def.values.length ? `^(${def.values.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$` : "^[^\\s\\S]$");
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (values.has(input)) return payload;
		payload.issues.push({
			code: "invalid_value",
			values: def.values,
			input,
			inst
		});
		return payload;
	};
});
const $ZodTransform = /*@__PURE__*/ $constructor("$ZodTransform", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "optional";
	globalConfig.memoizer?.guard(inst);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
		const _out = def.transform(payload.value, payload);
		if (ctx.async) return (_out instanceof Promise ? _out : Promise.resolve(_out)).then((output) => {
			payload.value = output;
			return payload;
		});
		if (_out instanceof Promise) throw new $ZodAsyncError();
		payload.value = _out;
		return payload;
	};
});
function handleOptionalResult(payload, result) {
	payload.value = result.issues.length ? void 0 : result.value;
	return payload;
}
const $ZodOptional = /*@__PURE__*/ $constructor("$ZodOptional", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
	inst._zod.optout = "optional";
	defineLazyInternal(inst, "values", (zod) => {
		const values = zod.def.innerType._zod.values;
		return values ? /* @__PURE__ */ new Set([...values, void 0]) : void 0;
	});
	defineLazyInternal(inst, "pattern", (zod) => {
		const pattern = zod.def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (payload.value === void 0) {
			if (def.innerType._zod.optin !== "defaulted") return payload;
			const result = def.innerType._zod.run({
				value: payload.value,
				issues: []
			}, ctx);
			if (result instanceof Promise) return result.then((result) => handleOptionalResult(payload, result));
			return handleOptionalResult(payload, result);
		}
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodExactOptional = /*@__PURE__*/ $constructor("$ZodExactOptional", (inst, def) => {
	$ZodOptional.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	defineLazyInternal(inst, "pattern", (zod) => zod.def.innerType._zod.pattern);
	inst._zod.parse = (payload, ctx) => {
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodNullable = /*@__PURE__*/ $constructor("$ZodNullable", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
	defineLazyInternal(inst, "pattern", (zod) => {
		const pattern = zod.def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
	});
	defineLazyInternal(inst, "values", (zod) => {
		return zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (payload.value === null) return payload;
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodDefault = /*@__PURE__*/ $constructor("$ZodDefault", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "defaulted";
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		if (payload.value === void 0) {
			payload.value = def.defaultValue;
			/**
			* $ZodDefault returns the default value immediately in forward direction.
			* It doesn't pass the default value into the validator ("prefault"). There's no reason to pass the default value through validation. The validity of the default is enforced by TypeScript statically. Otherwise, it's the responsibility of the user to ensure the default is valid. In the case of pipes with divergent in/out types, you can specify the default on the `in` schema of your ZodPipe to set a "prefault" for the pipe.   */
			return payload;
		}
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => handleDefaultResult(result, def));
		return handleDefaultResult(result, def);
	};
});
function handleDefaultResult(payload, def) {
	if (payload.value === void 0) payload.value = def.defaultValue;
	return payload;
}
const $ZodPrefault = /*@__PURE__*/ $constructor("$ZodPrefault", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "defaulted";
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		if (payload.value === void 0) payload.value = def.defaultValue;
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodNonOptional = /*@__PURE__*/ $constructor("$ZodNonOptional", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => {
		const v = zod.def.innerType._zod.values;
		return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => handleNonOptionalResult(result, inst));
		return handleNonOptionalResult(result, inst);
	};
});
function handleNonOptionalResult(payload, inst) {
	if (!payload.issues.length && payload.value === void 0) payload.issues.push({
		code: "invalid_type",
		expected: "nonoptional",
		input: payload.value,
		inst
	});
	return payload;
}
function handleCatchResult(payload, result, def, ctx) {
	if (!result.issues.length) {
		payload.value = result.value;
		if (result.memo) payload.memo = true;
		return payload;
	}
	payload.value = def.catchValue({
		...result,
		value: payload.value,
		error: { issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config())) },
		input: payload.value
	});
	return payload;
}
const $ZodCatch = /*@__PURE__*/ $constructor("$ZodCatch", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		const result = def.innerType._zod.run({
			value: payload.value,
			issues: []
		}, ctx);
		if (result instanceof Promise) return result.then((result) => handleCatchResult(payload, result, def, ctx));
		return handleCatchResult(payload, result, def, ctx);
	};
});
const $ZodPipe = /*@__PURE__*/ $constructor("$ZodPipe", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => zod.def.in._zod.values);
	defineLazyInternal(inst, "optin", (zod) => zod.def.in._zod.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.out._zod.optout);
	defineLazyInternal(inst, "propValues", (zod) => zod.def.in._zod.propValues);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") {
			const right = def.out._zod.run(payload, ctx);
			if (right instanceof Promise) return right.then((right) => handlePipeResult(right, def.in, ctx));
			return handlePipeResult(right, def.in, ctx);
		}
		const left = def.in._zod.run(payload, ctx);
		if (left instanceof Promise) return left.then((left) => handlePipeResult(left, def.out, ctx));
		return handlePipeResult(left, def.out, ctx);
	};
});
function handlePipeResult(left, next, ctx) {
	if (left.issues.some((iss) => iss.code !== "unrecognized_keys")) {
		left.aborted = true;
		return left;
	}
	return next._zod.run({
		value: left.value,
		issues: left.issues
	}, ctx);
}
const $ZodReadonly = /*@__PURE__*/ $constructor("$ZodReadonly", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "propValues", (zod) => zod.def.innerType._zod.propValues);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType?._zod?.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType?._zod?.optout);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then(handleReadonlyResult);
		return handleReadonlyResult(result);
	};
});
function handleReadonlyResult(payload) {
	if (!payload.memo) payload.value = Object.freeze(payload.value);
	return payload;
}
const $ZodCustom = /*@__PURE__*/ $constructor("$ZodCustom", (inst, def) => {
	$ZodCheck.init(inst, def);
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _) => {
		return payload;
	};
	inst._zod.check = (payload) => {
		const input = payload.value;
		const r = def.fn(input);
		if (r instanceof Promise) return r.then((r) => handleRefineResult(r, payload, input, inst));
		handleRefineResult(r, payload, input, inst);
	};
});
function handleRefineResult(result, payload, input, inst) {
	if (!result) {
		const _iss = {
			code: "custom",
			input,
			inst,
			path: [...inst._zod.def.path ?? []],
			continue: !inst._zod.def.abort
		};
		if (inst._zod.def.params) _iss.params = inst._zod.def.params;
		payload.issues.push(issue(_iss));
	}
}
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/memoizer.js
var $ZodCyclicError = class extends Error {
	constructor() {
		super(`Cannot parse a reference cycle that closes through a transform`);
		this.name = "ZodCyclicError";
	}
};
/** Keyed off the context object every schema in one parse call already shares. */
const STATE = "~memo";
const NO_ISSUES = [];
function cloneIssues(issues) {
	return issues.map((iss) => iss.path ? {
		...iss,
		path: iss.path.slice()
	} : { ...iss });
}
const recursive = /*@__PURE__*/ new WeakMap();
/** Whether this schema's subtree contains a cycle, so one parse can re-enter it. */
function isRecursive(inst, stack) {
	const cached = recursive.get(inst);
	if (cached !== void 0) return cached;
	if (stack.has(inst)) return true;
	stack.add(inst);
	let result = false;
	const check = (child) => {
		if (!result && child?._zod && isRecursive(child, stack)) result = true;
	};
	const def = inst._zod.def;
	if (def.type === "lazy") check(inst._zod.innerType);
	else {
		const shape = def.shape;
		if (shape) for (const key of Reflect.ownKeys(shape)) check(shape[key]);
		for (const key in def) {
			const value = def[key];
			if (!value || typeof value !== "object") continue;
			if (value._zod) check(value);
			else if (Array.isArray(value)) for (const el of value) check(el);
		}
	}
	stack.delete(inst);
	recursive.set(inst, result);
	return result;
}
function bucketFor(state, inst) {
	let bucket = state.buckets.get(inst);
	if (!bucket) {
		bucket = /* @__PURE__ */ new Map();
		state.buckets.set(inst, bucket);
	}
	return bucket;
}
let handoff;
const open = [];
const memo = {
	alloc(_inst, payload, empty) {
		const bucket = handoff;
		if (!bucket) return empty;
		handoff = void 0;
		const entry = {
			value: empty,
			issues: null
		};
		bucket.set(payload.value, entry);
		open.push(entry);
		return empty;
	},
	guard(inst) {
		var _a;
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred.push(() => {
			const base = inst._zod.parse;
			const wrapped = (payload, ctx) => {
				if (ctx.direction !== "backward" && isBackEdge(ctx, payload.value)) throw new $ZodCyclicError();
				return base(payload, ctx);
			};
			inst._zod.parse = wrapped;
			if (inst._zod.run === base) inst._zod.run = wrapped;
		});
	},
	attach(inst) {
		var _a;
		let isRecursiveInst;
		let lastCtx;
		let lastBucket;
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred.push(() => {
			const base = inst._zod.parse;
			const wrapped = (payload, ctx) => {
				if (isRecursiveInst === void 0) {
					isRecursiveInst = isRecursive(inst, /* @__PURE__ */ new Set());
					if (!isRecursiveInst) {
						inst._zod.parse = base;
						if (inst._zod.run === wrapped) inst._zod.run = base;
						return base(payload, ctx);
					}
				}
				const input = payload.value;
				if (input === null || typeof input !== "object") return base(payload, ctx);
				let state = ctx[STATE];
				if (!state) {
					state = {
						buckets: /* @__PURE__ */ new Map(),
						backEdges: void 0
					};
					ctx[STATE] = state;
				}
				let bucket;
				if (lastCtx === ctx) bucket = lastBucket;
				else {
					bucket = bucketFor(state, inst);
					lastCtx = ctx;
					lastBucket = bucket;
				}
				const hit = bucket.get(input);
				if (hit) {
					payload.value = hit.value;
					if (hit.issues) {
						if (hit.issues.length) payload.issues.push(...cloneIssues(hit.issues));
					} else {
						payload.memo = true;
						state.backEdges ?? (state.backEdges = /* @__PURE__ */ new Set());
						state.backEdges.add(hit.value);
					}
					return payload;
				}
				handoff = bucket;
				const depth = open.length;
				const result = base(payload, ctx);
				handoff = void 0;
				const entry = open.length > depth ? open.pop() : void 0;
				if (result instanceof Promise) return result.then((r) => {
					if (entry) entry.issues = r.issues.length ? cloneIssues(r.issues) : NO_ISSUES;
					return r;
				});
				if (entry) entry.issues = result.issues.length ? cloneIssues(result.issues) : NO_ISSUES;
				return result;
			};
			inst._zod.parse = wrapped;
			if (inst._zod.run === base) inst._zod.run = wrapped;
		});
	}
};
/** The memoizer that gives containers cycle support. `zod` installs it by default; `zod/mini` opts in with `config({ memoizer: memoizer() })`. */
function memoizer() {
	return memo;
}
/** Whether this value is a node a back-edge resolved to before it finished. */
function isBackEdge(ctx, value) {
	const backEdges = ctx[STATE]?.backEdges;
	return backEdges !== void 0 && value !== null && typeof value === "object" && backEdges.has(value);
}
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/locales/en.js
const error = () => {
	const Sizable = {
		string: {
			unit: "characters",
			verb: "to have"
		},
		file: {
			unit: "bytes",
			verb: "to have"
		},
		array: {
			unit: "items",
			verb: "to have"
		},
		set: {
			unit: "items",
			verb: "to have"
		},
		map: {
			unit: "entries",
			verb: "to have"
		}
	};
	function getSizing(origin) {
		return Sizable[origin] ?? null;
	}
	const FormatDictionary = {
		regex: "input",
		email: "email address",
		url: "URL",
		emoji: "emoji",
		uuid: "UUID",
		uuidv4: "UUIDv4",
		uuidv6: "UUIDv6",
		nanoid: "nanoid",
		guid: "GUID",
		cuid: "cuid",
		cuid2: "cuid2",
		ulid: "ULID",
		xid: "XID",
		ksuid: "KSUID",
		datetime: "ISO datetime",
		date: "ISO date",
		time: "ISO time",
		duration: "ISO duration",
		ipv4: "IPv4 address",
		ipv6: "IPv6 address",
		mac: "MAC address",
		cidrv4: "IPv4 range",
		cidrv6: "IPv6 range",
		base64: "base64-encoded string",
		base64url: "base64url-encoded string",
		json_string: "JSON string",
		e164: "E.164 number",
		credit_card: "credit card number",
		jwt: "JWT",
		template_literal: "input"
	};
	const TypeDictionary = { nan: "NaN" };
	function getTypeName(type, input) {
		if (type === "number" && typeof input === "number" && !Number.isFinite(input)) return String(input);
		return TypeDictionary[type] ?? type;
	}
	return (issue) => {
		switch (issue.code) {
			case "invalid_type": return `Invalid input: expected ${getTypeName(issue.expected)}, received ${getTypeName(parsedType(issue.input), issue.input)}`;
			case "invalid_value":
				if (issue.values.length === 1) return `Invalid input: expected ${stringifyPrimitive(issue.values[0])}`;
				return `Invalid option: expected one of ${joinValues(issue.values, "|")}`;
			case "too_big": {
				const adj = issue.exact ? "exactly " : issue.inclusive ? "<=" : "<";
				const sizing = getSizing(issue.origin);
				if (sizing) return `Too big: expected ${issue.origin ?? "value"} to have ${adj}${issue.maximum.toString()} ${sizing.unit ?? "elements"}`;
				return `Too big: expected ${issue.origin ?? "value"} to be ${adj}${issue.maximum.toString()}`;
			}
			case "too_small": {
				const adj = issue.exact ? "exactly " : issue.inclusive ? ">=" : ">";
				const sizing = getSizing(issue.origin);
				if (sizing) return `Too small: expected ${issue.origin} to have ${adj}${issue.minimum.toString()} ${sizing.unit}`;
				return `Too small: expected ${issue.origin} to be ${adj}${issue.minimum.toString()}`;
			}
			case "invalid_format": {
				const _issue = issue;
				if (_issue.format === "starts_with") return `Invalid string: must start with "${_issue.prefix}"`;
				if (_issue.format === "ends_with") return `Invalid string: must end with "${_issue.suffix}"`;
				if (_issue.format === "includes") return `Invalid string: must include "${_issue.includes}"`;
				if (_issue.format === "regex") return `Invalid string: must match pattern ${_issue.pattern}`;
				return `Invalid ${FormatDictionary[_issue.format] ?? issue.format}`;
			}
			case "not_multiple_of": return `Invalid number: must be a multiple of ${issue.divisor}`;
			case "unrecognized_keys": return `Unrecognized key${issue.keys.length > 1 ? "s" : ""}: ${joinValues(issue.keys, ", ")}`;
			case "invalid_key": return `Invalid key in ${issue.origin}`;
			case "invalid_union":
				if (issue.options && Array.isArray(issue.options) && issue.options.length > 0) return `Invalid discriminator value. Expected ${issue.options.map((o) => `'${o}'`).join(" | ")}`;
				if (issue.inclusive === false) return "Invalid input: more than one option matched";
				return "Invalid input";
			case "invalid_element": return `Invalid value in ${issue.origin}`;
			default: return `Invalid input`;
		}
	};
};
function en_default() {
	return { localeError: error() };
}
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/registries.js
var _a;
var $ZodRegistry = class {
	constructor() {
		this._map = /* @__PURE__ */ new WeakMap();
		this._idmap = /* @__PURE__ */ new Map();
	}
	add(schema, ..._meta) {
		const meta = _meta[0];
		this._map.set(schema, meta);
		if (meta && typeof meta === "object" && "id" in meta) this._idmap.set(meta.id, schema);
		return this;
	}
	clear() {
		this._map = /* @__PURE__ */ new WeakMap();
		this._idmap = /* @__PURE__ */ new Map();
		return this;
	}
	remove(schema) {
		const meta = this._map.get(schema);
		if (meta && typeof meta === "object" && "id" in meta) this._idmap.delete(meta.id);
		this._map.delete(schema);
		return this;
	}
	get(schema) {
		const p = schema._zod.parent;
		if (p) {
			const pm = { ...this.get(p) ?? {} };
			delete pm.id;
			const f = {
				...pm,
				...this._map.get(schema)
			};
			return Object.keys(f).length ? f : void 0;
		}
		return this._map.get(schema);
	}
	has(schema) {
		return this._map.has(schema);
	}
};
function registry() {
	return new $ZodRegistry();
}
(_a = globalThis).__zod_globalRegistry ?? (_a.__zod_globalRegistry = registry());
const globalRegistry = globalThis.__zod_globalRegistry;
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/api.js
// @__NO_SIDE_EFFECTS__
function _string(Class, params) {
	return new Class({
		type: "string",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _email(Class, params) {
	return new Class({
		type: "string",
		format: "email",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _guid(Class, params) {
	return new Class({
		type: "string",
		format: "guid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuid(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv4(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v4",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv6(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v6",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv7(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v7",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _url(Class, params) {
	return new Class({
		type: "string",
		format: "url",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _emoji(Class, params) {
	return new Class({
		type: "string",
		format: "emoji",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _nanoid(Class, params) {
	return new Class({
		type: "string",
		format: "nanoid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link _cuid2} instead.
* See https://github.com/paralleldrive/cuid.
*/
// @__NO_SIDE_EFFECTS__
function _cuid(Class, params) {
	return new Class({
		type: "string",
		format: "cuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cuid2(Class, params) {
	return new Class({
		type: "string",
		format: "cuid2",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ulid(Class, params) {
	return new Class({
		type: "string",
		format: "ulid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _xid(Class, params) {
	return new Class({
		type: "string",
		format: "xid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ksuid(Class, params) {
	return new Class({
		type: "string",
		format: "ksuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ipv4(Class, params) {
	return new Class({
		type: "string",
		format: "ipv4",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ipv6(Class, params) {
	return new Class({
		type: "string",
		format: "ipv6",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cidrv4(Class, params) {
	return new Class({
		type: "string",
		format: "cidrv4",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cidrv6(Class, params) {
	return new Class({
		type: "string",
		format: "cidrv6",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _base64(Class, params) {
	return new Class({
		type: "string",
		format: "base64",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _base64url(Class, params) {
	return new Class({
		type: "string",
		format: "base64url",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _e164(Class, params) {
	return new Class({
		type: "string",
		format: "e164",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _jwt(Class, params) {
	return new Class({
		type: "string",
		format: "jwt",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDateTime(Class, params) {
	return new Class({
		type: "string",
		format: "datetime",
		check: "string_format",
		offset: false,
		local: false,
		precision: null,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDate(Class, params) {
	return new Class({
		type: "string",
		format: "date",
		check: "string_format",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoTime(Class, params) {
	return new Class({
		type: "string",
		format: "time",
		check: "string_format",
		precision: null,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDuration(Class, params) {
	return new Class({
		type: "string",
		format: "duration",
		check: "string_format",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _number(Class, params) {
	return new Class({
		type: "number",
		checks: [],
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _int(Class, params) {
	return new Class({
		type: "number",
		check: "number_format",
		abort: false,
		format: "safeint",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _boolean(Class, params) {
	return new Class({
		type: "boolean",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _undefined$1(Class, params) {
	return new Class({
		type: "undefined",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _unknown(Class) {
	return new Class({ type: "unknown" });
}
// @__NO_SIDE_EFFECTS__
function _never(Class, params) {
	return new Class({
		type: "never",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _void$1(Class, params) {
	return new Class({
		type: "void",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _lt(value, params) {
	return new $ZodCheckLessThan({
		check: "less_than",
		...normalizeParams(params),
		value,
		inclusive: false
	});
}
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
	return new $ZodCheckLessThan({
		check: "less_than",
		...normalizeParams(params),
		value,
		inclusive: true
	});
}
// @__NO_SIDE_EFFECTS__
function _gt(value, params) {
	return new $ZodCheckGreaterThan({
		check: "greater_than",
		...normalizeParams(params),
		value,
		inclusive: false
	});
}
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
	return new $ZodCheckGreaterThan({
		check: "greater_than",
		...normalizeParams(params),
		value,
		inclusive: true
	});
}
// @__NO_SIDE_EFFECTS__
function _multipleOf(value, params) {
	return new $ZodCheckMultipleOf({
		check: "multiple_of",
		...normalizeParams(params),
		value
	});
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
	return new $ZodCheckMaxLength({
		check: "max_length",
		...normalizeParams(params),
		maximum
	});
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
	return new $ZodCheckMinLength({
		check: "min_length",
		...normalizeParams(params),
		minimum
	});
}
// @__NO_SIDE_EFFECTS__
function _length(length, params) {
	return new $ZodCheckLengthEquals({
		check: "length_equals",
		...normalizeParams(params),
		length
	});
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
	return new $ZodCheckRegex({
		check: "string_format",
		format: "regex",
		...normalizeParams(params),
		pattern
	});
}
// @__NO_SIDE_EFFECTS__
function _lowercase(params) {
	return new $ZodCheckLowerCase({
		check: "string_format",
		format: "lowercase",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uppercase(params) {
	return new $ZodCheckUpperCase({
		check: "string_format",
		format: "uppercase",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _includes(includes, params) {
	return new $ZodCheckIncludes({
		check: "string_format",
		format: "includes",
		...normalizeParams(params),
		includes
	});
}
// @__NO_SIDE_EFFECTS__
function _startsWith(prefix, params) {
	return new $ZodCheckStartsWith({
		check: "string_format",
		format: "starts_with",
		...normalizeParams(params),
		prefix
	});
}
// @__NO_SIDE_EFFECTS__
function _endsWith(suffix, params) {
	return new $ZodCheckEndsWith({
		check: "string_format",
		format: "ends_with",
		...normalizeParams(params),
		suffix
	});
}
// @__NO_SIDE_EFFECTS__
function _overwrite(tx) {
	return new $ZodCheckOverwrite({
		check: "overwrite",
		tx
	});
}
// @__NO_SIDE_EFFECTS__
function _normalize(form) {
	return /* @__PURE__ */ _overwrite((input) => input.normalize(form));
}
// @__NO_SIDE_EFFECTS__
function _trim() {
	return /* @__PURE__ */ _overwrite((input) => input.trim());
}
// @__NO_SIDE_EFFECTS__
function _toLowerCase() {
	return /* @__PURE__ */ _overwrite((input) => input.toLowerCase());
}
// @__NO_SIDE_EFFECTS__
function _toUpperCase() {
	return /* @__PURE__ */ _overwrite((input) => input.toUpperCase());
}
// @__NO_SIDE_EFFECTS__
function _slugify() {
	return /* @__PURE__ */ _overwrite((input) => slugify(input));
}
// @__NO_SIDE_EFFECTS__
function _array(Class, element, params) {
	return new Class({
		type: "array",
		element,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _refine(Class, fn, _params) {
	return new Class({
		type: "custom",
		check: "custom",
		fn,
		...normalizeParams(_params)
	});
}
// @__NO_SIDE_EFFECTS__
function _superRefine(fn, params) {
	const ch = /* @__PURE__ */ _check((payload) => {
		payload.addIssue = (issue$2) => {
			if (typeof issue$2 === "string") payload.issues.push(issue(issue$2, payload.value, ch._zod.def));
			else {
				const _issue = issue$2;
				if (_issue.fatal) _issue.continue = false;
				_issue.code ?? (_issue.code = "custom");
				if (!("input" in _issue)) _issue.input = payload.value;
				_issue.inst ?? (_issue.inst = ch);
				_issue.continue ?? (_issue.continue = !ch._zod.def.abort);
				payload.issues.push(issue(_issue));
			}
		};
		return fn(payload.value, payload);
	}, params);
	return ch;
}
// @__NO_SIDE_EFFECTS__
function _check(fn, params) {
	const ch = new $ZodCheck({
		check: "custom",
		...normalizeParams(params)
	});
	ch._zod.check = fn;
	return ch;
}
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/to-json-schema.js
function assignProps(target, ...sources) {
	for (const source of sources) for (const key of Reflect.ownKeys(source)) if (Object.prototype.propertyIsEnumerable.call(source, key)) assignProp(target, key, source[key]);
	return target;
}
function initializeContext(params) {
	let target = params?.target ?? "draft-2020-12";
	if (target === "draft-4") target = "draft-04";
	if (target === "draft-7") target = "draft-07";
	return {
		processors: params.processors ?? {},
		metadataRegistry: params?.metadata ?? globalRegistry,
		target,
		unrepresentable: params?.unrepresentable ?? "throw",
		override: params?.override ?? (() => {}),
		io: params?.io ?? "output",
		counter: 0,
		seen: /* @__PURE__ */ new Map(),
		sharedDefsExtractedFor: void 0,
		sharedEmitDoneFor: void 0,
		cycles: params?.cycles ?? "ref",
		reused: params?.reused ?? "inline",
		intersections: [],
		external: params?.external ?? void 0
	};
}
/**
* Applies the `unrepresentable` setting at a site that has no JSON Schema equivalent. Throws
* `message` unless the setting (or the handler's return value) says otherwise. Returns `true` if a
* custom JSON Schema was written into `json`, in which case the caller must not write its own.
*/
function handleUnrepresentable(schema, ctx, json, params, message) {
	const result = typeof ctx.unrepresentable === "function" ? ctx.unrepresentable({
		zodSchema: schema,
		path: params.path,
		message
	}) : ctx.unrepresentable;
	if (result === "any") return false;
	if (result === void 0 || result === "throw") throw new Error(message);
	Object.assign(json, result);
	return true;
}
function process(schema, ctx, _params = {
	path: [],
	schemaPath: []
}) {
	var _a;
	const def = schema._zod.def;
	const seen = ctx.seen.get(schema);
	if (seen) {
		seen.count++;
		if (_params.schemaPath.includes(schema)) seen.cycle = _params.path;
		return seen.schema;
	}
	const result = {
		schema: {},
		count: 1,
		cycle: void 0,
		path: _params.path
	};
	ctx.seen.set(schema, result);
	ctx.sharedDefsExtractedFor = void 0;
	ctx.sharedEmitDoneFor = void 0;
	const overrideSchema = schema._zod.toJSONSchema?.();
	if (overrideSchema) result.schema = overrideSchema;
	else {
		const params = {
			..._params,
			schemaPath: [..._params.schemaPath, schema],
			path: _params.path
		};
		if (schema._zod.processJSONSchema) schema._zod.processJSONSchema(ctx, result.schema, params);
		else {
			const _json = result.schema;
			const processor = ctx.processors[def.type];
			if (!processor) throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
			processor(schema, ctx, _json, params);
		}
		const parent = schema._zod.parent;
		if (parent) {
			if (!result.ref) result.ref = parent;
			process(parent, ctx, params);
			ctx.seen.get(parent).isParent = true;
		}
	}
	const meta = ctx.metadataRegistry.get(schema);
	if (meta) assignProps(result.schema, meta);
	if (ctx.io === "input" && isTransforming(schema)) {
		delete result.schema.examples;
		delete result.schema.default;
	}
	if (ctx.io === "input" && "_prefault" in result.schema) (_a = result.schema).default ?? (_a.default = result.schema._prefault);
	delete result.schema._prefault;
	return ctx.seen.get(schema).schema;
}
function encodeJSONPointerSegment(segment) {
	return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
function extractDefs(ctx, schema) {
	const root = ctx.seen.get(schema);
	if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
	if (ctx.external && ctx.sharedDefsExtractedFor === ctx.external) return;
	const idToSchema = /* @__PURE__ */ new Map();
	for (const entry of ctx.seen.entries()) {
		const id = ctx.metadataRegistry.get(entry[0])?.id;
		if (id) {
			const existing = idToSchema.get(id);
			if (existing && existing !== entry[0]) throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
			idToSchema.set(id, entry[0]);
		}
	}
	const makeURI = (entry) => {
		const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
		if (ctx.external) {
			const externalId = ctx.external.registry.get(entry[0])?.id;
			const uriGenerator = ctx.external.uri ?? ((id) => id);
			if (externalId) return { ref: uriGenerator(externalId) };
			const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
			entry[1].defId = id;
			return {
				defId: id,
				ref: `${uriGenerator("__shared")}#/${defsSegment}/${encodeJSONPointerSegment(id)}`
			};
		}
		const uriPrefix = `#`;
		const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
		if (entry[1] === root && !entry[1].schema.id) return { ref: uriPrefix };
		const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
		return {
			defId,
			ref: defUriPrefix + encodeJSONPointerSegment(defId)
		};
	};
	const extractToDef = (entry) => {
		if (entry[1].schema.$ref) return;
		const seen = entry[1];
		const { ref, defId } = makeURI(entry);
		seen.def = { ...seen.schema };
		if (defId) seen.defId = defId;
		const schema = seen.schema;
		for (const key in schema) delete schema[key];
		schema.$ref = ref;
	};
	if (ctx.cycles === "throw") for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (seen.cycle) throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
	}
	for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (schema === entry[0]) {
			extractToDef(entry);
			continue;
		}
		if (ctx.external) {
			const ext = ctx.external.registry.get(entry[0])?.id;
			if (schema !== entry[0] && ext) {
				extractToDef(entry);
				continue;
			}
		}
		if (ctx.metadataRegistry.get(entry[0])?.id) {
			extractToDef(entry);
			continue;
		}
		if (seen.cycle) {
			extractToDef(entry);
			continue;
		}
		if (seen.count > 1) {
			if (ctx.reused === "ref") {
				extractToDef(entry);
				continue;
			}
		}
	}
	if (ctx.external) ctx.sharedDefsExtractedFor = ctx.external;
}
/** Rewrites `anyOf: [{type: "a"}, {type: "b"}]` to `type: ["a", "b"]`, which every JSON Schema draft treats as equivalent and most consumers render far better for the nullable case. Only branches that are a bare type assertion qualify — anything carrying a constraint, `$ref`, `const` or metadata is left alone. Runs after `flattenRef`, so a branch an override decorated or `$defs` extraction turned into a `$ref` is no longer bare and correctly stays in `anyOf`. `oneOf` is excluded: `integer` and `number` overlap, so "exactly one" and "at least one" are not the same there. OpenAPI 3.0 is excluded: its `type` must be a single string. */
function compactTypeUnion(schema) {
	const options = schema.anyOf;
	if (!Array.isArray(options) || options.length === 0 || schema.type !== void 0) return;
	const types = [];
	for (const option of options) {
		if (!option || typeof option !== "object") return;
		compactTypeUnion(option);
		const keys = Object.keys(option);
		if (keys.length !== 1 || keys[0] !== "type") return;
		const type = option.type;
		for (const member of Array.isArray(type) ? type : [type]) {
			if (typeof member !== "string") return;
			if (!types.includes(member)) types.push(member);
		}
	}
	delete schema.anyOf;
	schema.type = types.length === 1 ? types[0] : types;
}
/** Keywords `foldIntersection` knows how to combine. Anything else — `$ref`, `patternProperties`,
* an annotation like `description` — makes a member unfoldable, so a constraint this does not
* understand leaves the `allOf` alone instead of being silently dropped or misattributed. */
const FOLDABLE_KEYS = /* @__PURE__ */ new Set([
	"type",
	"properties",
	"required",
	"additionalProperties"
]);
const UNION_KEYS = ["oneOf", "anyOf"];
/** A member's constraint on a key it does not declare itself. A `catchall` states one; `false`, an absent `additionalProperties`, and the empty schema a loose object emits state nothing. */
function undeclaredConstraint(member) {
	const extra = member.additionalProperties;
	if (extra === void 0 || extra === false || typeof extra !== "object" || extra === null) return null;
	return Object.keys(extra).length ? extra : null;
}
/** Combines object members into the single object they describe together, or returns `null` if any of them carries a keyword outside {@link FOLDABLE_KEYS}. */
function foldObjects(members) {
	const objects = [];
	for (const member of members) {
		if (typeof member !== "object" || member.type !== "object") return null;
		for (const key in member) if (!FOLDABLE_KEYS.has(key)) return null;
		objects.push(member);
	}
	const properties = {};
	const required = /* @__PURE__ */ new Set();
	for (const object of objects) {
		for (const key in object.properties) {
			if (Object.prototype.hasOwnProperty.call(properties, key)) continue;
			const parts = [];
			for (const other of objects) {
				const part = other.properties?.[key] ?? undeclaredConstraint(other);
				if (part === null || part === void 0) continue;
				if (!parts.some((seen) => JSON.stringify(seen) === JSON.stringify(part))) parts.push(part);
			}
			assignProp(properties, key, parts.length === 1 ? parts[0] : foldObjects(parts) ?? { allOf: parts });
		}
		for (const key of object.required ?? []) required.add(key);
	}
	const folded = {
		type: "object",
		properties
	};
	if (required.size) folded.required = [...required];
	if (objects.every((object) => object.additionalProperties === false)) folded.additionalProperties = false;
	else {
		const constraints = [];
		for (const object of objects) {
			const constraint = undeclaredConstraint(object);
			if (constraint && !constraints.some((seen) => JSON.stringify(seen) === JSON.stringify(constraint))) constraints.push(constraint);
		}
		if (constraints.length === 1) folded.additionalProperties = constraints[0];
		else if (constraints.length > 1) folded.additionalProperties = { allOf: constraints };
	}
	return folded;
}
/** `additionalProperties` in an `allOf` member sees only that member's own `properties`, so two
* closed object members reject each other's keys and the schema validates nothing. Zod's parser
* pools the key sets instead — `handleIntersectionResults` reports a key as unrecognized only when
* *every* side rejects it — so the emitted schema has to pool them too, and folding the members
* into one object is the encoding that says so on every target.
*
* This runs from `finalize`, after `extractDefs`, which is what keeps it clear of the `$ref`
* machinery: a member extracted into `$defs` is already a `$ref` by now and declines to fold, so it
* keeps its reference and its own closedness rather than being inlined as a stale copy. */
function foldIntersection(json) {
	const allOf = json.allOf;
	if (!Array.isArray(allOf) || allOf.length < 2) return;
	for (const key of FOLDABLE_KEYS) if (key in json) return;
	const unions = allOf.filter((m) => UNION_KEYS.some((k) => Array.isArray(m[k])));
	let folded = null;
	if (!unions.length) folded = foldObjects(allOf);
	else {
		const union = unions[0];
		const keyword = UNION_KEYS.find((k) => Array.isArray(union[k]));
		if (Object.keys(union).length !== 1) return;
		const rest = allOf.filter((m) => m !== union);
		const branches = union[keyword].map((branch) => foldObjects([...rest, branch]));
		if (branches.some((b) => !b)) return;
		folded = { [keyword]: branches };
	}
	if (!folded) return;
	delete json.allOf;
	assignProps(json, folded);
}
function finalize(ctx, schema) {
	const root = ctx.seen.get(schema);
	if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
	const flattenRef = (zodSchema) => {
		const seen = ctx.seen.get(zodSchema);
		if (seen.ref === null) return;
		const schema = seen.def ?? seen.schema;
		const _cached = { ...schema };
		const ref = seen.ref;
		seen.ref = null;
		if (ref) {
			flattenRef(ref);
			const refSeen = ctx.seen.get(ref);
			const refSchema = refSeen.schema;
			if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
				schema.allOf = schema.allOf ?? [];
				schema.allOf.push(refSchema);
			} else assignProps(schema, refSchema);
			assignProps(schema, _cached);
			if (zodSchema._zod.parent === ref) for (const key in schema) {
				if (key === "$ref" || key === "allOf") continue;
				if (!(key in _cached)) delete schema[key];
			}
			if (refSchema.$ref && refSeen.def) for (const key in schema) {
				if (key === "$ref" || key === "allOf") continue;
				if (key in refSeen.def && JSON.stringify(schema[key]) === JSON.stringify(refSeen.def[key])) delete schema[key];
			}
		}
		const parent = zodSchema._zod.parent;
		if (parent && parent !== ref) {
			flattenRef(parent);
			const parentSeen = ctx.seen.get(parent);
			if (parentSeen?.schema.$ref) {
				schema.$ref = parentSeen.schema.$ref;
				if (parentSeen.def) for (const key in schema) {
					if (key === "$ref" || key === "allOf") continue;
					if (key in parentSeen.def && JSON.stringify(schema[key]) === JSON.stringify(parentSeen.def[key])) delete schema[key];
				}
			}
		}
		ctx.override({
			zodSchema,
			jsonSchema: schema,
			path: seen.path ?? []
		});
	};
	if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
		for (const entry of [...ctx.seen.entries()].reverse()) flattenRef(entry[0]);
		if (ctx.target !== "openapi-3.0") for (const entry of ctx.seen.entries()) compactTypeUnion(entry[1].def ?? entry[1].schema);
		if (ctx.intersections.length) {
			const carriers = /* @__PURE__ */ new Map();
			for (const seen of ctx.seen.values()) for (const json of [seen.schema, seen.def]) {
				const allOf = json?.allOf;
				if (!Array.isArray(allOf)) continue;
				const existing = carriers.get(allOf);
				if (existing) existing.push(json);
				else carriers.set(allOf, [json]);
			}
			for (const allOf of ctx.intersections) for (const json of carriers.get(allOf) ?? []) foldIntersection(json);
		}
	}
	const result = {};
	if (ctx.target === "draft-2020-12") result.$schema = "https://json-schema.org/draft/2020-12/schema";
	else if (ctx.target === "draft-07") result.$schema = "http://json-schema.org/draft-07/schema#";
	else if (ctx.target === "draft-04") result.$schema = "http://json-schema.org/draft-04/schema#";
	else if (ctx.target === "openapi-3.0") {}
	if (ctx.external?.uri) {
		const id = ctx.external.registry.get(schema)?.id;
		if (!id) throw new Error("Schema is missing an `id` property");
		result.$id = ctx.external.uri(id);
	}
	assignProps(result, root.defId ? root.schema : root.def ?? root.schema);
	const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
	if (rootMetaId !== void 0 && result.id === rootMetaId) delete result.id;
	const defs = ctx.external?.defs ?? {};
	if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (seen.def && seen.defId) {
			if (seen.def.id === seen.defId) delete seen.def.id;
			assignProp(defs, seen.defId, seen.def);
		}
	}
	if (ctx.external) ctx.sharedEmitDoneFor = ctx.external;
	if (ctx.external) {} else if (Object.keys(defs).length > 0) {
		if (ctx.target === "draft-2020-12") result.$defs = defs;
		else result.definitions = defs;
	}
	try {
		const finalized = JSON.parse(JSON.stringify(result));
		Object.defineProperty(finalized, "~standard", {
			value: {
				...schema["~standard"],
				jsonSchema: {
					input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
					output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
				}
			},
			enumerable: false,
			writable: false
		});
		return finalized;
	} catch (_err) {
		throw new Error("Error converting schema to JSON.");
	}
}
function isTransforming(_schema, _ctx) {
	const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
	if (ctx.seen.has(_schema)) return false;
	ctx.seen.add(_schema);
	const def = _schema._zod.def;
	if (def.type === "transform") return true;
	if (def.type === "array") return isTransforming(def.element, ctx);
	if (def.type === "set") return isTransforming(def.valueType, ctx);
	if (def.type === "lazy") return isTransforming(def.getter(), ctx);
	if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault" || def.type === "catch") return isTransforming(def.innerType, ctx);
	if (def.type === "intersection") return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
	if (def.type === "record" || def.type === "map") return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
	if (def.type === "pipe") {
		if (_schema._zod.traits.has("$ZodCodec")) return true;
		return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
	}
	if (def.type === "object") {
		for (const key in def.shape) if (isTransforming(def.shape[key], ctx)) return true;
		return false;
	}
	if (def.type === "union") {
		for (const option of def.options) if (isTransforming(option, ctx)) return true;
		return false;
	}
	if (def.type === "tuple") {
		for (const item of def.items) if (isTransforming(item, ctx)) return true;
		if (def.rest && isTransforming(def.rest, ctx)) return true;
		return false;
	}
	return false;
}
/**
* Creates a toJSONSchema method for a schema instance.
* This encapsulates the logic of initializing context, processing, extracting defs, and finalizing.
*/
const createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
	const ctx = initializeContext({
		...params,
		processors
	});
	process(schema, ctx);
	extractDefs(ctx, schema);
	return finalize(ctx, schema);
};
const createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
	const { libraryOptions, target } = params ?? {};
	const ctx = initializeContext({
		...libraryOptions ?? {},
		target,
		io,
		processors
	});
	process(schema, ctx);
	extractDefs(ctx, schema);
	return finalize(ctx, schema);
};
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/core/json-schema-processors.js
const formatMap = {
	guid: "uuid",
	url: "uri",
	datetime: "date-time",
	json_string: "json-string",
	regex: ""
};
const stringProcessor = (schema, ctx, _json, _params) => {
	const json = _json;
	json.type = "string";
	const { minimum, maximum, format, patterns, contentEncoding, laxFormat } = schema._zod.bag;
	if (typeof minimum === "number") json.minLength = minimum;
	if (typeof maximum === "number") json.maxLength = maximum;
	if (format) {
		json.format = formatMap[format] ?? format;
		if (json.format === "") delete json.format;
		if (format === "time" || laxFormat) delete json.format;
	}
	if (contentEncoding) json.contentEncoding = contentEncoding;
	if (patterns && patterns.size > 0) {
		const regexes = [...patterns];
		if (regexes.length === 1) json.pattern = regexes[0].source;
		else if (regexes.length > 1) json.allOf = [...regexes.map((regex) => ({
			...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
			pattern: regex.source
		}))];
	}
};
const numberProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const { minimum, maximum, format, multipleOf, exclusiveMaximum, exclusiveMinimum } = schema._zod.bag;
	if (typeof format === "string" && format.includes("int")) json.type = "integer";
	else json.type = "number";
	const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
	const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
	const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
	if (exMin) {
		if (legacy) {
			json.minimum = exclusiveMinimum;
			json.exclusiveMinimum = true;
		} else json.exclusiveMinimum = exclusiveMinimum;
	} else if (typeof minimum === "number") json.minimum = minimum;
	if (exMax) {
		if (legacy) {
			json.maximum = exclusiveMaximum;
			json.exclusiveMaximum = true;
		} else json.exclusiveMaximum = exclusiveMaximum;
	} else if (typeof maximum === "number") json.maximum = maximum;
	if (typeof multipleOf === "number") {
		if (Number.isFinite(multipleOf) && multipleOf !== 0) json.multipleOf = Math.abs(multipleOf);
		else handleUnrepresentable(schema, ctx, json, params, `A multipleOf divisor of ${multipleOf} cannot be represented in JSON Schema`);
	}
};
const booleanProcessor = (_schema, _ctx, json, _params) => {
	json.type = "boolean";
};
const undefinedProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Undefined cannot be represented in JSON Schema");
};
const voidProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Void cannot be represented in JSON Schema");
};
const neverProcessor = (_schema, _ctx, json, _params) => {
	json.not = {};
};
const enumProcessor = (schema, _ctx, json, _params) => {
	const def = schema._zod.def;
	const values = getEnumValues(def.entries);
	if (values.length === 0) {
		json.not = {};
		return;
	}
	if (values.every((v) => typeof v === "number")) json.type = "number";
	if (values.every((v) => typeof v === "string")) json.type = "string";
	json.enum = values;
};
const literalProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	if (def.values.length === 0) {
		json.not = {};
		return;
	}
	const vals = [];
	for (const val of def.values) if (val === void 0) {
		if (handleUnrepresentable(schema, ctx, json, params, "Literal `undefined` cannot be represented in JSON Schema")) return;
	} else if (typeof val === "bigint") {
		if (handleUnrepresentable(schema, ctx, json, params, "BigInt literals cannot be represented in JSON Schema")) return;
		vals.push(Number(val));
	} else vals.push(val);
	if (vals.length === 0) {} else if (vals.length === 1) {
		const val = vals[0];
		json.type = val === null ? "null" : typeof val;
		if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") json.enum = [val];
		else json.const = val;
	} else {
		if (vals.every((v) => typeof v === "number")) json.type = "number";
		if (vals.every((v) => typeof v === "string")) json.type = "string";
		if (vals.every((v) => typeof v === "boolean")) json.type = "boolean";
		if (vals.every((v) => v === null)) json.type = "null";
		json.enum = vals;
	}
};
const customProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Custom types cannot be represented in JSON Schema");
};
const transformProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Transforms cannot be represented in JSON Schema");
};
const arrayProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	const { minimum, maximum } = schema._zod.bag;
	if (typeof minimum === "number") json.minItems = minimum;
	if (typeof maximum === "number") json.maxItems = maximum;
	json.type = "array";
	json.items = process(def.element, ctx, {
		...params,
		path: [...params.path, "items"]
	});
};
function inputOptin(schema) {
	const def = schema._zod.def;
	if (def.type === "pipe" && def.in._zod.traits.has("$ZodTransform")) return inputOptin(def.out);
	if (def.type === "catch") return inputOptin(def.innerType);
	return schema._zod.optin;
}
const objectProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	const shape = def.shape;
	if (Object.getOwnPropertySymbols(shape).length && handleUnrepresentable(schema, ctx, json, params, "Symbol keys cannot be represented in JSON Schema")) return;
	json.type = "object";
	json.properties = {};
	for (const key in shape) assignProp(json.properties, key, process(shape[key], ctx, {
		...params,
		path: [
			...params.path,
			"properties",
			key
		]
	}));
	const allKeys = new Set(Object.keys(shape));
	const requiredKeys = new Set([...allKeys].filter((key) => {
		const field = def.shape[key];
		if (ctx.io === "input") return inputOptin(field) === void 0;
		else return field._zod.optout === void 0;
	}));
	if (requiredKeys.size > 0) json.required = Array.from(requiredKeys);
	if (def.catchall?._zod.def.type === "never") json.additionalProperties = false;
	else if (!def.catchall) {
		if (ctx.io === "output") json.additionalProperties = false;
	} else if (def.catchall) json.additionalProperties = process(def.catchall, ctx, {
		...params,
		path: [...params.path, "additionalProperties"]
	});
};
const unionProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const isExclusive = def.inclusive === false;
	const options = def.options.map((x, i) => process(x, ctx, {
		...params,
		path: [
			...params.path,
			isExclusive ? "oneOf" : "anyOf",
			i
		]
	}));
	if (isExclusive) json.oneOf = options;
	else json.anyOf = options;
};
const intersectionProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const a = process(def.left, ctx, {
		...params,
		path: [
			...params.path,
			"allOf",
			0
		]
	});
	const b = process(def.right, ctx, {
		...params,
		path: [
			...params.path,
			"allOf",
			1
		]
	});
	const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
	const allOf = [...isSimpleIntersection(a) ? a.allOf : [a], ...isSimpleIntersection(b) ? b.allOf : [b]];
	json.allOf = allOf;
	ctx.intersections.push(allOf);
};
const recordProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	json.type = "object";
	const keyType = def.keyType;
	const patterns = keyType._zod.bag?.patterns;
	if (def.mode === "loose" && patterns && patterns.size > 0) {
		const valueSchema = process(def.valueType, ctx, {
			...params,
			path: [
				...params.path,
				"patternProperties",
				"*"
			]
		});
		json.patternProperties = {};
		for (const pattern of patterns) assignProp(json.patternProperties, pattern.source, valueSchema);
	} else {
		if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") json.propertyNames = process(def.keyType, ctx, {
			...params,
			path: [...params.path, "propertyNames"]
		});
		json.additionalProperties = process(def.valueType, ctx, {
			...params,
			path: [...params.path, "additionalProperties"]
		});
	}
	const keyValues = keyType._zod.values;
	const omittableOnInput = ctx.io === "input" && inputOptin(def.valueType) !== void 0;
	if (keyValues && !def.partial && !omittableOnInput) {
		const validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
		if (validKeyValues.length > 0) json.required = validKeyValues;
	}
};
const nullableProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const inner = process(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	if (ctx.target === "openapi-3.0") {
		seen.ref = def.innerType;
		json.nullable = true;
	} else json.anyOf = [inner, { type: "null" }];
};
const nonoptionalProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	process(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
/** Round-trips a default value through JSON so the emitted schema is guaranteed to be valid JSON.
* A BigInt has no reliable encoding, so it goes through `unrepresentable` like any other
* unrepresentable value. Returns a sentinel when the caller must not write a default of its own. */
const UNREPRESENTABLE_DEFAULT = Symbol();
function serializeDefaultValue(value, schema, ctx, json, params) {
	let unrepresentable = false;
	const serialized = JSON.stringify(value, (_, val) => {
		if (typeof val !== "bigint") return val;
		unrepresentable = true;
		return null;
	});
	if (!unrepresentable) return JSON.parse(serialized);
	handleUnrepresentable(schema, ctx, json, params, "BigInt defaults cannot be represented in JSON Schema");
	return UNREPRESENTABLE_DEFAULT;
}
const defaultProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	process(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
	if (value !== UNREPRESENTABLE_DEFAULT) json.default = value;
};
const prefaultProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	process(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	if (ctx.io !== "input") return;
	const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
	if (value !== UNREPRESENTABLE_DEFAULT) json._prefault = value;
};
const catchProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	process(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	let catchValue;
	try {
		catchValue = def.catchValue(void 0);
	} catch {
		handleUnrepresentable(schema, ctx, json, params, "Dynamic catch values are not supported in JSON Schema");
		return;
	}
	json.default = catchValue;
};
const pipeProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	const inIsTransform = def.in._zod.traits.has("$ZodTransform");
	const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
	process(innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = innerType;
};
const readonlyProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	process(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	json.readOnly = true;
};
const optionalProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	process(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/classic/errors.js
const _installedErrorProtos = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
function _lazyMethod(proto, key, make) {
	Object.defineProperty(proto, key, {
		configurable: true,
		enumerable: false,
		get() {
			const value = make(this);
			Object.defineProperty(this, key, {
				value,
				configurable: true,
				writable: true
			});
			return value;
		},
		set(value) {
			Object.defineProperty(this, key, {
				value,
				configurable: true,
				writable: true
			});
		}
	});
}
const initializer = (inst, issues) => {
	$ZodError.init(inst, issues);
	inst.name = "ZodError";
	const proto = Object.getPrototypeOf(inst);
	if (_installedErrorProtos.has(proto)) return;
	_installedErrorProtos.add(proto);
	_lazyMethod(proto, "format", (self) => (mapper) => formatError(self, mapper));
	_lazyMethod(proto, "flatten", (self) => (mapper) => flattenError(self, mapper));
	_lazyMethod(proto, "addIssue", (self) => (issue) => {
		self.issues.push(issue);
		self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
	});
	_lazyMethod(proto, "addIssues", (self) => (issues) => {
		self.issues.push(...issues);
		self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
	});
	Object.defineProperty(proto, "isEmpty", {
		configurable: true,
		enumerable: false,
		get() {
			return this.issues.length === 0;
		}
	});
};
const ZodRealError = /*@__PURE__*/ $constructor("ZodError", initializer, void 0, { Parent: Error });
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/classic/parse.js
const parse = /* @__PURE__ */ _parse(ZodRealError);
const parseAsync = /* @__PURE__ */ _parseAsync(ZodRealError);
const safeParse = /* @__PURE__ */ _safeParse(ZodRealError);
const safeParseAsync = /* @__PURE__ */ _safeParseAsync(ZodRealError);
const encode = /* @__PURE__ */ _encode(ZodRealError);
const decode = /* @__PURE__ */ _decode(ZodRealError);
const encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
const decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
const safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
const safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
const safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
const safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);
//#endregion
//#region node_modules/.pnpm/zod@4.5.2/node_modules/zod/v4/classic/schemas.js
function _ensureDefaultLocale() {
	if (!globalConfig.localeError) config(en_default());
}
function _ensureDefaultMemoizer() {
	if (!globalConfig.memoizer) config({ memoizer: memoizer() });
}
const ZodType = /*@__PURE__*/ $constructor("ZodType", (inst, def) => {
	_ensureDefaultLocale();
	$ZodType.init(inst, def);
	inst.def = def;
	inst.type = def.type;
	return inst;
}, {
	check(...chks) {
		const def = this.def;
		return this.clone(mergeDefs(def, { checks: [...def.checks ?? [], ...chks.map((ch) => typeof ch === "function" ? { _zod: {
			check: ch,
			def: { check: "custom" },
			onattach: []
		} } : ch)] }), { parent: true });
	},
	with(...chks) {
		return this.check(...chks);
	},
	clone(def, params) {
		return clone(this, def, params);
	},
	brand() {
		return this;
	},
	register(reg, meta) {
		reg.add(this, meta);
		return this;
	},
	refine(check, params) {
		return this.check(refine(check, params));
	},
	superRefine(refinement, params) {
		return this.check(superRefine(refinement, params));
	},
	overwrite(fn) {
		return this.check(/* @__PURE__ */ _overwrite(fn));
	},
	optional() {
		return optional(this);
	},
	exactOptional() {
		return exactOptional(this);
	},
	nullable() {
		return nullable(this);
	},
	nullish() {
		return optional(nullable(this));
	},
	nonoptional(params) {
		return nonoptional(this, params);
	},
	array() {
		return array(this);
	},
	or(arg) {
		return union([this, arg]);
	},
	and(arg) {
		return intersection(this, arg);
	},
	transform(tx) {
		return pipe(this, transform(tx));
	},
	default(d) {
		return _default(this, d);
	},
	prefault(d) {
		return prefault(this, d);
	},
	catch(params) {
		return _catch(this, params);
	},
	pipe(target) {
		return pipe(this, target);
	},
	readonly() {
		return readonly(this);
	},
	describe(description) {
		const cl = this.clone();
		globalRegistry.add(cl, { description });
		return cl;
	},
	meta(...args) {
		if (args.length === 0) return globalRegistry.get(this);
		const cl = this.clone();
		globalRegistry.add(cl, args[0]);
		return cl;
	},
	isOptional() {
		return this.safeParse(void 0).success;
	},
	isNullable() {
		return this.safeParse(null).success;
	},
	apply(fn, ...args) {
		return args.length === 0 ? fn(this) : fn(this, ...args);
	},
	get "~standard"() {
		return hide(this, "~standard", {
			...standardProps(this),
			jsonSchema: {
				input: createStandardJSONSchemaMethod(this, "input"),
				output: createStandardJSONSchemaMethod(this, "output")
			}
		});
	},
	set "~standard"(value) {
		own(this, "~standard", value);
	},
	parse: function _parse(data, params) {
		return parse(this, data, params, { callee: _parse });
	},
	parseAsync: async function _parseAsync(data, params) {
		return await parseAsync(this, data, params, { callee: _parseAsync });
	},
	safeParse(data, params) {
		return safeParse(this, data, params);
	},
	async safeParseAsync(data, params) {
		return safeParseAsync(this, data, params);
	},
	get spa() {
		return this?.safeParseAsync;
	},
	set spa(value) {
		own(this, "spa", value);
	},
	encode: function _encode(data, params) {
		return encode(this, data, params, { callee: _encode });
	},
	decode: function _decode(data, params) {
		return decode(this, data, params, { callee: _decode });
	},
	encodeAsync: async function _encodeAsync(data, params) {
		return await encodeAsync(this, data, params, { callee: _encodeAsync });
	},
	decodeAsync: async function _decodeAsync(data, params) {
		return await decodeAsync(this, data, params, { callee: _decodeAsync });
	},
	safeEncode(data, params) {
		return safeEncode(this, data, params);
	},
	safeDecode(data, params) {
		return safeDecode(this, data, params);
	},
	async safeEncodeAsync(data, params) {
		return safeEncodeAsync(this, data, params);
	},
	async safeDecodeAsync(data, params) {
		return safeDecodeAsync(this, data, params);
	},
	toJSONSchema(params) {
		return createToJSONSchemaMethod(this, {})(params);
	},
	get description() {
		return globalRegistry.get(this)?.description;
	},
	get _def() {
		return this._zod.def;
	}
});
/** @internal */
const _ZodString = /*@__PURE__*/ $constructor("_ZodString", (inst, def) => {
	$ZodString.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
	const bag = inst._zod.bag;
	inst.format = bag.format ?? null;
	inst.minLength = bag.minimum ?? null;
	inst.maxLength = bag.maximum ?? null;
}, {
	regex(...args) {
		return this.check(/* @__PURE__ */ _regex(...args));
	},
	includes(...args) {
		return this.check(/* @__PURE__ */ _includes(...args));
	},
	startsWith(...args) {
		return this.check(/* @__PURE__ */ _startsWith(...args));
	},
	endsWith(...args) {
		return this.check(/* @__PURE__ */ _endsWith(...args));
	},
	min(...args) {
		return this.check(/* @__PURE__ */ _minLength(...args));
	},
	max(...args) {
		return this.check(/* @__PURE__ */ _maxLength(...args));
	},
	length(...args) {
		return this.check(/* @__PURE__ */ _length(...args));
	},
	nonempty(...args) {
		return this.check(/* @__PURE__ */ _minLength(1, ...args));
	},
	lowercase(params) {
		return this.check(/* @__PURE__ */ _lowercase(params));
	},
	uppercase(params) {
		return this.check(/* @__PURE__ */ _uppercase(params));
	},
	trim() {
		return this.check(/* @__PURE__ */ _trim());
	},
	normalize(...args) {
		return this.check(/* @__PURE__ */ _normalize(...args));
	},
	toLowerCase() {
		return this.check(/* @__PURE__ */ _toLowerCase());
	},
	toUpperCase() {
		return this.check(/* @__PURE__ */ _toUpperCase());
	},
	slugify() {
		return this.check(/* @__PURE__ */ _slugify());
	}
});
const ZodString = /*@__PURE__*/ $constructor("ZodString", (inst, def) => {
	$ZodString.init(inst, def);
	_ZodString.init(inst, def);
}, {
	email(params) {
		return this.check(/* @__PURE__ */ _email(ZodEmail, params));
	},
	url(params) {
		return this.check(/* @__PURE__ */ _url(ZodURL, params));
	},
	jwt(params) {
		return this.check(/* @__PURE__ */ _jwt(ZodJWT, params));
	},
	emoji(params) {
		return this.check(/* @__PURE__ */ _emoji(ZodEmoji, params));
	},
	guid(params) {
		return this.check(/* @__PURE__ */ _guid(ZodGUID, params));
	},
	uuid(params) {
		return this.check(/* @__PURE__ */ _uuid(ZodUUID, params));
	},
	uuidv4(params) {
		return this.check(/* @__PURE__ */ _uuidv4(ZodUUID, params));
	},
	uuidv6(params) {
		return this.check(/* @__PURE__ */ _uuidv6(ZodUUID, params));
	},
	uuidv7(params) {
		return this.check(/* @__PURE__ */ _uuidv7(ZodUUID, params));
	},
	nanoid(params) {
		return this.check(/* @__PURE__ */ _nanoid(ZodNanoID, params));
	},
	cuid(params) {
		return this.check(/* @__PURE__ */ _cuid(ZodCUID, params));
	},
	cuid2(params) {
		return this.check(/* @__PURE__ */ _cuid2(ZodCUID2, params));
	},
	ulid(params) {
		return this.check(/* @__PURE__ */ _ulid(ZodULID, params));
	},
	base64(params) {
		return this.check(/* @__PURE__ */ _base64(ZodBase64, params));
	},
	base64url(params) {
		return this.check(/* @__PURE__ */ _base64url(ZodBase64URL, params));
	},
	xid(params) {
		return this.check(/* @__PURE__ */ _xid(ZodXID, params));
	},
	ksuid(params) {
		return this.check(/* @__PURE__ */ _ksuid(ZodKSUID, params));
	},
	ipv4(params) {
		return this.check(/* @__PURE__ */ _ipv4(ZodIPv4, params));
	},
	ipv6(params) {
		return this.check(/* @__PURE__ */ _ipv6(ZodIPv6, params));
	},
	cidrv4(params) {
		return this.check(/* @__PURE__ */ _cidrv4(ZodCIDRv4, params));
	},
	cidrv6(params) {
		return this.check(/* @__PURE__ */ _cidrv6(ZodCIDRv6, params));
	},
	e164(params) {
		return this.check(/* @__PURE__ */ _e164(ZodE164, params));
	},
	datetime(params) {
		return this.check(/* @__PURE__ */ _isoDateTime(ZodISODateTime, params));
	},
	date(params) {
		return this.check(/* @__PURE__ */ _isoDate(ZodISODate, params));
	},
	time(params) {
		return this.check(/* @__PURE__ */ _isoTime(ZodISOTime, params));
	},
	duration(params) {
		return this.check(/* @__PURE__ */ _isoDuration(ZodISODuration, params));
	}
});
function string(params) {
	return /* @__PURE__ */ _string(ZodString, params);
}
const ZodStringFormat = /*@__PURE__*/ $constructor("ZodStringFormat", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	_ZodString.init(inst, def);
});
const ZodISODateTime = /*@__PURE__*/ $constructor("ZodISODateTime", (inst, def) => {
	$ZodISODateTime.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodISODate = /*@__PURE__*/ $constructor("ZodISODate", (inst, def) => {
	$ZodISODate.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodISOTime = /*@__PURE__*/ $constructor("ZodISOTime", (inst, def) => {
	$ZodISOTime.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodISODuration = /*@__PURE__*/ $constructor("ZodISODuration", (inst, def) => {
	$ZodISODuration.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodEmail = /*@__PURE__*/ $constructor("ZodEmail", (inst, def) => {
	$ZodEmail.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodGUID = /*@__PURE__*/ $constructor("ZodGUID", (inst, def) => {
	$ZodGUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodUUID = /*@__PURE__*/ $constructor("ZodUUID", (inst, def) => {
	$ZodUUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodURL = /*@__PURE__*/ $constructor("ZodURL", (inst, def) => {
	$ZodURL.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodEmoji = /*@__PURE__*/ $constructor("ZodEmoji", (inst, def) => {
	$ZodEmoji.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodNanoID = /*@__PURE__*/ $constructor("ZodNanoID", (inst, def) => {
	$ZodNanoID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link ZodCUID2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const ZodCUID = /*@__PURE__*/ $constructor("ZodCUID", (inst, def) => {
	$ZodCUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodCUID2 = /*@__PURE__*/ $constructor("ZodCUID2", (inst, def) => {
	$ZodCUID2.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodULID = /*@__PURE__*/ $constructor("ZodULID", (inst, def) => {
	$ZodULID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodXID = /*@__PURE__*/ $constructor("ZodXID", (inst, def) => {
	$ZodXID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodKSUID = /*@__PURE__*/ $constructor("ZodKSUID", (inst, def) => {
	$ZodKSUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodIPv4 = /*@__PURE__*/ $constructor("ZodIPv4", (inst, def) => {
	$ZodIPv4.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodIPv6 = /*@__PURE__*/ $constructor("ZodIPv6", (inst, def) => {
	$ZodIPv6.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodCIDRv4 = /*@__PURE__*/ $constructor("ZodCIDRv4", (inst, def) => {
	$ZodCIDRv4.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodCIDRv6 = /*@__PURE__*/ $constructor("ZodCIDRv6", (inst, def) => {
	$ZodCIDRv6.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodBase64 = /*@__PURE__*/ $constructor("ZodBase64", (inst, def) => {
	$ZodBase64.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodBase64URL = /*@__PURE__*/ $constructor("ZodBase64URL", (inst, def) => {
	$ZodBase64URL.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodE164 = /*@__PURE__*/ $constructor("ZodE164", (inst, def) => {
	$ZodE164.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodJWT = /*@__PURE__*/ $constructor("ZodJWT", (inst, def) => {
	$ZodJWT.init(inst, def);
	ZodStringFormat.init(inst, def);
});
const ZodNumber = /*@__PURE__*/ $constructor("ZodNumber", (inst, def) => {
	$ZodNumber.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
	const bag = inst._zod.bag;
	inst.minValue = Math.max(bag.minimum ?? Number.NEGATIVE_INFINITY, bag.exclusiveMinimum ?? Number.NEGATIVE_INFINITY) ?? null;
	inst.maxValue = Math.min(bag.maximum ?? Number.POSITIVE_INFINITY, bag.exclusiveMaximum ?? Number.POSITIVE_INFINITY) ?? null;
	inst.isInt = (bag.format ?? "").includes("int") || Number.isSafeInteger(bag.multipleOf ?? .5);
	inst.isFinite = true;
	inst.format = bag.format ?? null;
}, {
	gt(value, params) {
		return this.check(/* @__PURE__ */ _gt(value, params));
	},
	gte(value, params) {
		return this.check(/* @__PURE__ */ _gte(value, params));
	},
	min(value, params) {
		return this.check(/* @__PURE__ */ _gte(value, params));
	},
	lt(value, params) {
		return this.check(/* @__PURE__ */ _lt(value, params));
	},
	lte(value, params) {
		return this.check(/* @__PURE__ */ _lte(value, params));
	},
	max(value, params) {
		return this.check(/* @__PURE__ */ _lte(value, params));
	},
	int(params) {
		return this.check(int(params));
	},
	safe(params) {
		return this.check(int(params));
	},
	positive(params) {
		return this.check(/* @__PURE__ */ _gt(0, params));
	},
	nonnegative(params) {
		return this.check(/* @__PURE__ */ _gte(0, params));
	},
	negative(params) {
		return this.check(/* @__PURE__ */ _lt(0, params));
	},
	nonpositive(params) {
		return this.check(/* @__PURE__ */ _lte(0, params));
	},
	multipleOf(value, params) {
		return this.check(/* @__PURE__ */ _multipleOf(value, params));
	},
	step(value, params) {
		return this.check(/* @__PURE__ */ _multipleOf(value, params));
	},
	finite() {
		return this;
	}
});
function number(params) {
	return /* @__PURE__ */ _number(ZodNumber, params);
}
const ZodNumberFormat = /*@__PURE__*/ $constructor("ZodNumberFormat", (inst, def) => {
	$ZodNumberFormat.init(inst, def);
	ZodNumber.init(inst, def);
});
function int(params) {
	return /* @__PURE__ */ _int(ZodNumberFormat, params);
}
const ZodBoolean = /*@__PURE__*/ $constructor("ZodBoolean", (inst, def) => {
	$ZodBoolean.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
});
function boolean(params) {
	return /* @__PURE__ */ _boolean(ZodBoolean, params);
}
const ZodUndefined = /*@__PURE__*/ $constructor("ZodUndefined", (inst, def) => {
	$ZodUndefined.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => undefinedProcessor(inst, ctx, json, params);
});
function _undefined(params) {
	return /* @__PURE__ */ _undefined$1(ZodUndefined, params);
}
const ZodUnknown = /*@__PURE__*/ $constructor("ZodUnknown", (inst, def) => {
	$ZodUnknown.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => void 0;
});
function unknown() {
	return /* @__PURE__ */ _unknown(ZodUnknown);
}
const ZodNever = /*@__PURE__*/ $constructor("ZodNever", (inst, def) => {
	$ZodNever.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
	return /* @__PURE__ */ _never(ZodNever, params);
}
const ZodVoid = /*@__PURE__*/ $constructor("ZodVoid", (inst, def) => {
	$ZodVoid.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => voidProcessor(inst, ctx, json, params);
});
function _void(params) {
	return /* @__PURE__ */ _void$1(ZodVoid, params);
}
const ZodArray = /*@__PURE__*/ $constructor("ZodArray", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodArray.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
	inst.element = def.element;
}, {
	min(n, params) {
		return this.check(/* @__PURE__ */ _minLength(n, params));
	},
	nonempty(params) {
		return this.check(/* @__PURE__ */ _minLength(1, params));
	},
	max(n, params) {
		return this.check(/* @__PURE__ */ _maxLength(n, params));
	},
	length(n, params) {
		return this.check(/* @__PURE__ */ _length(n, params));
	},
	unwrap() {
		return this.element;
	}
});
function array(element, params) {
	return /* @__PURE__ */ _array(ZodArray, element, params);
}
const ZodObject = /*@__PURE__*/ $constructor("ZodObject", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodObjectJIT.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
	installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
}, {
	keyof() {
		return _enum(Object.keys(this._zod.def.shape));
	},
	catchall(catchall) {
		return this.clone({
			...this._zod.def,
			catchall
		});
	},
	passthrough() {
		return this.clone({
			...this._zod.def,
			catchall: unknown()
		});
	},
	loose() {
		return this.clone({
			...this._zod.def,
			catchall: unknown()
		});
	},
	strict() {
		return this.clone({
			...this._zod.def,
			catchall: never()
		});
	},
	strip() {
		return this.clone({
			...this._zod.def,
			catchall: void 0
		});
	},
	extend(incoming) {
		return extend(this, incoming);
	},
	safeExtend(incoming) {
		return safeExtend(this, incoming);
	},
	merge(other) {
		return merge(this, other);
	},
	pick(mask) {
		return pick(this, mask);
	},
	omit(mask) {
		return omit(this, mask);
	},
	partial(...args) {
		return partial(ZodOptional, this, args[0]);
	},
	exactPartial(...args) {
		return partial(ZodExactOptional, this, args[0], "exactPartial");
	},
	required(...args) {
		return required(ZodNonOptional, this, args[0]);
	}
});
function object$1(shape, params) {
	const def = {
		type: "object",
		shape: shape ?? {},
		...normalizeParams(params)
	};
	return new ZodObject(def);
}
const ZodUnion = /*@__PURE__*/ $constructor("ZodUnion", (inst, def) => {
	$ZodUnion.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
	inst.options = def.options;
});
function union(options, params) {
	return new ZodUnion({
		type: "union",
		options,
		...normalizeParams(params)
	});
}
const ZodIntersection = /*@__PURE__*/ $constructor("ZodIntersection", (inst, def) => {
	$ZodIntersection.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
	return new ZodIntersection({
		type: "intersection",
		left,
		right
	});
}
const ZodRecord = /*@__PURE__*/ $constructor("ZodRecord", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodRecord.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => recordProcessor(inst, ctx, json, params);
	inst.keyType = def.keyType;
	inst.valueType = def.valueType;
});
function record(keyType, valueType, params) {
	if (!valueType || !valueType._zod) return new ZodRecord({
		type: "record",
		keyType: string(),
		valueType: keyType,
		...normalizeParams(valueType)
	});
	return new ZodRecord({
		type: "record",
		keyType,
		valueType,
		...normalizeParams(params)
	});
}
const ZodEnum = /*@__PURE__*/ $constructor("ZodEnum", (inst, def) => {
	$ZodEnum.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
	inst.enum = def.entries;
	inst.options = Object.values(def.entries);
	const keys = new Set(Object.keys(def.entries));
	inst.extract = (values, params) => {
		const newEntries = {};
		for (const value of values) if (keys.has(value)) newEntries[value] = def.entries[value];
		else throw new Error(`Key ${value} not found in enum`);
		return new ZodEnum({
			...def,
			checks: [],
			...normalizeParams(params),
			entries: newEntries
		});
	};
	inst.exclude = (values, params) => {
		const newEntries = { ...def.entries };
		for (const value of values) if (keys.has(value)) delete newEntries[value];
		else throw new Error(`Key ${value} not found in enum`);
		return new ZodEnum({
			...def,
			checks: [],
			...normalizeParams(params),
			entries: newEntries
		});
	};
});
function _enum(values, params) {
	const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
	return new ZodEnum({
		type: "enum",
		entries,
		...normalizeParams(params)
	});
}
const ZodLiteral = /*@__PURE__*/ $constructor("ZodLiteral", (inst, def) => {
	$ZodLiteral.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params);
	inst.values = new Set(def.values);
	Object.defineProperty(inst, "value", { get() {
		if (def.values.length > 1) throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
		return def.values[0];
	} });
});
function literal(value, params) {
	return new ZodLiteral({
		type: "literal",
		values: Array.isArray(value) ? value : [value],
		...normalizeParams(params)
	});
}
const ZodTransform = /*@__PURE__*/ $constructor("ZodTransform", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodTransform.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
	inst._zod.parse = (payload, _ctx) => {
		if (_ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
		payload.addIssue = (issue$1) => {
			if (typeof issue$1 === "string") payload.issues.push(issue(issue$1, payload.value, def));
			else {
				const _issue = issue$1;
				if (_issue.fatal) _issue.continue = false;
				_issue.code ?? (_issue.code = "custom");
				if (!("input" in _issue)) _issue.input = payload.value;
				_issue.inst ?? (_issue.inst = inst);
				payload.issues.push(issue(_issue));
			}
		};
		const output = def.transform(payload.value, payload);
		if (output instanceof Promise) return output.then((output) => {
			payload.value = output;
			return payload;
		});
		payload.value = output;
		return payload;
	};
});
function transform(fn) {
	return new ZodTransform({
		type: "transform",
		transform: fn
	});
}
const ZodOptional = /*@__PURE__*/ $constructor("ZodOptional", (inst, def) => {
	$ZodOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
	return new ZodOptional({
		type: "optional",
		innerType
	});
}
const ZodExactOptional = /*@__PURE__*/ $constructor("ZodExactOptional", (inst, def) => {
	$ZodExactOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
	return new ZodExactOptional({
		type: "optional",
		innerType
	});
}
const ZodNullable = /*@__PURE__*/ $constructor("ZodNullable", (inst, def) => {
	$ZodNullable.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
	return new ZodNullable({
		type: "nullable",
		innerType
	});
}
const ZodDefault = /*@__PURE__*/ $constructor("ZodDefault", (inst, def) => {
	$ZodDefault.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
	inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
	return new ZodDefault({
		type: "default",
		innerType,
		get defaultValue() {
			return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
		}
	});
}
const ZodPrefault = /*@__PURE__*/ $constructor("ZodPrefault", (inst, def) => {
	$ZodPrefault.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
	return new ZodPrefault({
		type: "prefault",
		innerType,
		get defaultValue() {
			return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
		}
	});
}
const ZodNonOptional = /*@__PURE__*/ $constructor("ZodNonOptional", (inst, def) => {
	$ZodNonOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
	return new ZodNonOptional({
		type: "nonoptional",
		innerType,
		...normalizeParams(params)
	});
}
const ZodCatch = /*@__PURE__*/ $constructor("ZodCatch", (inst, def) => {
	$ZodCatch.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
	inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
	return new ZodCatch({
		type: "catch",
		innerType,
		catchValue: typeof catchValue === "function" ? catchValue : constantCatch(catchValue)
	});
}
const ZodPipe = /*@__PURE__*/ $constructor("ZodPipe", (inst, def) => {
	$ZodPipe.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
	inst.in = def.in;
	inst.out = def.out;
});
function pipe(in_, out) {
	return new ZodPipe({
		type: "pipe",
		in: in_,
		out
	});
}
const ZodReadonly = /*@__PURE__*/ $constructor("ZodReadonly", (inst, def) => {
	$ZodReadonly.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
	return new ZodReadonly({
		type: "readonly",
		innerType
	});
}
const ZodCustom = /*@__PURE__*/ $constructor("ZodCustom", (inst, def) => {
	$ZodCustom.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function refine(fn, _params = {}) {
	return /* @__PURE__ */ _refine(ZodCustom, fn, _params);
}
function superRefine(fn, params) {
	return /* @__PURE__ */ _superRefine(fn, params);
}
//#endregion
//#region src/capability-rpc.ts
/** Shared wire names and parameter optionality for the host and browser adapters. */
const CAPABILITY_RPC_METHODS = [
	[
		"checkSelfUpdate",
		[],
		[]
	],
	[
		"installSelfUpdate",
		["version"],
		[]
	],
	[
		"switchSelfToNpm",
		["version"],
		[]
	],
	[
		"classifyAll",
		[],
		["preset"]
	],
	[
		"setPolicyChoices",
		["preset", "changes"],
		[]
	],
	[
		"getPolicyChoices",
		["preset"],
		[]
	],
	[
		"previewSkillSync",
		["source", "targets"],
		[]
	],
	[
		"syncSkills",
		[
			"source",
			"targets",
			"revision"
		],
		[]
	],
	[
		"getDiagnostics",
		[],
		[]
	],
	[
		"refresh",
		[],
		[]
	],
	[
		"getDetail",
		["id"],
		["preset"]
	],
	[
		"getSearchMetadata",
		["id", "kind"],
		[]
	],
	[
		"updateSearchMetadata",
		["input"],
		[]
	],
	[
		"getSearchSettings",
		[],
		[]
	],
	[
		"importSearchSettings",
		["input"],
		[]
	],
	[
		"updateSummaryMaxChars",
		["value"],
		[]
	],
	[
		"listSkillDir",
		["id"],
		["relPath"]
	],
	[
		"readSkillFile",
		["id", "relPath"],
		[]
	],
	[
		"getCatalogDocs",
		[],
		["preset"]
	],
	[
		"listLocations",
		[],
		[]
	],
	[
		"addLocation",
		["input"],
		[]
	],
	[
		"removeLocation",
		["id"],
		[]
	],
	[
		"updateLocation",
		["id", "input"],
		[]
	],
	[
		"listSkillLocations",
		[],
		[]
	],
	[
		"addSkillLocation",
		["dir"],
		["projectPath"]
	],
	[
		"importSkillFromGitHub",
		["url"],
		["projectPath"]
	],
	[
		"removeSkillLocation",
		["name"],
		["entryDir"]
	],
	[
		"adoptSkillLocation",
		["name"],
		[]
	],
	[
		"updateSkillLocation",
		["name", "dir"],
		["entryDir"]
	],
	[
		"checkSkillUpdate",
		["name"],
		["entryDir"]
	],
	[
		"associateGitHubSkillSource",
		["name", "url"],
		["entryDir"]
	],
	[
		"dissociateGitHubSkillSource",
		["name"],
		["entryDir"]
	],
	[
		"updateSkillFromGitHub",
		["name"],
		["entryDir"]
	],
	[
		"catalogVersion",
		[],
		[]
	]
];
//#endregion
//#region src/client/remote.ts
/**
* Client-side Typert remote contribution for the `capabilityPolicy` Host
* gateway (`src/server/remote.ts`). Mirrors the generated shape that
* `@deepseek-ai/dsh-typert-generator` emits (see
* `@deepseek-ai/dsh-host-plugin-inventory/lib/typert.remote-client.js`): it
* augments `@deepseek-ai/dsh-typert-protocol` with the `capabilityPolicy`
* namespace and exports a `TYPERT_REMOTE` contribution that the browser
* plugin mounts via `ctx.remote.$mount(...)`.
*/
/** Create a strict codec for the current Typert protocol. */
function strictCodec(typeSymbol, schema) {
	return {
		mode: "strict",
		typeSymbol,
		create: () => schema
	};
}
const selfUpdateStatus$schema = object$1({
	current: string(),
	latest: string(),
	updateAvailable: boolean(),
	updatable: boolean(),
	reason: union([
		literal("local"),
		literal("non-registry"),
		literal("profile-unavailable")
	]).optional(),
	sourcePath: string().optional()
});
const capabilityDiagnostics$schema = object$1({
	unavailableSkills: array(object$1({
		name: string(),
		source: string(),
		preset: string().optional()
	})),
	shadowedSkills: array(object$1({
		name: string(),
		selectedFrom: string(),
		shadowedFrom: string()
	})),
	brokenPresets: array(object$1({
		id: string(),
		reason: string()
	})),
	unbrowseableSkills: array(object$1({
		name: string(),
		reason: string()
	})),
	undocumentedSkills: array(object$1({
		name: string(),
		summary: string()
	})),
	catalog: object$1({
		state: union([literal("empty"), literal("ready")]),
		count: number()
	})
});
const stringRecord$schema = record(string(), string());
const mcpLocation$schema = object$1({
	id: string().readonly(),
	serverName: string().readonly(),
	transport: union([literal("stdio"), literal("streamable-http")]).readonly(),
	disabled: boolean().readonly(),
	command: string().optional().readonly(),
	args: array(string()).optional().readonly(),
	env: stringRecord$schema.optional().readonly(),
	cwd: string().optional().readonly(),
	url: string().optional().readonly(),
	headers: stringRecord$schema.optional().readonly(),
	toolCallTimeoutMs: number().optional().readonly()
});
const skillLocation$schema = object$1({
	name: string().readonly(),
	skillName: string().optional().readonly(),
	path: string().readonly(),
	linked: boolean().readonly(),
	valid: boolean().readonly(),
	root: union([literal("user"), literal("project")]).readonly(),
	entryDir: string().readonly(),
	target: string().optional().readonly()
});
const skillUpdateStatus$schema = object$1({
	status: union([
		literal("current"),
		literal("available"),
		literal("modified"),
		literal("unmanaged")
	]),
	name: string(),
	entryDir: string(),
	sourceUrl: string().optional(),
	latestCommitUrl: string().optional(),
	latestCommitRevision: string().optional(),
	latestCommitSubject: string().optional(),
	installedRevision: string().optional(),
	latestRevision: string().optional(),
	changedFiles: array(string()).optional(),
	compareUrl: string().optional(),
	gitManaged: boolean().optional()
});
const mcpInput$schema = object$1({
	serverName: string(),
	transport: union([literal("stdio"), literal("streamable-http")]),
	command: string().optional(),
	args: array(string()).optional(),
	env: stringRecord$schema.optional(),
	cwd: string().optional(),
	url: string().optional(),
	headers: stringRecord$schema.optional(),
	toolCallTimeoutMs: number().optional()
});
const mcpUpdateInput$schema = object$1({
	transport: union([literal("stdio"), literal("streamable-http")]),
	command: string().optional(),
	args: array(string()).optional(),
	env: stringRecord$schema.optional(),
	cwd: string().optional(),
	url: string().optional(),
	headers: stringRecord$schema.optional(),
	toolCallTimeoutMs: number().optional()
});
const capabilityRow$schema = object$1({
	policySource: string().optional(),
	id: string().readonly(),
	kind: union([literal("tool"), literal("skill")]).readonly(),
	name: string().readonly(),
	server: string().optional().readonly(),
	source: string().optional().readonly(),
	preset: string().optional().readonly(),
	path: string().optional().readonly(),
	class: union([
		literal("resident"),
		literal("on-demand"),
		literal("disabled")
	]).readonly(),
	classLabel: string().optional().readonly(),
	mandatory: boolean().readonly()
});
const skillFileEntry$schema = object$1({
	name: string().readonly(),
	type: union([literal("file"), literal("directory")]).readonly()
});
const catalogDocs$schema = object$1({
	policyYaml: string().readonly(),
	summaryMaxChars: number().readonly(),
	searchSettingsEnabled: boolean().readonly(),
	onDemand: array(object$1({
		id: string().readonly(),
		kind: union([literal("tool"), literal("skill")]).readonly(),
		summary: string().readonly(),
		server: string().optional().readonly()
	})).readonly()
});
const toolDetail$schema = object$1({
	id: string().readonly(),
	kind: union([literal("tool"), literal("skill")]).readonly(),
	actions: array(string()).readonly(),
	name: string().readonly(),
	description: string().readonly(),
	whenToUse: string().optional().readonly(),
	skillContent: string().optional().readonly(),
	parameters: record(string(), unknown()).readonly(),
	output: record(string(), unknown()).optional().readonly(),
	origin: object$1({
		provider: string().readonly(),
		serverName: string().optional().readonly(),
		path: string().optional().readonly(),
		source: string().optional().readonly(),
		preset: string().optional().readonly()
	}).readonly(),
	tags: array(string()).readonly(),
	stats: object$1({
		uses: number().readonly(),
		successes: number().readonly(),
		failures: number().readonly(),
		totalMs: number().readonly(),
		lastUsedAt: number().optional().readonly()
	}).readonly()
});
const searchMetadata$schema = object$1({
	id: string(),
	kind: union([literal("tool"), literal("skill")]),
	defaultDescription: string(),
	description: string().optional(),
	maxChars: number()
});
const searchMetadataUpdate$schema = object$1({
	id: string(),
	kind: union([literal("tool"), literal("skill")]),
	description: string()
});
const choiceSchema = object$1({
	kind: _enum(["tools", "skills"]),
	id: string().min(1),
	tier: _enum([
		"resident",
		"on-demand",
		"disabled"
	])
});
const tierSchema = _enum([
	"resident",
	"on-demand",
	"disabled"
]);
const policyChoiceMapsSchema = object$1({
	tools: record(string(), tierSchema),
	skills: record(string(), tierSchema)
});
const syncPreviewSchema = object$1({
	source: string(),
	revision: string(),
	targets: array(object$1({
		preset: string(),
		skipped: array(string()),
		counts: object$1({
			resident: number(),
			"on-demand": number(),
			disabled: number()
		}),
		changes: array(object$1({
			id: string(),
			before: _enum([
				"resident",
				"on-demand",
				"disabled"
			]),
			after: _enum([
				"resident",
				"on-demand",
				"disabled"
			])
		}))
	}))
});
/** Build wire metadata from the same parameter list the host registers. */
function remoteDescriptor(method, codecs, result) {
	const [, required, optional] = CAPABILITY_RPC_METHODS.find((row) => row[0] === method);
	return {
		id: `@daweifu/capability-menu#capabilityPolicy/${method}`,
		service: "capabilityPolicy",
		namespace: "capabilityPolicy",
		method,
		invocation: { kind: "direct" },
		parameters: [...required, ...optional].map((name) => {
			const codec = codecs[name];
			if (!codec) throw new Error(`Missing capabilityPolicy codec: ${method}.${name}`);
			return {
				name,
				wire: name,
				source: "json",
				codec,
				...optional.includes(name) ? { acceptsUndefined: true } : {}
			};
		}),
		result
	};
}
const TYPERT_REMOTE = {
	package: "@daweifu/capability-menu",
	descriptors: [
		remoteDescriptor("previewSkillSync", {
			source: strictCodec("source", string()),
			targets: strictCodec("targets", array(string()))
		}, strictCodec("SkillSyncPreview", syncPreviewSchema)),
		remoteDescriptor("syncSkills", {
			source: strictCodec("source", string()),
			targets: strictCodec("targets", array(string())),
			revision: strictCodec("revision", string())
		}, strictCodec("void", _void())),
		remoteDescriptor("setPolicyChoices", {
			preset: strictCodec("preset", string()),
			changes: strictCodec("changes", array(choiceSchema))
		}, strictCodec("setPolicyChoices", _void())),
		remoteDescriptor("getPolicyChoices", { preset: strictCodec("preset", string()) }, strictCodec("getPolicyChoices", policyChoiceMapsSchema)),
		remoteDescriptor("checkSelfUpdate", {}, strictCodec("SelfUpdateStatus", selfUpdateStatus$schema)),
		remoteDescriptor("installSelfUpdate", { version: strictCodec("string", string()) }, strictCodec("void", _undefined())),
		remoteDescriptor("switchSelfToNpm", { version: strictCodec("string", string()) }, strictCodec("void", _undefined())),
		remoteDescriptor("classifyAll", { preset: strictCodec("string", string().optional()) }, strictCodec("@daweifu/capability-menu#CapabilityRow", array(capabilityRow$schema))),
		remoteDescriptor("getDiagnostics", {}, strictCodec("@daweifu/capability-menu#CapabilityDiagnostics", capabilityDiagnostics$schema)),
		remoteDescriptor("refresh", {}, strictCodec("void", _undefined())),
		remoteDescriptor("listSkillDir", {
			id: strictCodec("string", string()),
			relPath: strictCodec("string", string().optional())
		}, strictCodec("@daweifu/capability-menu#SkillFileEntry[]", array(skillFileEntry$schema).optional())),
		remoteDescriptor("readSkillFile", {
			id: strictCodec("string", string()),
			relPath: strictCodec("string", string())
		}, strictCodec("string", string().optional())),
		remoteDescriptor("getDetail", {
			id: strictCodec("string", string()),
			preset: strictCodec("string", string().optional())
		}, strictCodec("@daweifu/capability-menu#ToolDetail", toolDetail$schema.optional())),
		remoteDescriptor("getSearchMetadata", {
			id: strictCodec("string", string()),
			kind: strictCodec("CapabilityKind", union([literal("tool"), literal("skill")]))
		}, strictCodec("SearchMetadata | undefined", searchMetadata$schema.optional())),
		remoteDescriptor("updateSearchMetadata", { input: strictCodec("SearchMetadataUpdate", searchMetadataUpdate$schema) }, strictCodec("void", _undefined())),
		remoteDescriptor("getSearchSettings", {}, strictCodec("SearchSettingsData", object$1({
			summaryMaxChars: number(),
			descriptions: record(string(), string())
		}))),
		remoteDescriptor("importSearchSettings", { input: strictCodec("SearchSettingsData", object$1({
			summaryMaxChars: number(),
			descriptions: record(string(), string())
		})) }, strictCodec("void", _undefined())),
		remoteDescriptor("updateSummaryMaxChars", { value: strictCodec("number", number()) }, strictCodec("void", _undefined())),
		remoteDescriptor("getCatalogDocs", { preset: strictCodec("string", string().optional()) }, strictCodec("@daweifu/capability-menu#CatalogDocs", catalogDocs$schema)),
		remoteDescriptor("listLocations", {}, strictCodec("@daweifu/capability-menu#McpLocation[]", array(mcpLocation$schema))),
		remoteDescriptor("addLocation", { input: strictCodec("@daweifu/capability-menu#McpInput", mcpInput$schema) }, strictCodec("string", string())),
		remoteDescriptor("removeLocation", { id: strictCodec("string", string()) }, strictCodec("boolean", boolean())),
		remoteDescriptor("updateLocation", {
			id: strictCodec("string", string()),
			input: strictCodec("@daweifu/capability-menu#McpUpdateInput", mcpUpdateInput$schema)
		}, strictCodec("boolean", boolean())),
		remoteDescriptor("listSkillLocations", {}, strictCodec("@daweifu/capability-menu#SkillLocation[]", array(skillLocation$schema))),
		remoteDescriptor("addSkillLocation", {
			dir: strictCodec("string", string()),
			projectPath: strictCodec("string", string().optional())
		}, strictCodec("string", string())),
		remoteDescriptor("importSkillFromGitHub", {
			url: strictCodec("string", string()),
			projectPath: strictCodec("string", string().optional())
		}, strictCodec("string", string())),
		remoteDescriptor("removeSkillLocation", {
			name: strictCodec("string", string()),
			entryDir: strictCodec("string", string().optional())
		}, strictCodec("boolean", boolean())),
		remoteDescriptor("adoptSkillLocation", { name: strictCodec("string", string()) }, strictCodec("string", string())),
		remoteDescriptor("updateSkillLocation", {
			name: strictCodec("string", string()),
			dir: strictCodec("string", string()),
			entryDir: strictCodec("string", string().optional())
		}, strictCodec("boolean", boolean())),
		remoteDescriptor("dissociateGitHubSkillSource", {
			name: strictCodec("string", string()),
			entryDir: strictCodec("string", string().optional())
		}, strictCodec("boolean", boolean())),
		remoteDescriptor("checkSkillUpdate", {
			name: strictCodec("string", string()),
			entryDir: strictCodec("string", string().optional())
		}, strictCodec("@daweifu/capability-menu#SkillUpdateStatus", skillUpdateStatus$schema)),
		remoteDescriptor("updateSkillFromGitHub", {
			name: strictCodec("string", string()),
			entryDir: strictCodec("string", string().optional())
		}, strictCodec("@daweifu/capability-menu#SkillUpdateResult", object$1({ revision: string() }))),
		remoteDescriptor("associateGitHubSkillSource", {
			name: strictCodec("string", string()),
			url: strictCodec("string", string()),
			entryDir: strictCodec("string", string().optional())
		}, strictCodec("@daweifu/capability-menu#SkillUpdateStatus", skillUpdateStatus$schema)),
		remoteDescriptor("catalogVersion", {}, strictCodec("number", number()))
	]
};
//#endregion
//#region src/client/capability-controls.tsx
const CAPABILITY_TIERS$1 = [
	"resident",
	"on-demand",
	"disabled"
];
/** Click-cycle order on machine values (displayed as On-demand → Disabled → Resident). */
const NEXT_TIER = {
	"on-demand": "disabled",
	disabled: "resident",
	resident: "on-demand"
};
/** i18n keys for the short display labels, keyed by the machine class value. */
const TIER_LABEL_KEYS = {
	resident: "residentShort",
	"on-demand": "onDemandShort",
	disabled: "disabledShort"
};
const chevronIcons = _deepseek_ai_dsh_client_ui_primitives;
const IconTriangleRightFill = chevronIcons.IconTriangleRightFillMedium ?? chevronIcons.IconTriangleRightFill14;
/**
* Which build of the plugin is on screen. Several rounds of "is my profile
* running the version I just installed?" had to be answered by grepping
* `node_modules`, because the panel said nothing about itself. The value is
* inlined by `tsdown` (see `src/client/env.d.ts`).
*/
const PLUGIN_VERSION = "0.4.1";
const PLUGIN_TITLE = `capability-menu v${PLUGIN_VERSION}`;
/**
* dsh's skill source labels, shown on rows this plugin cannot edit — so "why is
* there no 编辑 button" has a visible answer. Labels that name one directory are
* shown as that path; the rest name a category and go through the dictionary, so
* none of dsh's internal labels (`custom`, `bundled`, …) reach the operator raw.
*/
const SOURCE_PATHS = {
	"user-dsh": "~/.dsh/skills",
	"user-agents": "~/.agents/skills",
	"project-dsh": "<project>/.dsh/skills",
	"project-agents": "<project>/.agents/skills"
};
/** Source labels that name no single directory; shown via `t`. */
const SOURCE_LABEL_KEYS = {
	custom: "sourceCustom",
	bundled: "sourceBundled"
};
/** How to name a skill's source root on a row we cannot manage. */
function sourceLabel(source, t) {
	if (source === void 0) return t("skillUnmanaged");
	const path = SOURCE_PATHS[source];
	if (path !== void 0) return path;
	const key = SOURCE_LABEL_KEYS[source];
	return key === void 0 ? source : t(key);
}
const CapabilityModeContext = (0, react.createContext)(null);
function PolicyChoiceControl({ disabled, tier, onCycle }) {
	const scope = (0, react.useContext)(CapabilityModeContext);
	if (!scope) return null;
	if (tier) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: "mc-policy-control",
		onClick: (event) => event.stopPropagation(),
		onKeyDown: (event) => event.stopPropagation(),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			className: `mc-count mc-count--${tier}`,
			disabled,
			title: scope.t("cycleHint"),
			"aria-label": `${scope.t(TIER_LABEL_KEYS[tier])} · ${scope.t("cycleHint")}`,
			onClick: onCycle,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: `mc-dot mc-dot--${tier}`,
				"aria-hidden": "true"
			}), scope.t(TIER_LABEL_KEYS[tier])]
		})
	});
	return null;
}
//#endregion
//#region src/client/capability-styles.ts
/** Scoped stylesheet: injected once at module scope, like every official bundle. */
const CAPABILITY_STYLE_ID = "capability-menu-section-css";
const CAPABILITY_MENU_CSS = `
.mc-preset-picker{box-sizing:border-box;height:30px;min-width:0;max-width:min(280px,100%);font:inherit;font-size:13px;font-weight:400;color:color-mix(in srgb,var(--dsw-alias-label-primary) 75%,var(--dsw-alias-label-secondary));background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:4px 10px;text-overflow:ellipsis}
.mc-section{display:flex;flex-direction:column;gap:12px;color:var(--dsw-alias-label-primary)}
.mc-policy-control{display:inline-flex;align-items:center;gap:6px;min-width:0;flex-shrink:0;flex-wrap:wrap}
.mc-sync-dialog{box-sizing:border-box;width:min(640px,calc(100vw - 32px));max-height:85vh;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:24px;background:var(--dsw-alias-background-primary,#fff);color:var(--dsw-alias-label-primary);font:inherit}
.mc-sync-dialog::backdrop{background:rgb(0 0 0 / 35%)}
.mc-sync-dialog fieldset{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:16px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:12px}.mc-sync-dialog details{margin:12px 0}.mc-sync-dialog h2{font-size:18px}.mc-sync-dialog button{font:inherit;font-size:13px;cursor:pointer;padding:6px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:transparent;color:inherit}.mc-sync-dialog button:disabled{opacity:.5;cursor:default}.mc-sync-dialog button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.mc-sync-dialog p{line-height:1.6}.mc-sync-dialog label{display:inline-flex;align-items:center;gap:4px}
@media(max-width:640px){.mc-group-header{flex-wrap:wrap}.mc-group-header .mc-server-meta{flex-wrap:wrap;width:100%;padding-left:22px;box-sizing:border-box}}
.mc-heading{margin:0;font-size:18px;font-weight:600}
.mc-heading-row{display:flex;align-items:center;gap:12px;min-width:0;flex-wrap:wrap}
.mc-heading-actions{display:flex;align-items:baseline;justify-content:flex-end;gap:12px;flex-wrap:wrap;margin-left:auto;min-width:0;font-weight:400}
.mc-feedback-link{flex:none;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;white-space:nowrap;text-decoration:none;cursor:pointer}
.mc-desc{margin:0;color:var(--dsw-alias-label-tertiary);font-size:13px}
.mc-mode-failure{font-size:12px;color:var(--dsw-alias-label-secondary)}
.mc-mode-failure>summary{cursor:pointer;color:var(--dsw-alias-state-error-primary)}
.mc-mode-failure-body{padding:8px 0;overflow-wrap:anywhere}
.mc-mode-failure-body p{margin:0 0 8px;white-space:pre-wrap}
.mc-text-btn{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;padding:3px 0;cursor:pointer;white-space:nowrap}
.mc-text-btn:not(:disabled):hover,.mc-feedback-link:hover{color:var(--dsw-alias-label-primary)}
.mc-text-btn:disabled{cursor:default;opacity:.6}
.mc-update-link{color:var(--dsw-alias-state-business-primary)}
.mc-update-link:not(:disabled):hover{color:var(--dsw-alias-state-business-primary);text-decoration:underline;text-underline-offset:3px}
.mc-text-btn:focus-visible,.mc-feedback-link:focus-visible,.mc-preset-picker:focus-visible,.mc-mode-failure>summary:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:3px}
.mc-tabs .mc-heading-actions{gap:12px;padding-bottom:7px}
.mc-skill-browse-note{margin:0;padding:8px 12px;font-size:12px;line-height:20px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
.mc-skill-browse-error{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px;font-size:12px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.mc-skill-browse-error details{width:100%;color:var(--dsw-alias-label-secondary)}
.mc-skill-browse-error summary{cursor:pointer}
.mc-version{flex:none;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:20px;white-space:nowrap;cursor:default}
.mc-update-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.mc-update-dialog{width:min(500px,calc(100vw - 48px))}
.mc-update-actions{flex-wrap:wrap}
.mc-update-actions .mc-update-cancel{margin-right:auto}
.mc-update-steps{display:flex;flex-direction:column;gap:8px}
.mc-update-steps pre{margin:0;padding:10px 12px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px;white-space:pre-wrap;word-break:break-all}
.mc-summary{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;align-items:center;margin-left:auto}
.mc-catalog-btn{border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;padding:0 10px;cursor:pointer;white-space:nowrap}
.mc-catalog-btn:hover{border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-interactive-bg-hover)}
/* 忙碌态靠变淡表示，而不是换文案：换文案会改按钮宽度，把这行挤到第二行。 */
.mc-catalog-btn:disabled{cursor:default;opacity:.6}
.mc-catalog-tabs{padding:8px 16px 0;justify-content:space-between;gap:8px 20px;flex-wrap:wrap}
.mc-catalog-actions{display:flex;align-items:center;justify-content:flex-end;gap:12px;margin-left:auto;padding-bottom:5px;position:relative}
.mc-transfer-inline-status{position:absolute;top:100%;right:0;z-index:1;white-space:nowrap;font-size:12px;color:var(--dsw-alias-label-secondary)}
.mc-catalog-toolbar{display:flex;align-items:center;gap:12px;padding:8px 16px 0;min-width:0}
.mc-catalog-toolbar .mc-catalog-path{flex:1 1 auto;min-width:0;padding:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-summary-setting{display:flex;align-items:center;gap:8px;flex:none;font-size:12px;color:var(--dsw-alias-label-secondary)}
.mc-summary-setting input{box-sizing:border-box;width:76px;padding:4px 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit}
.mc-catalog-limit-error{padding:4px 16px 0;margin:0;font-size:12px}
@media(max-width:600px){.mc-catalog-toolbar{flex-wrap:wrap}.mc-catalog-toolbar .mc-catalog-path{flex-basis:100%}.mc-summary-setting{flex-wrap:wrap;justify-content:flex-end;margin-left:auto}}
.mc-catalog-path{padding:8px 16px 0;margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);word-break:break-all}
.mc-search-result{padding:12px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mc-search-result:first-child{padding-top:0}
.mc-search-result:last-child{border-bottom:0}
.mc-search-result-head{display:flex;align-items:center;gap:8px;font-size:12px;line-height:20px}
.mc-search-result-id{font-family:var(--dsw-font-markdown-code-block-font-family);overflow-wrap:anywhere}
.mc-search-result-summary{margin:4px 0 0;font-size:13px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}
.mc-chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;line-height:20px;white-space:nowrap}
/* 三态圆点：常驻=实心、按需=半实心、禁用=圆环+斜杠（禁行标志）。
   形状区分之外仍保留色盲友好（蓝-黄轴）：冷蓝=常驻、暖琥珀=按需、中性灰=禁用。
   三个状态都用内联 SVG 做 mask 绘制，保证 10px 下也是矢量正圆（避免 CSS
   border-radius 小尺寸的方圆变形）；禁用不用空心圆：在「禁用 · 0」这类计数旁，
   空心圆容易被误读成数字 0。 */
.mc-dot{position:relative;width:13px;height:13px;border-radius:50%;flex:none;box-sizing:border-box}
.mc-dot--resident{--mc-dot:#527a9c;background:var(--mc-dot);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='5.3' fill='%23000'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='5.3' fill='%23000'/%3E%3C/svg%3E") center/contain no-repeat}
.mc-dot--on-demand{--mc-dot:#a57c33;background:var(--mc-dot);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='4.6' fill='none' stroke='%23000' stroke-width='1.4'/%3E%3Cpath d='M1.4 6 A4.6 4.6 0 0 1 10.6 6 Z' fill='%23000'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='4.6' fill='none' stroke='%23000' stroke-width='1.4'/%3E%3Cpath d='M1.4 6 A4.6 4.6 0 0 1 10.6 6 Z' fill='%23000'/%3E%3C/svg%3E") center/contain no-repeat}
.mc-dot--disabled{--mc-dot:#7e7477;background:var(--mc-dot);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='4.6' fill='none' stroke='%23000' stroke-width='1.4'/%3E%3Cline x1='3' y1='9' x2='9' y2='3' stroke='%23000' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='4.6' fill='none' stroke='%23000' stroke-width='1.4'/%3E%3Cline x1='3' y1='9' x2='9' y2='3' stroke='%23000' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat}
body[data-ds-dark-theme] .mc-dot--resident{--mc-dot:#96b6d1}
body[data-ds-dark-theme] .mc-dot--on-demand{--mc-dot:#d4b26b}
body[data-ds-dark-theme] .mc-dot--disabled{--mc-dot:#b8abad}
/* 同上色系（低饱和灰调）：仅文字着色，不加背景，浅/深主题各一档。 */
.mc-chip--resident{color:#527a9c}
.mc-chip--on-demand{color:#a57c33}
.mc-chip--disabled{color:#7e7477}
body[data-ds-dark-theme] .mc-chip--resident{color:#96b6d1}
body[data-ds-dark-theme] .mc-chip--on-demand{color:#d4b26b}
body[data-ds-dark-theme] .mc-chip--disabled{color:#b8abad}
.mc-tabs{border-bottom:1px solid var(--dsw-alias-border-l2);display:flex;align-items:flex-end;justify-content:space-between;gap:8px 22px;flex-wrap:wrap}
/* 名字过滤框：两个 tab 共用一条，宽度占满，与下方列表左对齐。
   它属于上面的主 tab 栏，不属于下面的列表，所以两侧都把 .mc-section 的 12px
   栏距收掉一部分：下划线—6px—输入框—8px—全局/项目 子页签文字（后者里的 4px
   是子页签自己的 padding-top）。改之前是 12+12=24px 和 12+4=16px，读起来像
   两个不相干的块。 */
.mc-filter{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding-top:0;margin-top:-6px;margin-bottom:-8px}
.mc-filter input{box-sizing:border-box;flex:1 1 180px;width:0;min-width:140px;padding:6px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:13px;line-height:18px}
.mc-filter input:hover{border-color:var(--dsw-alias-border-l3)}
.mc-filter input:focus{outline:none;border-color:var(--dsw-alias-label-tertiary);box-shadow:inset 0 0 0 1px var(--dsw-alias-label-tertiary)}
/* Skills source tabs (global/project/preset): same underline chrome, no right-side summary. */
.mc-subtabs{border-bottom:1px solid var(--dsw-alias-border-l2);display:flex;align-items:flex-end;gap:22px}
.mc-tab-group{display:flex;align-items:flex-end;gap:22px}
.mc-tab{color:var(--dsw-alias-label-tertiary);font:inherit;cursor:pointer;background:0 0;border:0;padding:7px 1px 9px;font-size:13px;line-height:20px;position:relative}
.mc-tab:hover,.mc-tab[data-active=true]{color:var(--dsw-alias-label-primary)}
.mc-tab[data-active=true]:after,.mc-tab:focus-visible:after{background:var(--dsw-alias-label-primary);content:"";border-radius:2px 2px 0 0;height:2px;position:absolute;bottom:-1px;left:0;right:0}
.mc-tab:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;color:var(--dsw-alias-label-primary);border-radius:2px}
/* 面板的第一行必须和另一个 tab 的第一行从过滤框下沿出发走同样远，否则切 tab 时
   首行会跳一下。这里留 4px，加上 .mc-section 的 4px 栏距（过滤框那侧被 -8px 收
   掉后剩 4px）= 8px，正好是 Skills 面板子页签文字的位置（4px 栏距 + 子页签自己
   的 4px padding-top）。原来这里是 12px，Tools 的首个分组因此落在过滤框下 16px
   处，比「全局技能」那行低一半。 */
.mc-panel{min-width:0;padding-top:4px}
/* Skills panel: its first row is the source sub-tab bar, and that bar
   belongs to the header stack above it (rule → name filter → sub-tabs) rather
   than to the list below. So the panel adds no padding of its own, and the
   sub-tab labels keep a 4px top padding instead of the 7px they share with the
   primary tabs. */
.mc-panel--tight{padding-top:0}
.mc-panel--tight .mc-subtabs .mc-tab{padding-top:4px}
.mc-panel-inner{display:flex;flex-direction:column;gap:14px}
.mc-skill-update-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-bottom:1px solid var(--dsw-alias-border-l2)}
.mc-skill-update-toolbar .mc-skill-update-head{margin-left:auto;justify-content:flex-end}
.mc-skill-updates{display:flex;flex-direction:column;gap:8px;font-size:12px;color:var(--dsw-alias-label-caption)}
.mc-skill-update-head,.mc-skill-update-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mc-skill-toolbar-action{appearance:none;display:inline-flex;align-items:center;gap:4px;border:0;border-radius:0;box-shadow:none;background:transparent;padding:0;color:var(--dsw-alias-label-secondary);font:inherit;line-height:20px;white-space:nowrap;cursor:pointer}
.mc-skill-toolbar-action:hover{color:var(--dsw-alias-label-primary);background:transparent}
.mc-skill-toolbar-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:3px}
.mc-skill-toolbar-action:disabled{opacity:.6;cursor:default}
.mc-skill-update-status{min-width:0;overflow-wrap:anywhere}
.mc-skill-update-row{border-top:1px solid var(--dsw-alias-border-l2);padding-top:8px;font-size:12px}
.mc-skill-update-result{display:flex;align-items:center;gap:8px;min-width:0;width:100%}
.mc-skill-update-result strong{min-width:0;max-width:50%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-skill-update-result>span:not(.mc-skill-commit){flex-shrink:0}
.mc-skill-update-result a{color:color-mix(in srgb,var(--dsw-alias-label-primary) 45%,#8b9b92);text-decoration:none}
.mc-skill-update-result a:hover,.mc-skill-update-result a:focus-visible{text-decoration:underline;text-underline-offset:3px}
.mc-skill-commit-link{flex-shrink:0;font-variant-numeric:tabular-nums}
.mc-skill-commit{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary)}
.mc-skill-update-row details{width:100%}
.mc-skill-update-row li{overflow-wrap:anywhere}
.mc-group{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;overflow:hidden}
.mc-group-header{box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-width:0;padding:10px 12px;background:var(--dsw-alias-bg-layer-1);border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.mc-group-header:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-group-header:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}
.mc-chevron{color:var(--dsw-alias-label-tertiary);transition:transform .15s ease;flex:none}
.mc-chevron--open{transform:rotate(90deg)}
.mc-server-name{font-weight:600;font-size:14px;line-height:20px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-server-count{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);flex:none}
.mc-server-meta{margin-left:auto;display:flex;align-items:center;justify-content:flex-end;gap:8px;font-size:12px;color:var(--dsw-alias-label-tertiary);flex:none;min-width:0}
.mc-counts{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap}
.mc-count{font-size:11px;line-height:18px;padding:0 8px;border-radius:999px;border:1px solid transparent;font-family:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.mc-count:hover{border-color:var(--dsw-alias-border-l3)}
.mc-count:disabled{cursor:default;opacity:.6}
.mc-count--resident{color:#527a9c}
.mc-count--on-demand{color:#a57c33}
.mc-count--disabled{color:#7e7477}
body[data-ds-dark-theme] .mc-count--resident{color:#96b6d1}
body[data-ds-dark-theme] .mc-count--on-demand{color:#d4b26b}
body[data-ds-dark-theme] .mc-count--disabled{color:#b8abad}
/* 「编辑」是动作，不是分类计数：沿用 chip 的尺寸以对齐，但用次要文字色、hover
   才变蓝加下划线。裸用 .mc-count 时会继承 .mc-section 的 label-primary（浅色
   主题下近黑），夹在着色的计数 chip 旁会读成一枚没有圆点的黑色 chip。 */
.mc-count--action{color:var(--dsw-alias-label-secondary)}
.mc-count--action:hover{color:var(--dsw-alias-state-business-primary);text-decoration:underline}
.mc-tools{border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}
.mc-tool{box-sizing:border-box;display:flex;align-items:center;flex-wrap:wrap;gap:10px;width:100%;min-width:0;padding:7px 12px 7px 26px;font-size:13px;line-height:20px;cursor:pointer}
.mc-tool:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-tool-name{font-family:var(--dsw-font-markdown-code-block-font-family);font-size:12px;color:var(--dsw-alias-label-primary);flex:1 1 0;min-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-tool-meta{margin-left:auto;display:flex;align-items:center;gap:8px;flex:none}
.mc-tag{font-size:11px;line-height:18px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary)}
.mc-empty{padding:16px;text-align:center;font-size:13px;color:var(--dsw-alias-label-tertiary);border:1px dashed var(--dsw-alias-border-l2);border-radius:8px}
.mc-error{padding:12px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:8px;color:var(--dsw-alias-state-error-primary);font-size:13px}
.mc-error p{margin:0}
.mc-error p.mc-error-hint{margin-top:8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.mc-error-actions{display:flex;justify-content:flex-end;margin-top:10px}
.mc-notice{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;color:var(--dsw-alias-label-secondary);font-size:13px}
.mc-skill{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}
.mc-skill-row{box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-width:0;padding:10px 12px;background:0 0;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.mc-skill-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-skill-name{font-weight:600;font-size:14px;line-height:20px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-skill-meta{margin-left:auto;display:flex;align-items:center;gap:8px;flex:0 1 auto;min-width:0}
/* A row has no room for prose: let a long source label truncate instead of
   pushing the row's buttons past the right edge. */
.mc-source{font-size:11px;line-height:18px;color:var(--dsw-alias-label-caption);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}
/* One sentence to confirm a row action: the shared modal chrome, sized down. */
.mc-confirm-dialog{width:min(420px,calc(100vw - 48px))}
.mc-search-dialog{width:min(520px,calc(100vw - 48px))}
.mc-confirm-body{display:flex;flex-direction:column;gap:12px;padding:14px 16px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.mc-confirm-body p{margin:0}
.mc-search-field{display:flex;flex-direction:column;gap:5px;color:var(--dsw-alias-label-primary)}
.mc-search-label-row{display:flex;align-items:baseline;justify-content:space-between;gap:4px 8px;flex-wrap:wrap}
.mc-search-label-row span{flex:1 1 260px;text-align:right;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.mc-search-field input,.mc-search-field textarea{box-sizing:border-box;width:100%;padding:7px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:13px}
.mc-search-field textarea{min-height:116px;resize:vertical}
.mc-search-hint{font-size:12px;color:var(--dsw-alias-label-tertiary)}
.mc-search-restore{margin-right:auto}
/* A directory has no spaces to break at, and the modal is where it can show in
   full: wrap it instead of truncating it the way a row's 来源 slot must. */
.mc-confirm-path{font-family:var(--dsw-font-markdown-code-block-font-family);word-break:break-all}
.mc-confirm-actions{display:flex;justify-content:flex-end;gap:8px}
.mc-skill-body{border-top:1px solid var(--dsw-alias-border-l1);padding:8px 12px 12px}
/* 预设技能组：预设 id 是页签之下的分组小标题，不是新一级页签。 */
.mc-skill-group{display:flex;flex-direction:column;gap:8px;min-width:0}
.mc-skill-group-title{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-secondary);padding:0 2px}
.mc-tree{display:flex;flex-direction:column;gap:2px;font-size:13px;line-height:20px}
.mc-tree-row{display:flex;align-items:center;gap:8px;padding:3px 4px;border-radius:6px;cursor:pointer;min-width:0}
.mc-tree-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-tree-indent{flex:none;width:16px}
.mc-tree-icon{flex:none;color:var(--dsw-alias-label-tertiary);display:inline-flex}
.mc-tree-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-tree-file:hover .mc-tree-name{color:var(--dsw-alias-label-primary)}
.mc-preview-mask{position:fixed;inset:0;background:var(--dsw-alias-bg-mask-2);display:flex;align-items:center;justify-content:center;z-index:1000}
.mc-preview{width:min(720px,calc(100vw - 48px));max-height:min(560px,calc(100vh - 96px));display:flex;flex-direction:column;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:10px;box-shadow:var(--dsw-alias-bg-mask-drop)}
.mc-preview-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mc-preview-title{font-size:13px;line-height:20px;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.mc-preview-close{flex:none;padding:2px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}
.mc-preview-close:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-preview-body{overflow:auto;flex:1 1 auto;min-height:0;padding:14px 16px;color:var(--dsw-alias-label-primary)}
.mc-preview-body>pre,.mc-preview-plain{margin:0;font-family:var(--dsw-font-markdown-code-block-font-family);font-size:12px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere}
.mc-tool-description{padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mc-frontmatter{width:100%;margin:0 0 20px;border-collapse:collapse;table-layout:fixed;font-size:13px;line-height:20px}
.mc-frontmatter th,.mc-frontmatter td{padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:top;text-align:left}
.mc-frontmatter th{width:130px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.mc-frontmatter td{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;white-space:pre-wrap}
.mc-preview-hint{padding:16px;text-align:center;font-size:13px;color:var(--dsw-alias-label-tertiary)}
/* Two transfer dialogs share the same compact form layout. */
.mc-transfer-dialog{width:min(560px,calc(100vw - 32px));padding:0;overflow:auto}
.mc-transfer-header{position:relative;padding:20px 24px 16px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mc-transfer-dialog .mc-transfer-header h2{margin:0;padding-right:72px;font-size:17px;line-height:24px}
.mc-transfer-dialog .mc-transfer-close{position:absolute;top:16px;right:20px;border:0;background:transparent;color:var(--dsw-alias-label-secondary)}
.mc-transfer-header p{margin:7px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
.mc-transfer-body,.mc-transfer-dialog fieldset{display:flex;flex-direction:column;align-items:stretch;gap:16px;margin:0;padding:20px 24px;border:0;min-width:0}
.mc-transfer-body .mc-empty{margin:0}
.mc-transfer-summary{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.mc-transfer-json{font-size:12px;color:var(--dsw-alias-label-secondary)}
.mc-transfer-json .mc-policy-text{display:block;margin:0;padding:0;border:0;border-radius:0;background:transparent;max-height:280px;overflow:auto;resize:none}
.mc-transfer-file-row{display:flex;align-items:center;gap:10px;min-width:0}
.mc-transfer-dialog .mc-transfer-paste-label{font-weight:400;line-height:20px;flex:none;margin-left:auto;font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.mc-transfer-file-input[hidden]{display:none!important}
.mc-transfer-dialog .mc-transfer-file-button{font-weight:400;display:inline-flex;align-items:center;flex:none;padding:6px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);font-size:13px;line-height:20px;cursor:pointer}
.mc-transfer-file-input:focus-visible+.mc-transfer-file-button{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
.mc-transfer-file-name{font-weight:400;line-height:20px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:12px}
.mc-transfer-dialog .mc-policy-field{display:flex;flex-direction:column;align-items:stretch;gap:8px;width:100%;font-size:13px;color:var(--dsw-alias-label-secondary)}
.mc-policy-text{box-sizing:border-box;width:100%;min-height:150px;resize:vertical;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-markdown-code-block-font-family);font-size:12px;line-height:18px}
.mc-transfer-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:14px 24px;border-top:1px solid var(--dsw-alias-border-l1)}
.mc-transfer-dialog .mc-transfer-secondary:not(:disabled){border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
.mc-transfer-dialog .mc-transfer-primary:not(:disabled){background:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary);color:#fff}
.mc-transfer-error{margin:0 24px 16px;font-size:12px;overflow-wrap:anywhere}
.mc-transfer-body .mc-error{margin:0}
.mc-transfer-copy-status{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.mc-policy-preview{display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:20px}
.mc-policy-preview{padding:12px 14px;border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.mc-policy-preview p{margin:0}
.mc-policy-preview ul{margin:0;padding-left:18px;max-height:180px;overflow:auto;font-size:12px;line-height:18px}
`;
if (typeof document !== "undefined" && document.querySelector(`style[data-css-id="${CAPABILITY_STYLE_ID}"]`) === null) {
	const tag = document.createElement("style");
	tag.dataset.cssId = CAPABILITY_STYLE_ID;
	tag.textContent = CAPABILITY_MENU_CSS;
	document.head.appendChild(tag);
}
/**
* dsh's source labels for a project's own skill roots — the `project`-prefixed
* providers of `@deepseek-ai/dsh-skill-filesystem`, which scan
* `<projectRoot>/.dsh/skills` and `<projectRoot>/.agents/skills`. Every other
* label (`user-dsh`, `user-agents`, `bundled`, `custom`, `runtime`) is a
* user-level root. Shared so the server's location manager and the browser's
* 全局 / 项目 grouping agree on what "project scoped" means.
*/
const PROJECT_SKILL_SOURCES = /* @__PURE__ */ new Set(["project-dsh", "project-agents"]);
/**
* Source labels for user-level skill roots whose entries this plugin can adopt:
* linking the skill's own directory into the user root (where the entry becomes
* editable) without touching its content. `user-dsh` is excluded because that
* root is already managed, and `bundled` because a packaged skill should not be
* shadowed by a user copy.
*/
const ADOPTABLE_SKILL_SOURCES = /* @__PURE__ */ new Set(["user-agents", "custom"]);
//#endregion
//#region src/policy-types.ts
/** Current per-mode policy contract, shared by the host and browser. */
const CAPABILITY_TIERS = [
	"resident",
	"on-demand",
	"disabled"
];
//#endregion
//#region src/policy-snapshot.ts
/**
* Versioned, human-readable snapshots of one mode's explicit capability policy.
*
* A snapshot carries only the tier choices stored for an individual mode
* (tools and skills). It never includes credentials, server definitions,
* filesystem paths, diagnostics or any other unrelated state. Parsing is
* strict: unknown fields, unsupported versions, mismatched modes and invalid
* tiers are rejected instead of being coerced or dropped.
*
* This module is pure so both the host and the browser can share it and so it
* can be unit tested without React or a DOM.
*/
const POLICY_SNAPSHOT_SCHEMA = "dsh-capability-menu/policy";
/** Upper bound for an imported document, in characters. */
const POLICY_SNAPSHOT_MAX_CHARS = 1048576;
/** Upper bound for the number of explicit entries in one snapshot. */
const POLICY_SNAPSHOT_MAX_CHOICES = 4096;
const POLICY_SNAPSHOT_TIERS = CAPABILITY_TIERS;
/** A rejected snapshot. `detail` names the offending field, id or value. */
var PolicySnapshotError = class extends Error {
	code;
	detail;
	constructor(code, detail) {
		super(`${code}: ${detail}`);
		this.code = code;
		this.detail = detail;
		this.name = "PolicySnapshotError";
	}
};
const TIER_SET = new Set(POLICY_SNAPSHOT_TIERS);
const KINDS = ["tools", "skills"];
const ROOT_KEYS = [
	"schema",
	"version",
	"pluginVersion",
	"mode",
	"choices"
];
const MAX_ID_LENGTH = 512;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
function fail$1(code, detail) {
	throw new PolicySnapshotError(code, detail);
}
function isPlainObject(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}
function isTier(value) {
	return typeof value === "string" && TIER_SET.has(value);
}
function isValidId(id) {
	return id.length > 0 && id.length <= MAX_ID_LENGTH && id === id.trim() && !CONTROL_CHARS.test(id);
}
function isValidLabel(value, maxLength) {
	return typeof value === "string" && value.length > 0 && value.length <= maxLength && value === value.trim() && !CONTROL_CHARS.test(value);
}
function describeValue(value) {
	let text;
	if (typeof value === "string") text = JSON.stringify(value);
	else if (value === void 0) text = "undefined";
	else try {
		text = JSON.stringify(value) ?? String(value);
	} catch {
		text = typeof value;
	}
	return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}
function compareIds([left], [right]) {
	return left < right ? -1 : left > right ? 1 : 0;
}
/**
* Validate and canonicalize the `choices` object. Keys are sorted so the same
* policy always serializes to the same bytes. `onMandatory` decides whether a
* mandatory tool entry is silently omitted (export) or rejected (import).
*/
function normalizeChoices(value, mandatory, onMandatory) {
	if (!isPlainObject(value)) fail$1("invalid-shape", "choices must be an object");
	for (const key of Object.keys(value)) if (key !== "tools" && key !== "skills") fail$1("unknown-field", `choices.${key}`);
	const result = {
		tools: {},
		skills: {}
	};
	let total = 0;
	for (const kind of KINDS) {
		const map = value[kind];
		if (!isPlainObject(map)) fail$1("invalid-shape", `choices.${kind} must be an object`);
		const entries = [];
		for (const [id, tier] of Object.entries(map)) {
			if (!isValidId(id)) fail$1("invalid-id", `${kind}: ${describeValue(id)}`);
			if (!isTier(tier)) fail$1("invalid-tier", `${kind}.${id}: ${describeValue(tier)}`);
			if (kind === "tools" && mandatory.has(id)) {
				if (onMandatory === "reject") fail$1("mandatory", id);
				continue;
			}
			entries.push([id, tier]);
		}
		total += entries.length;
		if (total > 4096) fail$1("too-many-choices", `more than ${POLICY_SNAPSHOT_MAX_CHOICES} entries`);
		entries.sort(compareIds);
		result[kind] = Object.fromEntries(entries);
	}
	return result;
}
/** Build a canonical snapshot from the current mode's stored choices. */
function createPolicySnapshot(input) {
	if (!isValidLabel(input.pluginVersion, 64)) fail$1("invalid-plugin-version", describeValue(input.pluginVersion));
	if (!isValidLabel(input.mode, 200)) fail$1("invalid-mode", describeValue(input.mode));
	return {
		schema: POLICY_SNAPSHOT_SCHEMA,
		version: 1,
		pluginVersion: input.pluginVersion,
		mode: input.mode,
		choices: normalizeChoices(input.choices, new Set(input.mandatoryTools ?? []), "omit")
	};
}
/** Serialize a snapshot as readable, deterministic JSON with a trailing newline. */
function serializePolicySnapshot(snapshot) {
	const canonical = createPolicySnapshot({
		pluginVersion: snapshot.pluginVersion,
		mode: snapshot.mode,
		choices: snapshot.choices
	});
	return `${JSON.stringify(canonical, null, 2)}\n`;
}
/**
* Strictly parse and validate a snapshot for `expectedMode`.
*
* Throws {@link PolicySnapshotError} for anything that is not a well-formed
* version-1 snapshot for the current mode. Never mutates any state.
*/
function parsePolicySnapshot(text, expectedMode, options = {}) {
	if (typeof text !== "string") fail$1("invalid-shape", "snapshot must be text");
	if (text.length > 1048576) fail$1("too-large", `snapshot exceeds ${POLICY_SNAPSHOT_MAX_CHARS} characters`);
	if (text.trim().length === 0) fail$1("invalid-json", "snapshot is empty");
	let value;
	try {
		value = JSON.parse(text);
	} catch {
		fail$1("invalid-json", "snapshot is not valid JSON");
	}
	if (!isPlainObject(value)) fail$1("invalid-shape", "snapshot must be a JSON object");
	for (const key of Object.keys(value)) if (!ROOT_KEYS.includes(key)) fail$1("unknown-field", key);
	for (const key of ROOT_KEYS) if (!Object.hasOwn(value, key)) fail$1("invalid-shape", `missing field: ${key}`);
	if (value.schema !== "dsh-capability-menu/policy") fail$1("invalid-schema", `expected ${JSON.stringify(POLICY_SNAPSHOT_SCHEMA)}`);
	if (value.version !== 1) fail$1("unsupported-version", `expected 1`);
	if (!isValidLabel(value.pluginVersion, 64)) fail$1("invalid-plugin-version", describeValue(value.pluginVersion));
	if (!isValidLabel(value.mode, 200)) fail$1("invalid-mode", describeValue(value.mode));
	if (!isValidLabel(expectedMode, 200)) fail$1("invalid-mode", "current mode is not available");
	if (value.mode !== expectedMode) fail$1("mode-mismatch", value.mode);
	return {
		schema: POLICY_SNAPSHOT_SCHEMA,
		version: 1,
		pluginVersion: value.pluginVersion,
		mode: value.mode,
		choices: normalizeChoices(value.choices, new Set(options.mandatoryTools ?? []), "reject")
	};
}
/**
* Flatten a snapshot into the ordered `PolicyChoice[]` accepted by the existing
* `setPolicyChoices` RPC / `PolicySaveQueue`. Mandatory tools are rejected.
*/
function snapshotToChoices(snapshot, options = {}) {
	const choices = normalizeChoices(snapshot.choices, new Set(options.mandatoryTools ?? []), "reject");
	const result = [];
	for (const kind of KINDS) for (const [id, tier] of Object.entries(choices[kind])) result.push({
		kind,
		id,
		tier
	});
	return result;
}
//#endregion
//#region src/client/TransferFileField.tsx
/** One aligned file picker shared by the two JSON import dialogs. */
function TransferFileField({ id, label, fileName, emptyLabel, pasteLabel, textId, onChange }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "mc-transfer-file-row",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				hidden: true,
				id,
				className: "mc-transfer-file-input",
				type: "file",
				accept: ".json,application/json",
				onChange
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
				htmlFor: id,
				className: "mc-transfer-file-button",
				children: label
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "mc-transfer-file-name",
				title: fileName || void 0,
				children: fileName || emptyLabel
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
				htmlFor: textId,
				className: "mc-transfer-paste-label",
				children: pasteLabel
			})
		]
	});
}
//#endregion
//#region src/client/PolicyTransfer.tsx
/** Translate a validation or host failure into a one-line, localized message. */
function describeError$1(error, t) {
	if (error instanceof PolicySnapshotError) switch (error.code) {
		case "too-large": return t("policyErrorTooLarge");
		case "invalid-json": return t("policyErrorInvalidJson");
		case "invalid-shape": return `${t("policyErrorInvalidShape")} (${error.detail})`;
		case "unknown-field": return `${t("policyErrorUnknownField")}: ${error.detail}`;
		case "invalid-schema": return t("policyErrorInvalidSchema");
		case "unsupported-version": return t("policyErrorUnsupportedVersion");
		case "invalid-plugin-version": return t("policyErrorInvalidPluginVersion");
		case "invalid-mode": return t("policyErrorInvalidMode");
		case "mode-mismatch": return t("policyErrorModeMismatch", { mode: error.detail });
		case "invalid-id": return `${t("policyErrorInvalidId")}: ${error.detail}`;
		case "invalid-tier": return `${t("policyErrorInvalidTier")}: ${error.detail}`;
		case "too-many-choices": return t("policyErrorTooManyChoices");
		case "mandatory": return t("policyErrorMandatory", { names: error.detail });
	}
	return error instanceof Error ? error.message : String(error);
}
/** Save a text snapshot through the browser's normal download flow. */
function downloadJson(filename, text) {
	if (typeof document === "undefined" || typeof document.createElement !== "function") return;
	const link = document.createElement("a");
	link.href = `data:application/json;charset=utf-8,${encodeURIComponent(text)}`;
	link.download = filename;
	link.rel = "noopener";
	document.body?.appendChild(link);
	link.click();
	link.remove();
}
function exportFilename(preset) {
	return `capability-menu-policy-${preset.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "mode"}.json`;
}
/**
* Export / import the current mode's explicit policy choices.
*
* Export reads the stored choices through `capabilityPolicy/getPolicyChoices`
* and shows a versioned JSON snapshot. Import strictly validates a pasted or
* chosen file, asks for confirmation, and applies the snapshot through the
* same `PresetPolicySaves` / `setPolicyChoices` queue the tier buttons use.
* Nothing is written anywhere else, and no other RPC is called.
*/
function PolicyTransfer({ remote, preset, modeLabel, rows, saves, t }) {
	const [open, setOpen] = (0, react.useState)(null);
	const [busy, setBusy] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)("");
	const [status, setStatus] = (0, react.useState)("");
	const [exported, setExported] = (0, react.useState)(null);
	const [importText, setImportText] = (0, react.useState)("");
	const [fileName, setFileName] = (0, react.useState)("");
	const [preview, setPreview] = (0, react.useState)(null);
	const dialogRef = (0, react.useRef)(null);
	(0, react.useEffect)(() => {
		if (open !== null) dialogRef.current?.showModal();
	}, [open]);
	const mandatoryTools = () => rows.filter((row) => row.mandatory).map((row) => row.id);
	const openExport = async () => {
		setOpen("export");
		setExported(null);
		setError("");
		setStatus("");
		if (typeof remote.getPolicyChoices !== "function") {
			setError(t("policyUnavailable"));
			return;
		}
		setBusy(true);
		try {
			const queue = saves.forPreset(preset);
			await queue.flush();
			if (queue.dirty || queue.error !== null) {
				setError(t("syncSaveFirst"));
				return;
			}
			const maps = unwrap(await remote.getPolicyChoices(preset), "capabilityPolicy.getPolicyChoices");
			setExported(createPolicySnapshot({
				pluginVersion: PLUGIN_VERSION,
				mode: preset,
				choices: maps,
				mandatoryTools: mandatoryTools()
			}));
		} catch (failure) {
			setError(describeError$1(failure, t));
		} finally {
			setBusy(false);
		}
	};
	const openImport = () => {
		setOpen("import");
		setImportText("");
		setFileName("");
		setPreview(null);
		setError("");
		setStatus("");
	};
	const close = () => {
		if (!busy) setOpen(null);
	};
	const readFile = async (event) => {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		setError("");
		setStatus("");
		setPreview(null);
		setImportText("");
		setFileName(file.name);
		setBusy(true);
		try {
			if (file.size > 4194304) {
				setError(t("policyErrorTooLarge"));
				return;
			}
			const text = await file.text();
			if (text.length > 1048576) {
				setError(t("policyErrorTooLarge"));
				return;
			}
			setImportText(text);
		} catch {
			setError(t("policyFileReadFailed"));
		} finally {
			input.value = "";
			setBusy(false);
		}
	};
	const validateImport = async () => {
		setBusy(true);
		setError("");
		setStatus("");
		setPreview(null);
		try {
			const mandatory = mandatoryTools();
			const snapshot = parsePolicySnapshot(importText, preset, { mandatoryTools: mandatory });
			setPreview({
				snapshot,
				choices: snapshotToChoices(snapshot, { mandatoryTools: mandatory })
			});
		} catch (failure) {
			setError(describeError$1(failure, t));
		} finally {
			setBusy(false);
		}
	};
	const confirmImport = async () => {
		if (preview === null || preview.snapshot.mode !== preset || preview.choices.length === 0) return;
		setBusy(true);
		setError("");
		try {
			await saves.flush();
			if (saves.dirty || saves.failures.length > 0) {
				setError(t("syncSaveFirst"));
				return;
			}
			const queue = saves.forPreset(preset);
			queue.enqueue(preview.choices);
			await queue.flush();
			if (queue.error !== null) {
				setError(queue.error instanceof Error ? queue.error.message : String(queue.error));
				return;
			}
			setStatus(t("policyImportDone", {
				count: preview.choices.length,
				mode: modeLabel
			}));
			setPreview(null);
			setImportText("");
			setOpen(null);
		} catch (failure) {
			setError(describeError$1(failure, t));
		} finally {
			setBusy(false);
		}
	};
	const copyExport = async () => {
		if (exported === null) return;
		setError("");
		try {
			const clipboard = typeof navigator === "undefined" ? void 0 : navigator.clipboard;
			if (!clipboard || typeof clipboard.writeText !== "function") throw new Error("clipboard unavailable");
			await clipboard.writeText(serializePolicySnapshot(exported));
			setStatus(t("policyCopyDone"));
		} catch {
			setError(t("policyCopyFailed"));
		}
	};
	const exportText = exported === null ? "" : serializePolicySnapshot(exported);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mc-text-btn",
			onClick: () => void openExport(),
			children: t("policyExport")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mc-text-btn",
			onClick: openImport,
			children: t("policyImport")
		}),
		status !== "" && open !== "export" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: "mc-transfer-inline-status",
			role: "status",
			children: status
		}),
		open === "export" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dialog", {
			ref: dialogRef,
			className: "mc-sync-dialog mc-policy-dialog mc-transfer-dialog",
			"aria-labelledby": "mc-policy-export-title",
			onCancel: (event) => {
				if (busy) event.preventDefault();
				else setOpen(null);
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-transfer-header",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						id: "mc-policy-export-title",
						children: t("policyExportTitle", { mode: modeLabel })
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-close",
						disabled: busy,
						onClick: close,
						children: t("previewClose")
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-transfer-body",
					children: [
						busy && exported === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-empty",
							children: t("policyExportLoading")
						}),
						exported !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-transfer-summary",
							children: t("policyExportSummary", {
								mode: modeLabel,
								tools: Object.keys(exported.choices.tools).length,
								skills: Object.keys(exported.choices.skills).length
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "mc-transfer-json",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
								className: "mc-policy-text",
								readOnly: true,
								rows: 10,
								value: exportText,
								"aria-label": t("policyExportContent"),
								onFocus: (event) => event.currentTarget.select()
							})
						})] }),
						error !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-error",
							role: "alert",
							children: error
						}),
						status !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-transfer-copy-status",
							role: "status",
							children: status
						})
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-transfer-footer",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-secondary",
						disabled: busy || exported === null,
						onClick: () => void copyExport(),
						children: t("policyCopy")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-primary",
						disabled: busy || exported === null,
						onClick: () => downloadJson(exportFilename(preset), exportText),
						children: t("policyDownload")
					})]
				})
			]
		}),
		open === "import" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dialog", {
			ref: dialogRef,
			className: "mc-sync-dialog mc-policy-dialog mc-transfer-dialog",
			"aria-labelledby": "mc-policy-import-title",
			onCancel: (event) => {
				if (busy) event.preventDefault();
				else setOpen(null);
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-transfer-header",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							id: "mc-policy-import-title",
							children: t("policyImportTitle", { mode: modeLabel })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-transfer-close",
							disabled: busy,
							onClick: close,
							children: t("previewClose")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("policyImportHelp") })
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
					disabled: busy,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(TransferFileField, {
							id: "mc-policy-import-file",
							label: t("policyImportFile"),
							fileName,
							emptyLabel: t("transferNoFile"),
							pasteLabel: t("policyImportText"),
							textId: "mc-policy-import-text",
							onChange: (event) => void readFile(event)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "mc-policy-field",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
								id: "mc-policy-import-text",
								className: "mc-policy-text",
								rows: 10,
								value: importText,
								placeholder: t("policyImportPlaceholder"),
								"aria-label": t("policyImportText"),
								onChange: (event) => {
									setImportText(event.currentTarget.value);
									setFileName("");
									setPreview(null);
									setError("");
									setStatus("");
								}
							})
						}),
						preview !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "mc-policy-preview",
							children: preview.choices.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("policyImportEmpty") }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("policyImportPreview", {
									mode: modeLabel,
									tools: preview.choices.filter((choice) => choice.kind === "tools").length,
									skills: preview.choices.filter((choice) => choice.kind === "skills").length
								}) }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "mc-source",
									children: t("policyImportMergeNote")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("policyImportDetails") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: preview.choices.map((choice) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", { children: [
									choice.kind === "tools" ? t("toolsGroup") : t("skillsGroup"),
									" · ",
									choice.id,
									": ",
									t(choice.tier)
								] }, `${choice.kind}:${choice.id}`)) })] })
							] })
						}),
						busy && preview !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-source",
							role: "status",
							children: t("policyImporting")
						})
					]
				}),
				error !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "mc-error mc-transfer-error",
					role: "alert",
					children: error
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-transfer-footer",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-secondary",
						disabled: busy || importText.trim().length === 0,
						onClick: () => void validateImport(),
						children: t("policyValidate")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-primary",
						disabled: busy || preview === null || preview.snapshot.mode !== preset || preview.choices.length === 0,
						onClick: () => void confirmImport(),
						children: t("policyImportConfirm")
					})]
				})
			]
		})
	] });
}
//#endregion
//#region src/search-settings-snapshot.ts
/** Portable backup of the global search description settings. */
const SEARCH_SETTINGS_SCHEMA = "dsh-capability-menu/search-settings";
var SearchSettingsSnapshotError = class extends Error {
	code;
	detail;
	constructor(code, detail) {
		super(`${code}: ${detail}`);
		this.code = code;
		this.detail = detail;
		this.name = "SearchSettingsSnapshotError";
	}
};
function fail(code, detail) {
	throw new SearchSettingsSnapshotError(code, detail);
}
function object(value, label) {
	if (!value || typeof value !== "object" || Array.isArray(value)) fail("invalid-shape", label);
	return value;
}
/** Validate both browser input and the host's RPC payload. */
function validateSearchSettings(value) {
	const input = object(value, "search settings");
	for (const key of Object.keys(input)) if (!["summaryMaxChars", "descriptions"].includes(key)) fail("unknown-field", key);
	const limit = input.summaryMaxChars;
	if (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 20) fail("invalid-limit", String(limit));
	const source = object(input.descriptions, "descriptions");
	const entries = Object.entries(source);
	if (entries.length > 4096) fail("too-many-entries", String(entries.length));
	const descriptions = {};
	for (const [key, text] of entries.sort(([a], [b]) => a.localeCompare(b))) {
		if (!/^(tool|skill):[^\u0000-\u001f\u007f]+$/.test(key) || key.length > 520 || key !== key.trim()) fail("invalid-id", key);
		if (typeof text !== "string" || !text.trim() || text !== text.trim() || text.length > limit) fail("invalid-description", key);
		Object.defineProperty(descriptions, key, {
			value: text,
			enumerable: true,
			writable: true,
			configurable: true
		});
	}
	return {
		summaryMaxChars: limit,
		descriptions
	};
}
function createSearchSettingsSnapshot(value) {
	return {
		schema: SEARCH_SETTINGS_SCHEMA,
		version: 1,
		...validateSearchSettings(value)
	};
}
function serializeSearchSettingsSnapshot(value) {
	return `${JSON.stringify(createSearchSettingsSnapshot({
		summaryMaxChars: value.summaryMaxChars,
		descriptions: value.descriptions
	}), null, 2)}\n`;
}
function parseSearchSettingsSnapshot(text) {
	if (typeof text !== "string" || text.length > 1048576) fail("too-large", "search settings file");
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		fail("invalid-json", "search settings file");
	}
	const input = object(parsed, "search settings file");
	for (const key of Object.keys(input)) if (![
		"schema",
		"version",
		"summaryMaxChars",
		"descriptions"
	].includes(key)) fail("unknown-field", key);
	if (input.schema !== "dsh-capability-menu/search-settings") fail("invalid-schema", String(input.schema));
	if (input.version !== 1) fail("unsupported-version", String(input.version));
	return createSearchSettingsSnapshot({
		summaryMaxChars: input.summaryMaxChars,
		descriptions: input.descriptions
	});
}
//#endregion
//#region src/client/SearchSettingsTransfer.tsx
function describeError(failure, t) {
	if (failure instanceof SearchSettingsSnapshotError) {
		if (failure.code === "too-large") return t("searchTransferTooLarge");
		if (failure.code === "invalid-limit") return t("searchTransferInvalidLimit");
		if (failure.code === "invalid-description") return t("searchTransferInvalidDescription", { id: failure.detail });
		return t("searchTransferInvalidFile");
	}
	const message = failure instanceof Error ? failure.message : String(failure);
	if (/HTTP 404/.test(message) && /capabilityPolicy\/(getSearchSettings|importSearchSettings)/.test(message)) return t("searchHostRestart");
	return message;
}
function SearchSettingsTransfer({ remote, t, onImported }) {
	const [open, setOpen] = (0, react.useState)(null);
	const [busy, setBusy] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)("");
	const [text, setText] = (0, react.useState)("");
	const [fileName, setFileName] = (0, react.useState)("");
	const [exported, setExported] = (0, react.useState)(null);
	const [preview, setPreview] = (0, react.useState)(null);
	const dialog = (0, react.useRef)(null);
	(0, react.useEffect)(() => {
		if (open !== null) dialog.current?.showModal();
	}, [open]);
	const exportSettings = async () => {
		setOpen("export");
		setError("");
		setText("");
		setExported(null);
		setBusy(true);
		try {
			const snapshot = createSearchSettingsSnapshot(unwrap(await remote.getSearchSettings(), "capabilityPolicy.getSearchSettings"));
			setExported(snapshot);
			setText(serializeSearchSettingsSnapshot(snapshot));
		} catch (failure) {
			setError(describeError(failure, t));
		} finally {
			setBusy(false);
		}
	};
	const importSettings = () => {
		setOpen("import");
		setText("");
		setFileName("");
		setPreview(null);
		setError("");
	};
	const readFile = async (event) => {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		setPreview(null);
		setError("");
		setText("");
		setFileName(file.name);
		setBusy(true);
		try {
			if (file.size > 4194304) throw new Error(t("searchTransferTooLarge"));
			const content = await file.text();
			if (content.length > 1048576) throw new Error(t("searchTransferTooLarge"));
			setText(content);
		} catch (failure) {
			setError(describeError(failure, t));
		} finally {
			input.value = "";
			setBusy(false);
		}
	};
	const validateImport = async () => {
		setBusy(true);
		setError("");
		setPreview(null);
		try {
			const snapshot = parseSearchSettingsSnapshot(text);
			const before = unwrap(await remote.getSearchSettings(), "capabilityPolicy.getSearchSettings");
			const combined = {
				...before.descriptions,
				...snapshot.descriptions
			};
			const tooLong = Object.entries(combined).find(([, description]) => description.length > snapshot.summaryMaxChars);
			if (tooLong) throw new Error(t("searchTransferLimitConflict", { id: tooLong[0] }));
			setPreview({
				snapshot,
				before
			});
		} catch (failure) {
			setError(describeError(failure, t));
		} finally {
			setBusy(false);
		}
	};
	const confirmImport = async () => {
		if (!preview) return;
		setBusy(true);
		setError("");
		try {
			const now = unwrap(await remote.getSearchSettings(), "capabilityPolicy.getSearchSettings");
			if (JSON.stringify(now) !== JSON.stringify(preview.before)) throw new Error(t("searchTransferChanged"));
			unwrap(await remote.importSearchSettings({
				summaryMaxChars: preview.snapshot.summaryMaxChars,
				descriptions: preview.snapshot.descriptions
			}), "capabilityPolicy.importSearchSettings");
			setOpen(null);
			onImported();
		} catch (failure) {
			setError(describeError(failure, t));
		} finally {
			setBusy(false);
		}
	};
	const added = preview ? Object.keys(preview.snapshot.descriptions).filter((key) => !Object.hasOwn(preview.before.descriptions, key)).length : 0;
	const overwritten = preview ? Object.keys(preview.snapshot.descriptions).filter((key) => Object.hasOwn(preview.before.descriptions, key) && preview.before.descriptions[key] !== preview.snapshot.descriptions[key]).length : 0;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mc-text-btn",
			onClick: () => void exportSettings(),
			children: t("searchExport")
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mc-text-btn",
			onClick: importSettings,
			children: t("searchImport")
		}),
		open && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dialog", {
			ref: dialog,
			className: "mc-sync-dialog mc-policy-dialog mc-transfer-dialog",
			"aria-label": t(open === "export" ? "searchExport" : "searchImport"),
			onCancel: (event) => {
				if (busy) event.preventDefault();
				else setOpen(null);
			},
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-transfer-header",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t(open === "export" ? "searchExport" : "searchImport") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-transfer-close",
							disabled: busy,
							onClick: () => setOpen(null),
							children: t("previewClose")
						}),
						open === "import" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("searchImportHelp") })
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
					className: "mc-transfer-body",
					disabled: busy,
					children: [open === "export" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [busy && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "mc-empty",
						children: t("searchExportLoading")
					}), exported && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "mc-transfer-summary",
						children: t("searchExportSummary", {
							count: Object.keys(exported.descriptions).length,
							limit: exported.summaryMaxChars
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-transfer-json",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							className: "mc-policy-text",
							rows: 10,
							value: text,
							readOnly: true,
							"aria-label": t("searchExportContent"),
							onFocus: (event) => event.currentTarget.select()
						})
					})] })] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(TransferFileField, {
							id: "mc-search-import-file",
							label: t("policyImportFile"),
							fileName,
							emptyLabel: t("transferNoFile"),
							pasteLabel: t("searchImportContent"),
							textId: "mc-search-import-text",
							onChange: (event) => void readFile(event)
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "mc-policy-field",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
								id: "mc-search-import-text",
								className: "mc-policy-text",
								rows: 9,
								value: text,
								onChange: (event) => {
									setText(event.currentTarget.value);
									setFileName("");
									setPreview(null);
									setError("");
								}
							})
						}),
						preview && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-transfer-summary",
							children: t("searchTransferPreview", {
								added,
								overwritten,
								limit: preview.snapshot.summaryMaxChars
							})
						})
					] }), error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "mc-error",
						role: "alert",
						children: error
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "mc-transfer-footer",
					children: open === "export" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-secondary",
						disabled: busy || !exported,
						onClick: () => {
							(async () => {
								try {
									if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) throw new Error(t("policyCopyFailed"));
									await navigator.clipboard.writeText(text);
								} catch (failure) {
									setError(describeError(failure, t));
								}
							})();
						},
						children: t("policyCopy")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-primary",
						disabled: busy || !exported,
						onClick: () => downloadJson("capability-menu-search-settings.json", text),
						children: t("policyDownload")
					})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-secondary",
						disabled: busy || !text.trim(),
						onClick: () => void validateImport(),
						children: t("policyValidate")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-transfer-primary",
						disabled: busy || !preview,
						onClick: () => void confirmImport(),
						children: t("policyImportConfirm")
					})] })
				})
			]
		})
	] });
}
//#endregion
//#region src/client/CatalogDocsDialog.tsx
function useCatalogDocs(remote, t, onNotice) {
	/** Current exposure rules and summaries from the live search index. */
	const [catalogDocs, setCatalogDocs] = (0, react.useState)(null);
	const [catalogTab, setCatalogTab] = (0, react.useState)("policy");
	const [summaryLimitDraft, setSummaryLimitDraft] = (0, react.useState)("");
	const [summaryLimitSaving, setSummaryLimitSaving] = (0, react.useState)(false);
	const [summaryLimitError, setSummaryLimitError] = (0, react.useState)(void 0);
	return {
		catalogDocs,
		setCatalogDocs,
		catalogTab,
		setCatalogTab,
		summaryLimitDraft,
		setSummaryLimitDraft,
		summaryLimitSaving,
		summaryLimitError,
		setSummaryLimitError,
		openCatalogDocs: (0, react.useCallback)(async () => {
			setCatalogDocs({ status: "loading" });
			try {
				const docs = unwrap(await remote.getCatalogDocs(), "capabilityPolicy.getCatalogDocs");
				setSummaryLimitDraft(String(docs.summaryMaxChars));
				setSummaryLimitError(void 0);
				setCatalogDocs({
					status: "ready",
					docs
				});
			} catch (error) {
				setCatalogDocs({
					status: "error",
					message: String(error)
				});
			}
		}, [remote]),
		saveSummaryLimit: (0, react.useCallback)(async () => {
			if (catalogDocs?.status !== "ready") return;
			const value = Number(summaryLimitDraft);
			if (!/^\d+$/.test(summaryLimitDraft) || !Number.isSafeInteger(value) || value < 20) {
				setSummaryLimitError(t("summaryLimitInvalid"));
				return;
			}
			setSummaryLimitSaving(true);
			setSummaryLimitError(void 0);
			try {
				unwrap(await remote.updateSummaryMaxChars(value), "capabilityPolicy.updateSummaryMaxChars");
				const docs = unwrap(await remote.getCatalogDocs(), "capabilityPolicy.getCatalogDocs");
				setCatalogDocs({
					status: "ready",
					docs
				});
				setSummaryLimitDraft(String(docs.summaryMaxChars));
				onNotice(t("summaryLimitSaved"));
			} catch (error) {
				setSummaryLimitError(String(error));
			} finally {
				setSummaryLimitSaving(false);
			}
		}, [
			catalogDocs,
			summaryLimitDraft,
			remote,
			onNotice,
			t
		])
	};
}
function CatalogDocsDialog({ catalog, t, remote, preset, modeLabel, rows, saves }) {
	const { catalogDocs, setCatalogDocs, catalogTab, setCatalogTab, summaryLimitDraft, setSummaryLimitDraft, summaryLimitSaving, summaryLimitError, setSummaryLimitError, saveSummaryLimit } = catalog;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: catalogDocs !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "mc-preview-mask",
		onClick: () => setCatalogDocs(null),
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-preview",
			onClick: (e) => e.stopPropagation(),
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-preview-head",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "mc-preview-title",
						children: t("viewCatalog")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-preview-close",
						onClick: () => setCatalogDocs(null),
						children: t("previewClose")
					})]
				}),
				catalogDocs.status === "loading" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "mc-preview-hint",
					children: "…"
				}),
				catalogDocs.status === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "mc-preview-hint",
					children: catalogDocs.message
				}),
				catalogDocs.status === "ready" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-subtabs mc-catalog-tabs",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-tab-group",
						role: "tablist",
						"aria-label": t("viewCatalog"),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							className: "mc-tab",
							"aria-selected": catalogTab === "policy",
							"data-active": catalogTab === "policy" ? "true" : void 0,
							onClick: () => setCatalogTab("policy"),
							children: t("catalogPolicy")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							className: "mc-tab",
							"aria-selected": catalogTab === "catalog",
							"data-active": catalogTab === "catalog" ? "true" : void 0,
							onClick: () => setCatalogTab("catalog"),
							children: t("catalogOnDemand")
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-catalog-actions",
						children: catalogTab === "policy" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PolicyTransfer, {
							remote,
							preset,
							modeLabel,
							rows,
							saves,
							t
						}, preset) : catalogDocs.docs.searchSettingsEnabled ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SearchSettingsTransfer, {
							remote,
							t,
							onImported: () => {
								catalog.openCatalogDocs();
							}
						}) : null
					})]
				}), catalogTab === "policy" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "mc-catalog-path",
					children: t("catalogPolicyNote")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
					className: "mc-preview-body",
					children: catalogDocs.docs.policyYaml
				})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-catalog-toolbar",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-catalog-path",
							children: t("catalogSearchNote", { count: catalogDocs.docs.onDemand.length })
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "mc-summary-setting",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
									htmlFor: "mc-summary-limit",
									children: t("summaryLimit")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									id: "mc-summary-limit",
									type: "number",
									min: 20,
									step: 1,
									value: summaryLimitDraft,
									disabled: !catalogDocs.docs.searchSettingsEnabled || summaryLimitSaving,
									onChange: (e) => {
										setSummaryLimitDraft(e.target.value);
										setSummaryLimitError(void 0);
									}
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("summaryLimitUnit") }),
								catalogDocs.docs.searchSettingsEnabled && summaryLimitDraft !== String(catalogDocs.docs.summaryMaxChars) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mc-preview-close",
									disabled: summaryLimitSaving,
									onClick: () => void saveSummaryLimit(),
									children: t("searchMetadataSave")
								}),
								!catalogDocs.docs.searchSettingsEnabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("summaryLimitDisabled") })
							]
						})]
					}),
					summaryLimitError !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "mc-error mc-catalog-limit-error",
						children: summaryLimitError
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-preview-body",
						children: [catalogDocs.docs.onDemand.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-preview-hint",
							children: t("catalogEmpty")
						}), catalogDocs.docs.onDemand.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "mc-search-result",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "mc-search-result-head",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: row.kind === "tool" ? "Tool" : "Skill" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "mc-search-result-id",
									children: row.id
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "mc-search-result-summary",
								children: row.summary
							})]
						}, `${row.kind}:${row.id}`))]
					})
				] })] })
			]
		})
	}) });
}
//#endregion
//#region src/client/LocationModal.tsx
/**
* 能力来源弹窗：注册与编辑 MCP 服务器 / Skill 目录。
*
* Two modes, one form implementation:
*
* - **注册** — opened from the header's 注册能力 button. Carries the two
*   sub-tabs (MCP servers / skill directories) and opens on the one matching
*   the main tab the user is on, so one button is context-sensitive. No list of
*   what is already registered: that lives on the entries themselves, behind
*   the per-row 编辑 buttons, where it is actually actionable.
* - **编辑** — opened from a row's 编辑 button with the entry prefilled.
*
* Only 注册 / 保存 / 移除 are offered. Temporarily silencing a source is the
* exposure policy's job (classify the capability as Disabled), so there is no
* second enable switch here.
*/
const CSS_ID = "capability-menu-location-css";
const CSS = `
.lm-block{display:flex;flex-direction:column;gap:8px}
.lm-btn{border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;padding:0 10px;cursor:pointer;white-space:nowrap}
.lm-btn:hover{border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-interactive-bg-hover)}
.lm-btn--danger:hover{color:#b3261e;border-color:#b3261e}
.lm-btn:disabled{opacity:.55;cursor:default}
/* Each field is its own two-column grid with a fixed label track.
   A single form-wide grid looked tidier but was fragile: it needed
   .lm-field{display:contents}, which turned every hint into a free-floating grid
   item, and one extra half-width item pushed the following labels into column 2 and
   their inputs into column 1 — which is exactly how the streamable-http layout got
   scrambled (that branch has an odd number of items). Per-field grids mean a hint
   can only ever affect its own field, and a fixed label track (rather than
   min-width, which sizes per row) keeps every label column identical. */
.lm-form{display:flex;flex-direction:column;gap:6px}
.lm-field{--lm-label-w:104px;display:grid;grid-template-columns:var(--lm-label-w) 1fr;gap:2px 8px;align-items:start}
.lm-label{grid-column:1;min-width:0;overflow-wrap:anywhere;font-size:12px;line-height:20px;color:var(--dsw-alias-label-tertiary)}
/* width:100% must come with border-box: the field carries a 1px border plus 8px of
   padding, which would otherwise overflow the column and clip. */
.lm-input{grid-column:2;width:100%;box-sizing:border-box;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:12px;line-height:20px;padding:2px 8px}
.lm-input:disabled{opacity:.6}
textarea.lm-input{resize:vertical;font-family:var(--dsw-font-markdown-code-block-font-family)}
/* Lives inside its field, in the content column: it lines up with the box it
   annotates and takes the caption colour so it does not read as another label. */
.lm-hint{grid-column:2;margin:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-caption)}
.lm-error{margin:0;font-size:12px;color:#b3261e;word-break:break-word}
.lm-progress{display:flex;align-items:center;gap:8px;margin:0;font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.lm-spinner{width:12px;height:12px;flex:none;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-state-business-primary);border-radius:50%;animation:lm-spin .8s linear infinite}
@keyframes lm-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.lm-spinner{animation-duration:2s}}
.mc-tab:disabled,.mc-preview-close:disabled{cursor:default;opacity:.6}
.lm-actions{display:flex;gap:8px;justify-content:flex-end;padding:4px 0 0}
.lm-actions .lm-btn--remove{margin-right:auto}
/* Removal is irreversible, so it takes over the action row for one confirmation
   step: the message states the consequence, then the buttons act. */
.lm-confirm{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid #b3261e;border-radius:6px}
.lm-confirm-msg{flex:1 1 auto;margin:0;font-size:12px;line-height:18px;word-break:break-word}
.lm-confirm-actions{display:flex;gap:8px;flex-shrink:0}
/* The modal shell itself carries no padding (it is shared with the read-only
   catalog viewer, whose body supplies its own); the form supplies it here. */
.lm-body{padding:14px 16px;overflow:auto;flex:1 1 auto;min-height:0}
`;
if (typeof document !== "undefined" && document.querySelector(`style[data-css-id="${CSS_ID}"]`) === null) {
	const tag = document.createElement("style");
	tag.dataset.cssId = CSS_ID;
	tag.textContent = CSS;
	document.head.appendChild(tag);
}
/** Render a key/value map as `Key: Value` lines. */
function toLines(record) {
	if (record === void 0) return "";
	return Object.entries(record).map(([key, value]) => `${key}: ${value}`).join("\n");
}
/** Parse `Key: Value` lines into a map; blank lines and lines without `:` are skipped. */
function fromLines(text) {
	const out = {};
	for (const line of text.split("\n")) {
		const trimmed = line.trim();
		if (trimmed.length === 0) continue;
		const at = trimmed.indexOf(":");
		if (at <= 0) continue;
		const key = trimmed.slice(0, at).trim();
		const value = trimmed.slice(at + 1).trim();
		if (key.length > 0) out[key] = value;
	}
	return Object.keys(out).length > 0 ? out : void 0;
}
function LocationModal(props) {
	const { remote, t, defaultKind = "mcp", editMcp, editSkill, onClose, onChanged } = props;
	const editing = editMcp !== void 0 || editSkill !== void 0;
	const [subTab, setSubTab] = (0, react.useState)(editSkill !== void 0 ? "skill" : editMcp !== void 0 ? "mcp" : defaultKind);
	const [errors, setErrors] = (0, react.useState)({});
	const [busy, setBusy] = (0, react.useState)(false);
	const [progressMessage, setProgressMessage] = (0, react.useState)(null);
	/**
	* Which action is waiting for confirmation, if any. Two need one: 移除, and
	* 保存 on an entry that is a real directory — repointing unlinks the entry
	* first, which recursively deletes a real directory's contents.
	*/
	const [confirm, setConfirm] = (0, react.useState)(null);
	const [serverName, setServerName] = (0, react.useState)(editMcp?.serverName ?? "");
	const [transport, setTransport] = (0, react.useState)(editMcp?.transport ?? "streamable-http");
	const [command, setCommand] = (0, react.useState)(editMcp?.command ?? "");
	const [args, setArgs] = (0, react.useState)((editMcp?.args ?? []).join(" "));
	const [cwd, setCwd] = (0, react.useState)(editMcp?.cwd ?? "");
	const [env, setEnv] = (0, react.useState)(toLines(editMcp?.env));
	const [url, setUrl] = (0, react.useState)(editMcp?.url ?? "");
	const [headers, setHeaders] = (0, react.useState)(toLines(editMcp?.headers));
	const [timeoutSec, setTimeoutSec] = (0, react.useState)(editMcp?.toolCallTimeoutMs === void 0 ? "" : String(Math.round(editMcp.toolCallTimeoutMs / 1e3)));
	const [skillDir, setSkillDir] = (0, react.useState)(editSkill?.target ?? editSkill?.path ?? "");
	const [skillRoot, setSkillRoot] = (0, react.useState)(editSkill?.root ?? "user");
	/** A path inside the project; the server derives the project root from it. */
	const [projectPath, setProjectPath] = (0, react.useState)("");
	/**
	* What the operator sees this entry called. They got here from a row named by
	* the skill's declared name, so the messages use that and not the entry's own
	* name — which is only ever handed back to the server, since that is what
	* addresses the symlink on disk.
	*/
	const skillLabel = editSkill?.skillName ?? editSkill?.name ?? "";
	const title = (0, react.useMemo)(() => {
		if (editMcp !== void 0) return t("editMcp");
		if (editSkill !== void 0) return t("editSkillNamed", { name: skillLabel });
		return t("registerCapability");
	}, [
		editMcp,
		editSkill,
		skillLabel,
		t
	]);
	/** Run a mutation; on success close and ask the parent to re-pull. */
	const submit = (0, react.useCallback)(async (action, noticeFor, progress, registeredMcp) => {
		if (busy) return;
		setBusy(true);
		setProgressMessage(progress ?? null);
		setErrors((prev) => {
			const next = { ...prev };
			delete next[subTab];
			return next;
		});
		try {
			const changed = await action();
			if (changed === false) throw new Error(t("entryNotFound"));
			setErrors((prev) => {
				const next = { ...prev };
				delete next[subTab];
				return next;
			});
			onChanged(noticeFor?.(changed), registeredMcp);
			onClose();
		} catch (e) {
			setErrors((prev) => ({
				...prev,
				[subTab]: String(e)
			}));
		} finally {
			setBusy(false);
			setProgressMessage(null);
		}
	}, [
		busy,
		onChanged,
		onClose,
		subTab,
		t
	]);
	const submitMcp = (0, react.useCallback)(() => {
		const trimmedTimeout = timeoutSec.trim();
		const timeoutMs = trimmedTimeout.length === 0 ? void 0 : Math.round(Number(trimmedTimeout) * 1e3);
		if (timeoutMs !== void 0 && !Number.isFinite(timeoutMs)) {
			setErrors((prev) => ({
				...prev,
				mcp: t("timeoutInvalid")
			}));
			return;
		}
		const parsedEnv = fromLines(env);
		const parsedHeaders = fromLines(headers);
		const common = {
			transport,
			...transport === "stdio" ? {
				command: command.trim(),
				...args.trim().length > 0 ? { args: args.trim().split(/\s+/) } : {},
				...parsedEnv !== void 0 ? { env: parsedEnv } : {},
				...cwd.trim().length > 0 ? { cwd: cwd.trim() } : {}
			} : {
				url: url.trim(),
				...parsedHeaders !== void 0 ? { headers: parsedHeaders } : {}
			},
			...timeoutMs !== void 0 ? { toolCallTimeoutMs: timeoutMs } : {}
		};
		submit(async () => editMcp !== void 0 ? unwrapMessage$1(await remote.updateLocation(editMcp.id, common)) : unwrapMessage$1(await remote.addLocation({
			serverName: serverName.trim(),
			...common
		})), void 0, void 0, editMcp?.serverName ?? serverName.trim());
	}, [
		submit,
		remote,
		editMcp,
		serverName,
		transport,
		command,
		args,
		cwd,
		env,
		url,
		headers,
		timeoutSec,
		t
	]);
	const submitSkill = (0, react.useCallback)(() => {
		const source = skillDir.trim();
		const asked = skillRoot === "project" ? projectPath.trim() : void 0;
		submit(async () => {
			if (editSkill !== void 0) return unwrapMessage$1(await remote.updateSkillLocation(editSkill.name, source, editSkill.entryDir));
			if (/^https?:\/\//i.test(source)) return unwrapMessage$1(await remote.importSkillFromGitHub(source, asked));
			return unwrapMessage$1(await remote.addSkillLocation(source, asked));
		}, (result) => editSkill !== void 0 ? t("skillRepointed", { dir: source }) : t("skillRegisteredAt", { path: String(result) }), editSkill === void 0 && /^https:\/\//i.test(source) ? t("githubImporting") : void 0);
	}, [
		submit,
		remote,
		editSkill,
		skillDir,
		skillRoot,
		projectPath,
		t
	]);
	const remove = (0, react.useCallback)(() => {
		if (editMcp !== void 0) {
			submit(async () => unwrapMessage$1(await remote.removeLocation(editMcp.id)));
			return;
		}
		if (editSkill !== void 0) submit(async () => unwrapMessage$1(await remote.removeSkillLocation(editSkill.name, editSkill.entryDir)));
	}, [
		submit,
		remote,
		editMcp,
		editSkill
	]);
	/**
	* What removal actually costs, which differs by target: an MCP row only loses
	* its config, a linked skill only loses its symlink — but `removeSkill`
	* recursively deletes a *real* directory in the skill root, so that case has to
	* say so before the click, not after.
	*/
	const removalWarning = (0, react.useMemo)(() => {
		if (editMcp !== void 0) return t("confirmRemoveMcp", { name: editMcp.serverName });
		if (editSkill === void 0) return "";
		return editSkill.linked ? t("confirmRemoveSkillLink", { name: skillLabel }) : t("confirmRemoveSkillDir", { name: skillLabel });
	}, [
		editMcp,
		editSkill,
		skillLabel,
		t
	]);
	/** Saving needs a confirmation only when it would delete a real directory. */
	const needsSaveConfirm = editSkill !== void 0 && !editSkill.linked;
	/** The action row, or the confirmation step that has replaced it. */
	const renderActions = (onSubmit) => confirm !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "lm-confirm",
		role: "alert",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "lm-confirm-msg",
			children: confirm === "save" ? t("saveConfirmRealDir", { name: skillLabel }) : removalWarning
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "lm-confirm-actions",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "lm-btn",
				disabled: busy,
				onClick: () => setConfirm(null),
				children: t("cancel")
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "lm-btn lm-btn--danger",
				disabled: busy,
				onClick: () => {
					if (confirm === "save") onSubmit();
					else remove();
				},
				children: confirm === "save" ? t("confirmSaveAnyway") : t("confirmRemove")
			})]
		})]
	}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "lm-actions",
		children: [editing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: "lm-btn lm-btn--danger lm-btn--remove",
			disabled: busy,
			onClick: () => setConfirm("remove"),
			children: t("remove")
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: "lm-btn",
			disabled: busy,
			onClick: () => {
				if (needsSaveConfirm) setConfirm("save");
				else onSubmit();
			},
			children: progressMessage !== null ? t("importing") : editing ? t("save") : t("register")
		})]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "mc-preview-mask",
		onClick: busy ? void 0 : onClose,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-preview",
			onClick: (e) => e.stopPropagation(),
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-preview-head",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "mc-preview-title",
						children: title
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-preview-close",
						disabled: busy,
						onClick: onClose,
						children: t("previewClose")
					})]
				}),
				!editing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "mc-subtabs mc-catalog-tabs",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-tab-group",
						role: "tablist",
						"aria-label": t("registerCapability"),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							className: "mc-tab",
							"aria-selected": subTab === "mcp",
							"data-active": subTab === "mcp" ? "true" : void 0,
							disabled: busy,
							onClick: () => setSubTab("mcp"),
							children: t("mcpServers")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							className: "mc-tab",
							"aria-selected": subTab === "skill",
							"data-active": subTab === "skill" ? "true" : void 0,
							disabled: busy,
							onClick: () => setSubTab("skill"),
							children: t("skillDirs")
						})]
					})
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "lm-body",
					children: [
						errors[subTab] !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "lm-error",
							children: errors[subTab]
						}),
						progressMessage !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
							className: "lm-progress",
							role: "status",
							"aria-live": "polite",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "lm-spinner",
								"aria-hidden": "true"
							}), progressMessage]
						}),
						subTab === "mcp" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "lm-block",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "lm-form",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "lm-field",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("transport")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
												className: "lm-input",
												value: transport,
												onChange: (e) => setTransport(e.target.value === "stdio" ? "stdio" : "streamable-http"),
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "stdio",
													children: t("transportStdio")
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "streamable-http",
													children: t("transportHttp")
												})]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "lm-hint",
												children: transport === "stdio" ? t("transportHintStdio") : t("transportHintHttp")
											})
										]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "lm-field",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("serverName")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: "lm-input",
												value: serverName,
												disabled: editMcp !== void 0,
												onChange: (e) => setServerName(e.target.value)
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "lm-hint",
												children: t("serverNameImmutable")
											})
										]
									}),
									transport === "stdio" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "lm-field",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("command")
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: "lm-input",
												value: command,
												onChange: (e) => setCommand(e.target.value)
											})]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "lm-field",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("args")
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: "lm-input",
												value: args,
												onChange: (e) => setArgs(e.target.value)
											})]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "lm-field",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("cwd")
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: "lm-input",
												value: cwd,
												onChange: (e) => setCwd(e.target.value)
											})]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "lm-field",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("env")
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
												className: "lm-input",
												rows: 3,
												value: env,
												onChange: (e) => setEnv(e.target.value)
											})]
										})
									] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "lm-field",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "lm-label",
											children: t("url")
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
											className: "lm-input",
											value: url,
											onChange: (e) => setUrl(e.target.value)
										})]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "lm-field",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("headers")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
												className: "lm-input",
												rows: 4,
												value: headers,
												onChange: (e) => setHeaders(e.target.value)
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "lm-hint",
												children: t("headersHint")
											})
										]
									})] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "lm-field",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "lm-label",
											children: t("timeout")
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
											className: "lm-input",
											value: timeoutSec,
											placeholder: "60",
											onChange: (e) => setTimeoutSec(e.target.value)
										})]
									}),
									renderActions(() => void submitMcp())
								]
							})
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "lm-block",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "lm-form",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "lm-field",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("skillRoot")
											}),
											editSkill !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: "lm-input",
												value: t(editSkill.root === "project" ? "skillRootProject" : "skillRootUser"),
												disabled: true
											}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
												className: "lm-input",
												value: skillRoot,
												onChange: (e) => setSkillRoot(e.target.value === "project" ? "project" : "user"),
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "user",
													children: t("skillRootUser")
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "project",
													children: t("skillRootProject")
												})]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "lm-hint",
												children: skillRoot === "project" || editSkill?.root === "project" ? t("skillRootHintProject") : t("skillRootHintUser")
											})
										]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "lm-field",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("skillDirPath")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: "lm-input",
												value: skillDir,
												onChange: (e) => setSkillDir(e.target.value)
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "lm-hint",
												children: t("skillDirHint")
											})
										]
									}),
									editSkill === void 0 && skillRoot === "project" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "lm-field",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "lm-label",
												children: t("skillProjectPath")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: "lm-input",
												value: projectPath,
												onChange: (e) => setProjectPath(e.target.value)
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "lm-hint",
												children: t("skillProjectPathHint")
											})
										]
									}),
									renderActions(() => void submitSkill())
								]
							})
						})
					]
				})
			]
		})
	});
}
//#endregion
//#region src/client/MarkdownPreview.tsx
/** Reuse dsh's safe Markdown renderer in tool descriptions and skill files. */
function MarkdownPreview(props) {
	const { text, t } = props;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.MarkdownText, {
		text,
		labels: {
			code: {
				copyLabel: t("markdownCopy"),
				copiedLabel: t("markdownCopied"),
				toolbarLabels: {
					codeLabel: t("markdownCode"),
					wrapLabel: t("markdownWrap"),
					unwrapLabel: t("markdownUnwrap")
				}
			},
			footnotes: t("markdownFootnotes")
		}
	});
}
/** Parse the simple property lines shown by GitHub above a Markdown document. */
function parseFrontmatterProperties(source) {
	const properties = [];
	for (const line of source.split(/\r?\n/)) {
		const field = /^([A-Za-z0-9_.-]+):(?:[ \t]*(.*))?$/.exec(line);
		if (field !== null) {
			properties.push({
				name: field[1],
				value: field[2] ?? ""
			});
			continue;
		}
		const continuation = /^\s+(.+)$/.exec(line);
		if (continuation !== null && properties.length > 0) {
			const last = properties[properties.length - 1];
			last.value = last.value.length === 0 ? continuation[1] : `${last.value}\n${continuation[1]}`;
		}
	}
	return properties.map((property) => ({
		...property,
		value: property.value.trimEnd()
	}));
}
/** Split YAML properties from the Markdown body. */
function splitMarkdownFrontmatter(text) {
	const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
	if (match === null) return { body: text };
	return {
		frontmatter: parseFrontmatterProperties(match[1] ?? ""),
		body: text.slice(match[0].length)
	};
}
function MarkdownFilePreview(props) {
	const { frontmatter, body } = splitMarkdownFrontmatter(props.text);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [frontmatter !== void 0 && frontmatter.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("table", {
		className: "mc-frontmatter",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: frontmatter.map((property) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
			scope: "row",
			children: property.name
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: property.value })] }, property.name)) })
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MarkdownPreview, {
		text: body,
		t: props.t
	})] });
}
//#endregion
//#region src/client/PluginUpdateDialog.tsx
/** Check and install plugin updates without coupling their lifecycle to catalog rendering. */
function usePluginUpdate(remote) {
	const [updateStatus, setUpdateStatus] = (0, react.useState)(null);
	const [updatePhase, setUpdatePhase] = (0, react.useState)("idle");
	const [updateError, setUpdateError] = (0, react.useState)("");
	const [updateDialogOpen, setUpdateDialogOpen] = (0, react.useState)(false);
	const [sourceStepsOpen, setSourceStepsOpen] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		let cancelled = false;
		const check = async () => {
			try {
				const status = unwrap(await remote.checkSelfUpdate(), "capabilityPolicy.checkSelfUpdate");
				if (!cancelled) setUpdateStatus(status);
			} catch (error) {
				if (!cancelled) console.warn("[capability-menu] update check failed:", error);
			}
		};
		const checkWhenVisible = () => {
			if (document.visibilityState === "visible") check();
		};
		check();
		document.addEventListener("visibilitychange", checkWhenVisible);
		const interval = window.setInterval(checkWhenVisible, 9e5);
		return () => {
			cancelled = true;
			document.removeEventListener("visibilitychange", checkWhenVisible);
			window.clearInterval(interval);
		};
	}, [remote]);
	const installUpdate = (0, react.useCallback)(async (source) => {
		if (updateStatus === null || !updateStatus.updateAvailable) return;
		if (source === "registry" ? !updateStatus.updatable : updateStatus.reason !== "local") return;
		setUpdatePhase("installing");
		setUpdateError("");
		try {
			if (source === "local") unwrap(await remote.switchSelfToNpm(updateStatus.latest), "capabilityPolicy.switchSelfToNpm");
			else unwrap(await remote.installSelfUpdate(updateStatus.latest), "capabilityPolicy.installSelfUpdate");
			setUpdatePhase("done");
			setUpdateDialogOpen(false);
		} catch (error) {
			setUpdateError(String(error));
			setUpdatePhase("error");
		}
	}, [remote, updateStatus]);
	const closeUpdateDialog = () => {
		if (updatePhase === "installing") return;
		setUpdateDialogOpen(false);
		setSourceStepsOpen(false);
		if (updatePhase === "error") setUpdatePhase("idle");
	};
	return {
		updateStatus,
		updatePhase,
		updateError,
		updateDialogOpen,
		setUpdateDialogOpen,
		sourceStepsOpen,
		setSourceStepsOpen,
		installUpdate,
		closeUpdateDialog
	};
}
function PluginUpdateDialog({ update, t }) {
	const { updateStatus, updatePhase, updateError, updateDialogOpen, sourceStepsOpen, setSourceStepsOpen, installUpdate, closeUpdateDialog } = update;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: updateDialogOpen && updateStatus?.updateAvailable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: "mc-preview-mask",
		onClick: closeUpdateDialog,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-preview mc-update-dialog",
			role: "dialog",
			"aria-modal": "true",
			"aria-labelledby": "mc-update-title",
			onClick: (e) => e.stopPropagation(),
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-preview-head",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					id: "mc-update-title",
					className: "mc-preview-title",
					children: t("updateDialogTitle")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "mc-preview-close",
					disabled: updatePhase === "installing",
					onClick: closeUpdateDialog,
					children: t("previewClose")
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-confirm-body",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("updateVersionComparison", {
						current: updateStatus.current,
						latest: updateStatus.latest
					}) }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t(updateStatus.reason === "local" ? "updateLocalNote" : "updateNpmNote") }),
					updateStatus.reason === "local" && sourceStepsOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-update-steps",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("updateSourceStepsIntro") }),
							updateStatus.sourcePath && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "mc-confirm-path",
								children: updateStatus.sourcePath
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", { children: "git pull\npnpm install\npnpm run build" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("updateSourceStepsRestart") })
						]
					}),
					updatePhase === "installing" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "status",
						children: t("updatingPlugin")
					}),
					updatePhase === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						className: "mc-error",
						role: "alert",
						children: [
							t("pluginUpdateFailed"),
							" ",
							updateError
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-confirm-actions mc-update-actions",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								type: "button",
								variant: "outline",
								size: "sm",
								className: "mc-update-cancel",
								disabled: updatePhase === "installing",
								onClick: closeUpdateDialog,
								children: t("cancel")
							}),
							updateStatus.reason === "local" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								type: "button",
								variant: "outline",
								size: "sm",
								disabled: updatePhase === "installing",
								onClick: () => setSourceStepsOpen((value) => !value),
								children: t(sourceStepsOpen ? "updateSourceStepsHide" : "updateSourceSteps")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								type: "button",
								variant: "primary",
								size: "sm",
								disabled: updatePhase === "installing",
								onClick: () => void installUpdate(updateStatus.reason === "local" ? "local" : "registry"),
								children: t(updateStatus.reason === "local" ? "switchAndInstall" : "installUpdate")
							})
						]
					})
				]
			})]
		})
	}) });
}
//#endregion
//#region src/client/skillGroups.ts
/**
* What the capability list decides about *which* rows it shows, kept out of
* `CapabilitySection.tsx` as pure functions.
*
* The split is deliberate: the grouping rules are where this plugin got its one
* real mis-grouping (preset skills filed under 全局技能), and they are also the
* only part of the client a test can reach — this repo has no DOM harness, so
* anything that lives inside the component can only be checked by hand.
*/
/** Group tools by server name; skills stay flat (no server), both name-sorted. */
function groupRows(rows) {
	const byServer = /* @__PURE__ */ new Map();
	const skills = [];
	for (const row of rows) {
		if (row.kind === "skill") {
			skills.push(row);
			continue;
		}
		const server = row.server ?? "built-in";
		const list = byServer.get(server);
		if (list === void 0) byServer.set(server, [row]);
		else list.push(row);
	}
	return {
		servers: [...byServer.entries()].map(([server, tools]) => ({
			server,
			tools: [...tools].sort((a, b) => a.name.localeCompare(b.name))
		})).sort((a, b) => a.server.localeCompare(b.server)),
		skills: [...skills].sort((a, b) => a.name.localeCompare(b.name))
	};
}
/**
* Compile the box. A `/…/` wrapper is optional — it is stripped when present, so
* both `cordis|ptc` and `/cordis|ptc/` are read as patterns — and it keeps the
* common case of pasting a slash-delimited pattern from working.
*/
function compileNameFilter(input) {
	const raw = input.trim();
	const needle = raw.toLowerCase();
	if (raw === "") return {
		needle,
		regex: false,
		test: () => true
	};
	const pattern = raw.length > 1 && raw.startsWith("/") && raw.endsWith("/") ? raw.slice(1, -1) : raw;
	try {
		const compiled = new RegExp(pattern, "i");
		return {
			needle,
			regex: true,
			test: (values) => values.some((v) => v !== void 0 && compiled.test(v))
		};
	} catch {
		return {
			needle,
			regex: false,
			test: (values) => values.some((v) => v !== void 0 && v.toLowerCase().includes(needle))
		};
	}
}
/**
* Everything a row is matched against: its own name, plus the dimensions that
* name the group it sits in — the MCP server (or the label the built-in group is
* drawn with), the skill's source root, and the preset that ships it.
*
* Group headings are labels rather than row fields, which is exactly why typing
* 系统 used to find nothing: the server id is `built-in`, and 系统内置 is only how
* that id is painted. Both spellings are searchable now.
*/
function searchableText(row, labels = {}) {
	const values = [row.name];
	if (row.server !== void 0) {
		values.push(row.server);
		if (row.server === "built-in") values.push(labels.builtIn);
	}
	if (row.source !== void 0) values.push(row.source, labels.source?.(row.source));
	values.push(row.preset);
	if (row.preset !== void 0) values.push(labels.preset?.(row.preset));
	return values.filter((v) => v !== void 0 && v !== "");
}
/**
* Narrow a list by the filter. Applied *before* grouping so a server header's
* own counts describe the rows actually listed under it.
*/
function filterRows(rows, filter, labels = {}) {
	if (filter.needle === "") return [...rows];
	return rows.filter((row) => filter.test(searchableText(row, labels)));
}
/**
* Split skill rows across the three sub-tabs.
*
* Preset skills are split off by their `preset` field and never by `source`: a
* preset's own `skill-filesystem` labels its skills `custom`, exactly like a
* user-configured `customSkillDirs` entry, so a source-based rule drags both
* into 全局技能 — filing a preset asset as global is precisely the mis-grouping
* this split exists to fix. Rows keep the order they arrive in, so callers that
* pass name-sorted rows get name-sorted groups.
*/
function splitSkillGroups(skills) {
	const presetSkills = [];
	const projectSkills = [];
	const globalSkills = [];
	const presetGroups = [];
	for (const skill of skills) {
		const preset = skill.preset;
		if (preset !== void 0) {
			presetSkills.push(skill);
			const group = presetGroups.find(([id]) => id === preset);
			if (group === void 0) presetGroups.push([preset, [skill]]);
			else group[1].push(skill);
			continue;
		}
		if (PROJECT_SKILL_SOURCES.has(skill.source ?? "")) projectSkills.push(skill);
		else globalSkills.push(skill);
	}
	presetGroups.sort(([a], [b]) => a.localeCompare(b));
	return {
		presetSkills,
		presetGroups,
		projectSkills,
		globalSkills
	};
}
/** Rows in one tier. Counts the *displayed* rows, not the whole catalog. */
function countByClass(rows, cls) {
	return rows.reduce((n, row) => row.class === cls ? n + 1 : n, 0);
}
//#endregion
//#region src/client/SkillList.tsx
function projectRootForSkill(path) {
	return path.match(/^(.*)\/(?:\.dsh|\.agents)\/skills(?:\/.*)?$/)?.[1] ?? path;
}
function SkillList(props) {
	const { skills, remote, busy, t, onCycle, editableSkills, onEditSkill, onAdoptSkill, onEditSearch } = props;
	const modeName = (0, react.useContext)(CapabilityModeContext).modeName;
	/** Skill id whose 纳入管理 is waiting for a confirmation click. */
	const [confirmAdopt, setConfirmAdopt] = (0, react.useState)(null);
	const [openSkill, setOpenSkill] = (0, react.useState)(null);
	const [tree, setTree] = (0, react.useState)({
		open: {},
		dirs: {}
	});
	const [browseErrors, setBrowseErrors] = (0, react.useState)({});
	const [unbrowseable, setUnbrowseable] = (0, react.useState)({});
	const [preview, setPreview] = (0, react.useState)(null);
	const loadDirectory = (0, react.useCallback)(async (id, relPath) => {
		const key = `${id}:${relPath}`;
		setBrowseErrors((prev) => {
			const next = { ...prev };
			delete next[key];
			return next;
		});
		setUnbrowseable((prev) => ({
			...prev,
			[key]: false
		}));
		try {
			const entries = unwrap(await remote.listSkillDir(id, relPath), "capabilityPolicy.listSkillDir");
			if (entries === void 0) setUnbrowseable((prev) => ({
				...prev,
				[key]: true
			}));
			else setTree((prev) => ({
				...prev,
				dirs: {
					...prev.dirs,
					[key]: entries
				}
			}));
		} catch (error) {
			console.error("[capability-menu] listSkillDir failed:", error);
			setBrowseErrors((prev) => ({
				...prev,
				[key]: String(error)
			}));
		}
	}, [remote]);
	const toggleSkill = (0, react.useCallback)(async (id) => {
		if (openSkill === id) {
			setOpenSkill(null);
			return;
		}
		setOpenSkill(id);
		const key = `${id}:`;
		if (tree.dirs[key] === void 0) await loadDirectory(id, "");
	}, [
		openSkill,
		loadDirectory,
		tree.dirs
	]);
	const toggleDir = (0, react.useCallback)(async (id, relPath) => {
		const openKey = `${id}:${relPath}`;
		const nextOpen = !tree.open[openKey];
		setTree((prev) => ({
			...prev,
			open: {
				...prev.open,
				[openKey]: nextOpen
			}
		}));
		if (nextOpen) {
			const key = `${id}:${relPath}`;
			if (tree.dirs[key] === void 0) await loadDirectory(id, relPath);
		}
	}, [
		loadDirectory,
		tree.dirs,
		tree.open
	]);
	const openPreview = (0, react.useCallback)(async (id, relPath) => {
		setPreview({
			id,
			relPath
		});
		try {
			const content = unwrap(await remote.readSkillFile(id, relPath), "capabilityPolicy.readSkillFile");
			if (content === void 0) setPreview({
				id,
				relPath,
				error: t("notPreviewable")
			});
			else setPreview({
				id,
				relPath,
				content
			});
		} catch (error) {
			setPreview({
				id,
				relPath,
				error: String(error)
			});
		}
	}, [remote, t]);
	const renderEntries = (entries, id, base) => {
		if (entries === void 0) return void 0;
		const indent = base.length === 0 ? 0 : base.split("/").length;
		return entries.map((entry) => {
			const relPath = base.length === 0 ? entry.name : `${base}/${entry.name}`;
			if (entry.type === "directory") {
				const openKey = `${id}:${relPath}`;
				const open = tree.open[openKey] ?? false;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-tree-row",
					role: "button",
					tabIndex: 0,
					onClick: () => void toggleDir(id, relPath),
					onKeyDown: (e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							toggleDir(id, relPath);
						}
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "mc-tree-indent",
							style: { width: 8 + indent * 16 }
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "mc-tree-icon",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconTriangleRightFill, {
								size: 10,
								className: `mc-chevron${open ? " mc-chevron--open" : ""}`
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "mc-tree-name",
							children: [entry.name, "/"]
						})
					]
				}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: { marginTop: 2 },
					children: renderDirectory(id, relPath)
				})] }, relPath);
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-tree-row mc-tree-file",
				role: "button",
				tabIndex: 0,
				title: relPath,
				onClick: () => void openPreview(id, relPath),
				onKeyDown: (e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault();
						openPreview(id, relPath);
					}
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "mc-tree-indent",
					style: { width: 8 + indent * 16 }
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "mc-tree-name",
					children: entry.name
				})]
			}, relPath);
		});
	};
	const renderDirectory = (id, relPath) => {
		const key = `${id}:${relPath}`;
		if (browseErrors[key] !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-skill-browse-error",
			role: "alert",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("skillBrowseFailed") }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "mc-catalog-btn",
					onClick: () => void loadDirectory(id, relPath),
					children: t("retry")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("skillErrorDetails") }), browseErrors[key]] })
			]
		});
		if (unbrowseable[key]) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "mc-skill-browse-note",
			children: t("skillBrowseUnavailable")
		});
		return renderEntries(tree.dirs[key], id, relPath) ?? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mc-tree-row",
			children: "…"
		});
	};
	/** The row the 纳入管理 confirmation is for, so the dialog can name it and
	show the directory the click will link. */
	const confirmAdoptRow = confirmAdopt === null ? void 0 : skills.find((row) => row.id === confirmAdopt);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		skills.map((skill) => {
			const open = openSkill === skill.id;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-skill",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-skill-row",
					role: "button",
					tabIndex: 0,
					"aria-expanded": open,
					onClick: () => void toggleSkill(skill.id),
					onKeyDown: (e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							toggleSkill(skill.id);
						}
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconTriangleRightFill, {
							size: 12,
							className: `mc-chevron${open ? " mc-chevron--open" : ""}`
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "mc-skill-name",
							title: t("policySourceLabel", { source: skill.policySource ?? "global" }),
							children: skill.name
						}),
						PROJECT_SKILL_SOURCES.has(skill.source ?? "") && skill.path !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "mc-source",
							title: skill.path,
							children: t("projectRootLabel", { path: projectRootForSkill(skill.path) })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "mc-skill-meta",
							children: [
								skill.mandatory && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "mc-tag",
									children: t("mandatory")
								}),
								skill.class === "on-demand" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mc-count mc-count--action",
									title: t("editSearchMetadata"),
									onClick: (e) => {
										e.stopPropagation();
										onEditSearch(skill.id);
									},
									children: t("searchMetadataButton")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PolicyChoiceControl, {
									tier: skill.class,
									disabled: busy || skill.mandatory,
									onCycle: () => onCycle([skill.id], "skill")
								}),
								!editableSkills.has(skill.id) && (skill.preset !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "mc-source",
									title: t("skillFromPresetHint", { preset: modeName(skill.preset) }),
									children: t("skillFromPreset", { preset: modeName(skill.preset) })
								}) : ADOPTABLE_SKILL_SOURCES.has(skill.source ?? "") ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mc-count mc-count--action",
									disabled: busy,
									title: t("adoptSkillHint"),
									onClick: (e) => {
										e.stopPropagation();
										setConfirmAdopt(skill.id);
									},
									children: t("adoptSkill")
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "mc-source",
									title: t(skill.source === "bundled" ? "sourceBundledHint" : "skillSourceHint"),
									children: t("skillSource", { source: sourceLabel(skill.source, t) })
								})),
								editableSkills.has(skill.id) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mc-count mc-count--action",
									disabled: busy,
									onClick: (e) => {
										e.stopPropagation();
										onEditSkill(skill.id, skill.source);
									},
									children: t("edit")
								})
							]
						})
					]
				}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-skill-body",
					children: [
						props.diagnostics?.shadowedSkills.filter((item) => item.name === skill.id).map((item, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-skill-browse-note",
							children: t("diagnosticShadowed", {
								name: item.name,
								winner: item.selectedFrom,
								hidden: item.shadowedFrom
							})
						}, `shadowed:${index}`)),
						props.diagnostics?.undocumentedSkills.filter((item) => item.name === skill.id).map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-skill-browse-note",
							children: t("diagnosticUndocumented", {
								name: item.name,
								summary: item.summary
							})
						}, "description")),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "mc-tree",
							children: renderDirectory(skill.id, "")
						})
					]
				})]
			}, skill.id);
		}),
		confirmAdopt !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mc-preview-mask",
			onClick: () => setConfirmAdopt(null),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-preview mc-confirm-dialog",
				onClick: (e) => e.stopPropagation(),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-preview-head",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "mc-preview-title",
						children: t("adoptSkillTitle", { name: confirmAdoptRow?.name ?? confirmAdopt })
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-preview-close",
						onClick: () => setConfirmAdopt(null),
						children: t("previewClose")
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-confirm-body",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("adoptSkillHint") }),
						confirmAdoptRow !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "mc-confirm-path",
							children: t("skillSource", { source: confirmAdoptRow.path ?? sourceLabel(confirmAdoptRow.source, t) })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "mc-confirm-actions",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "mc-catalog-btn",
								onClick: () => {
									const id = confirmAdopt;
									setConfirmAdopt(null);
									onAdoptSkill(id);
								},
								children: t("adoptSkill")
							})
						})
					]
				})]
			})
		}),
		preview !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mc-preview-mask",
			onClick: () => setPreview(null),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-preview",
				onClick: (e) => e.stopPropagation(),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-preview-head",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "mc-preview-title",
						children: preview.relPath
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-preview-close",
						onClick: () => setPreview(null),
						children: t("previewClose")
					})]
				}), preview.content !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "mc-preview-body",
					children: /\.md$/i.test(preview.relPath) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MarkdownFilePreview, {
						text: preview.content,
						t
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
						className: "mc-preview-plain",
						children: preview.content
					})
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "mc-preview-hint",
					children: preview.error ?? "…"
				})]
			})
		})
	] });
}
//#endregion
//#region src/client/skillUpdateBatch.ts
/** Bounded workers; writes stay sequential by default, checks can opt into concurrency. */
async function runSkillUpdateBatch(items, run, onResult, onProgress, concurrency = 1) {
	if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new RangeError("Invalid concurrency");
	let done = 0;
	let next = 0;
	async function worker() {
		while (next < items.length) {
			const item = items[next++];
			let result;
			try {
				result = {
					ok: true,
					value: await run(item)
				};
			} catch (error) {
				result = {
					ok: false,
					error
				};
			}
			onResult(item, result);
			onProgress(++done, items.length);
		}
	}
	await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
}
//#endregion
//#region src/client/skillUpdatePresentation.ts
/** Match the catalog's filtered results to installed entries, including links.
* Prefer paths so same-name skills in different roots cannot be checked by mistake.
*/
function matchesSkillCheck(entry, filtered) {
	if (filtered === void 0) return true;
	const normalize = (path) => {
		const value = path.replace(/\\/g, "/").replace(/\/$/, "");
		return /^[a-z]:\//i.test(value) ? value.toLowerCase() : value;
	};
	return filtered.some((row) => {
		if (row.kind !== "skill" || row.preset !== void 0) return false;
		if (row.path) return [entry.path, entry.target].some((path) => path !== void 0 && normalize(path) === normalize(row.path));
		return row.name === (entry.skillName ?? entry.name) && entry.root === "project" === PROJECT_SKILL_SOURCES.has(row.source ?? "");
	});
}
/** Separate a readable summary from transport/git diagnostics. */
function skillUpdateError(error) {
	const raw = error instanceof Error ? error.message : String(error);
	const cleaned = raw.replace(/^Error:\s*/, "").replace(/^capabilityPolicy\.\w+ failed:\s*/, "").replace(/^gateway\/\w+:\s*/, "");
	const [message = cleaned, ...details] = cleaned.split("\n\n[details]\n");
	const detail = details.join("\n\n") || (cleaned !== raw ? raw : void 0);
	return {
		message,
		...detail ? { detail } : {}
	};
}
//#endregion
//#region src/client/SkillUpdatePanel.tsx
function SkillUpdatePanel(props) {
	const { remote, filteredSkills, t, onUpdated, onAvailableCount } = props;
	const [rows, setRows] = (0, react.useState)([]);
	const [sourceDraft, setSourceDraft] = (0, react.useState)({});
	const [editing, setEditing] = (0, react.useState)({});
	const [phase, setPhase] = (0, react.useState)("idle");
	const [progress, setProgress] = (0, react.useState)("");
	const [progressHint, setProgressHint] = (0, react.useState)("");
	const [expanded, setExpanded] = (0, react.useState)(false);
	const [currentPath, setCurrentPath] = (0, react.useState)("");
	const running = (0, react.useRef)(false);
	const checkAll = (0, react.useCallback)(async () => {
		if (running.current) return;
		running.current = true;
		setPhase("checking");
		setProgress("");
		setProgressHint("");
		try {
			const locations = unwrap(await remote.listSkillLocations(), "capabilityPolicy.listSkillLocations").filter((entry) => matchesSkillCheck(entry, filteredSkills));
			const entries = locations.filter((entry) => entry.valid);
			setRows((previous) => {
				const selected = new Set(entries.map((entry) => entry.path));
				return [...previous.filter((row) => !selected.has(row.entry.path)), ...entries.map((entry) => ({ entry }))];
			});
			setProgress(t("skillCheckProgress", {
				done: 0,
				total: entries.length
			}));
			await runSkillUpdateBatch(entries, async (entry) => {
				setRows((previous) => previous.map((row) => row.entry.path === entry.path ? {
					...row,
					checking: true
				} : row));
				return unwrap(await remote.checkSkillUpdate(entry.name, entry.entryDir), "capabilityPolicy.checkSkillUpdate");
			}, (entry, result) => {
				const row = result.ok ? {
					entry,
					status: result.value
				} : {
					entry,
					error: skillUpdateError(result.error)
				};
				setRows((previous) => previous.map((item) => item.entry.path === entry.path ? row : item));
			}, (done, total) => setProgress(t("skillCheckProgress", {
				done,
				total
			})), 3);
			if (entries.length === 0 && locations.length > 0) setProgressHint(t("skillSkippedHint"));
			setProgress(entries.length > 0 ? "" : locations.length === 0 ? t(filteredSkills === void 0 ? "skillNoLocations" : "skillNoMatchingLocations") : t("skillSkippedInvalid", { invalid: locations.length }));
		} catch (error) {
			setProgress(skillUpdateError(error).message);
		} finally {
			running.current = false;
			setCurrentPath("");
			setPhase("idle");
		}
	}, [
		remote,
		filteredSkills,
		t
	]);
	const updateRows = (0, react.useCallback)(async (selected) => {
		if (running.current || selected.length === 0) return;
		running.current = true;
		setPhase("updating");
		setProgressHint("");
		let succeeded = 0;
		let failed = 0;
		try {
			await runSkillUpdateBatch(selected, async (row) => {
				setCurrentPath(row.entry.path);
				setProgress(t("skillUpdatingItem", {
					name: row.entry.skillName ?? row.entry.name,
					done: succeeded + failed,
					total: selected.length
				}));
				const { revision } = unwrap(await remote.updateSkillFromGitHub(row.entry.name, row.entry.entryDir), "capabilityPolicy.updateSkillFromGitHub");
				return {
					...row.status,
					name: row.entry.name,
					entryDir: row.entry.entryDir,
					status: "current",
					installedRevision: revision,
					latestRevision: revision,
					changedFiles: void 0,
					compareUrl: void 0,
					...revision !== row.status?.latestRevision ? {
						latestCommitUrl: void 0,
						latestCommitRevision: void 0,
						latestCommitSubject: void 0
					} : {}
				};
			}, (row, result) => {
				if (result.ok) succeeded++;
				else failed++;
				setRows((previous) => previous.map((item) => item.entry.path !== row.entry.path ? item : result.ok ? {
					entry: item.entry,
					status: result.value
				} : {
					...item,
					error: skillUpdateError(result.error)
				}));
			}, () => {});
			setProgress(t("skillUpdateComplete", {
				succeeded,
				failed
			}));
			onUpdated();
		} finally {
			running.current = false;
			setCurrentPath("");
			setPhase("idle");
		}
	}, [
		remote,
		t,
		onUpdated
	]);
	const changeSource = (0, react.useCallback)(async (row, unlink = false) => {
		if (running.current) return;
		running.current = true;
		setPhase("associating");
		setProgressHint("");
		setCurrentPath(row.entry.path);
		setProgress(t(unlink ? "skillUnlinking" : "skillAssociatingItem", { name: row.entry.skillName ?? row.entry.name }));
		try {
			let status;
			if (unlink) {
				unwrap(await remote.dissociateGitHubSkillSource(row.entry.name, row.entry.entryDir), "capabilityPolicy.dissociateGitHubSkillSource");
				status = {
					name: row.entry.name,
					entryDir: row.entry.entryDir,
					status: "unmanaged"
				};
			} else status = unwrap(await remote.associateGitHubSkillSource(row.entry.name, sourceDraft[row.entry.path] ?? "", row.entry.entryDir), "capabilityPolicy.associateGitHubSkillSource");
			setRows((previous) => previous.map((item) => item.entry.path === row.entry.path ? {
				entry: item.entry,
				status
			} : item));
			setEditing((previous) => ({
				...previous,
				[row.entry.path]: false
			}));
			setProgress(t(unlink ? "skillUnlinked" : "skillAssociated"));
		} catch (error) {
			setRows((previous) => previous.map((item) => item.entry.path === row.entry.path ? {
				...item,
				error: skillUpdateError(error)
			} : item));
			setProgress(t("skillSourceFailed"));
		} finally {
			running.current = false;
			setCurrentPath("");
			setPhase("idle");
		}
	}, [
		remote,
		sourceDraft,
		t
	]);
	const visibleRows = rows.filter((row) => matchesSkillCheck(row.entry, filteredSkills));
	const available = visibleRows.filter((row) => row.status?.status === "available" && row.error === void 0);
	const updatable = available.filter((row) => !row.entry.linked && !row.status?.gitManaged);
	(0, react.useEffect)(() => onAvailableCount(available.length), [available.length, onAvailableCount]);
	const busy = phase !== "idle";
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: "mc-skill-updates",
		"aria-label": t("skillUpdates"),
		"aria-busy": busy,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-skill-update-toolbar",
				children: [props.tabs, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-skill-update-head",
					children: [
						props.actions,
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-skill-toolbar-action",
							title: t("skillCheckAllHint"),
							disabled: busy,
							onClick: () => void checkAll(),
							children: t("skillCheckUpdates")
						}),
						(visibleRows.length > 0 || busy || progress) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "mc-skill-toolbar-action",
							"aria-expanded": expanded,
							onClick: () => setExpanded((value) => !value),
							children: [t(expanded ? "skillHideDetails" : "skillUpdateDetails"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
								width: "12",
								height: "12",
								viewBox: "0 0 16 16",
								fill: "none",
								"aria-hidden": "true",
								style: { transform: expanded ? "rotate(180deg)" : void 0 },
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
									d: "m4 6 4 4 4-4",
									stroke: "currentColor",
									strokeWidth: "1.5",
									strokeLinecap: "round",
									strokeLinejoin: "round"
								})
							})]
						})
					]
				})]
			}),
			expanded && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				progress && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: "mc-skill-update-status",
					role: "status",
					title: progressHint || (progress === t("skillNoLocations") ? t("skillNoLocationsHint") : progress),
					children: progress
				}),
				busy && !progress && rows.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					role: "status",
					children: t("skillChecking")
				}),
				updatable.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "mc-catalog-btn",
					disabled: busy,
					onClick: () => void updateRows(updatable),
					children: t("skillUpdateAll", { count: updatable.length })
				})
			] }),
			expanded && visibleRows.map((row) => {
				const status = row.status;
				const key = row.entry.path;
				const sourceOpen = !row.entry.linked && (status?.status === "unmanaged" || editing[key]);
				const commitUrl = status?.latestCommitUrl?.startsWith("https://github.com/") ? status.latestCommitUrl : void 0;
				const statusKey = status?.status === "current" ? "skillUpToDate" : status?.status === "available" ? "skillUpdateAvailable" : status?.status === "unmanaged" ? "skillSourceUnknownShort" : status?.status === "modified" ? row.entry.linked ? "skillDifferentShort" : "skillModifiedShort" : void 0;
				const hint = [
					status?.status === "unmanaged" ? t("skillSourceUnknown") : void 0,
					status?.status === "modified" ? t(row.entry.linked ? "skillLinkedDifferent" : "skillLocalModified") : void 0,
					row.entry.linked ? t("skillLinkedReadOnly") : status?.gitManaged ? t("skillGitManaged") : void 0,
					status?.installedRevision ? t("skillInstalledRevision", { revision: status.installedRevision.slice(0, 8) }) : void 0,
					status?.latestRevision ? t("skillLatestRevision", { revision: (status.latestCommitRevision ?? status.latestRevision).slice(0, 8) }) : void 0
				].filter(Boolean).join("\n");
				const name = row.entry.skillName ?? row.entry.name;
				const rowBusy = busy && (phase === "checking" ? row.checking === true : currentPath === key);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-skill-update-row",
					"aria-busy": rowBusy,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "mc-skill-update-result",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: name }),
								rowBusy && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									role: "status",
									children: t(phase === "checking" ? "skillChecking" : phase === "updating" ? "skillUpdating" : "skillAssociating")
								}),
								phase === "checking" && !row.checking && !row.status && !row.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("skillCheckQueued") }),
								!row.error && statusKey && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									title: hint || void 0,
									"aria-label": hint ? `${t(statusKey)}. ${hint}` : void 0,
									children: t(statusKey)
								}),
								!row.error && commitUrl && status?.latestCommitRevision && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
									className: "mc-skill-commit-link",
									href: commitUrl,
									target: "_blank",
									rel: "noopener noreferrer",
									title: status.latestCommitRevision,
									children: status.latestCommitRevision.slice(0, 8)
								}),
								!row.error && status?.status === "current" && status.latestCommitSubject && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "mc-skill-commit",
									title: status.latestCommitSubject,
									children: status.latestCommitSubject
								})
							]
						}),
						!row.entry.linked && (sourceOpen ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "url",
							disabled: busy,
							"aria-label": t("skillSourceUrl"),
							placeholder: "https://github.com/owner/repo/tree/branch/path",
							value: sourceDraft[key] ?? "",
							onChange: (event) => setSourceDraft((previous) => ({
								...previous,
								[key]: event.target.value
							}))
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-catalog-btn",
							disabled: busy || !(sourceDraft[key] ?? "").trim(),
							onClick: () => void changeSource(row),
							children: t("skillAssociateSource")
						})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-catalog-btn",
							disabled: busy,
							onClick: () => {
								setSourceDraft((previous) => ({
									...previous,
									[key]: status?.sourceUrl ?? ""
								}));
								setEditing((previous) => ({
									...previous,
									[key]: true
								}));
							},
							children: t("skillEditSource")
						})),
						!row.entry.linked && status?.status !== "unmanaged" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-catalog-btn",
							disabled: busy,
							onClick: () => void changeSource(row, true),
							children: t("skillUnlinkSource")
						}),
						status?.changedFiles && status.changedFiles.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("skillChangedFiles", { count: status.changedFiles.length }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: status.changedFiles.map((path) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: path }, path)) })] }),
						status?.compareUrl && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
							href: status.compareUrl,
							target: "_blank",
							rel: "noopener noreferrer",
							children: t("skillViewChanges")
						}),
						row.error && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							role: "alert",
							style: { whiteSpace: "pre-wrap" },
							children: [row.error.message.split(/(https:\/\/github\.com\/[^\s]+)/).map((part, index) => part.startsWith("https://github.com/") ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
								href: part,
								target: "_blank",
								rel: "noopener noreferrer",
								children: part
							}, index) : part), row.error.detail && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("skillErrorDetails") }), row.error.detail] })]
						}),
						!row.entry.linked && status?.status === "available" && !status.gitManaged && !row.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-catalog-btn",
							disabled: busy,
							onClick: () => void updateRows([row]),
							children: t("skillUpdateOne")
						}),
						row.error && !sourceOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-catalog-btn",
							disabled: busy,
							onClick: () => void (!row.entry.linked && status?.status === "available" && !status.gitManaged ? updateRows([row]) : checkAll()),
							children: t("retry")
						})
					]
				}, key);
			})
		]
	});
}
//#endregion
//#region src/client/ToolGroups.tsx
/** Server groups and tool rows; dialog state is owned by the catalog. */
function ToolGroups({ servers, openServers, busy, activeTab, needle, t, onCycle, onToggleServer, openMcpEdit, openToolDetail, openSearchEdit }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		role: "tabpanel",
		hidden: activeTab !== "tools",
		className: "mc-panel",
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mc-panel-inner",
			children: servers.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "mc-empty",
				children: needle === "" ? t("emptyTools") : t("filterNoMatch")
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: servers.map(({ server, tools }) => {
				const open = openServers.has(server);
				const counts = CAPABILITY_TIERS$1.map((cls) => ({
					cls,
					count: countByClass(tools, cls)
				}));
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-group",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-group-header",
						role: "button",
						tabIndex: 0,
						"aria-expanded": open,
						onClick: () => onToggleServer(server),
						onKeyDown: (e) => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault();
								onToggleServer(server);
							}
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconTriangleRightFill, {
								size: 12,
								className: `mc-chevron${open ? " mc-chevron--open" : ""}`
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "mc-server-name",
								children: server === "built-in" ? t("builtInGroup") : server
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "mc-server-count",
								children: t("toolCount", { count: tools.length })
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "mc-server-meta",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "mc-counts",
									children: counts.filter(({ count }) => count > 0).map(({ cls, count }) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: `mc-count mc-count--${cls}`,
										disabled: busy || !tools.some((tool) => tool.class === cls && !tool.mandatory),
										title: t("groupCycleHint", {
											from: t(TIER_LABEL_KEYS[cls]),
											to: t(TIER_LABEL_KEYS[NEXT_TIER[cls]])
										}),
										"aria-label": t("groupCycleHint", {
											from: t(TIER_LABEL_KEYS[cls]),
											to: t(TIER_LABEL_KEYS[NEXT_TIER[cls]])
										}),
										onKeyDown: (event) => event.stopPropagation(),
										onClick: (event) => {
											event.stopPropagation();
											onCycle(tools.filter((tool) => tool.class === cls && !tool.mandatory).map((tool) => tool.id), "tool");
										},
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: `mc-dot mc-dot--${cls}`,
												"aria-hidden": "true"
											}),
											t(TIER_LABEL_KEYS[cls]),
											" ",
											count
										]
									}, cls))
								}), server !== "built-in" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mc-count mc-count--action",
									disabled: busy,
									onClick: (e) => {
										e.stopPropagation();
										openMcpEdit(server);
									},
									children: t("edit")
								})]
							})
						]
					}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-tools",
						children: tools.map((tool) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "mc-tool",
							title: `${tool.classLabel ?? tool.class} · ${tool.policySource ?? "global"}`,
							role: "button",
							tabIndex: 0,
							"aria-label": tool.name,
							onClick: () => void openToolDetail(tool.id),
							onKeyDown: (e) => {
								if (e.key === "Enter" || e.key === " ") {
									e.preventDefault();
									openToolDetail(tool.id);
								}
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "mc-tool-name",
								title: tool.name,
								children: server !== "built-in" && tool.name.startsWith(`mcp__${server}__`) ? tool.name.slice(`mcp__${server}__`.length) : tool.name
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "mc-tool-meta",
								children: [
									tool.mandatory && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "mc-tag",
										children: t("mandatory")
									}),
									tool.class === "on-demand" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "mc-count mc-count--action",
										title: t("editSearchMetadata"),
										onClick: (e) => {
											e.stopPropagation();
											openSearchEdit(tool.id, "tool");
										},
										children: t("searchMetadataButton")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PolicyChoiceControl, {
										tier: tool.class,
										disabled: busy || tool.mandatory,
										onCycle: () => onCycle([tool.id], "tool")
									})
								]
							})]
						}, tool.id))
					})]
				}, server);
			}) })
		})
	});
}
//#endregion
//#region src/client/CapabilityCatalog.tsx
function CapabilityCatalog(props) {
	const { remote, snapshot, diagnostics, openServers, busy, activeTab, t, onTabChange, onToggleServer, onCycle, onRefresh, onRefreshMcp, onNotice } = props;
	const modeContext = (0, react.useContext)(CapabilityModeContext);
	const modeName = modeContext.modeName;
	const pluginUpdate = usePluginUpdate(remote);
	const { updateStatus, updatePhase, setUpdateDialogOpen } = pluginUpdate;
	/** Name filter, shared by both tabs: it narrows whichever list is shown. */
	const [filter, setFilter] = (0, react.useState)("");
	const nameFilter = compileNameFilter(filter);
	const needle = nameFilter.needle;
	const shownRows = filterRows(snapshot.rows, nameFilter, {
		builtIn: t("builtInGroup"),
		source: (source) => sourceLabel(source, t),
		preset: modeName
	});
	const { servers, skills } = groupRows(shownRows);
	const { presetSkills, presetGroups, projectSkills, globalSkills } = splitSkillGroups(skills);
	const [skillTab, setSkillTab] = (0, react.useState)("global");
	const statRows = activeTab === "tools" ? shownRows.filter((r) => r.kind === "tool") : skillTab === "project" ? projectSkills : skillTab === "preset" ? presetSkills : globalSkills;
	const summary = CAPABILITY_TIERS$1.map((cls) => ({
		cls,
		count: countByClass(statRows, cls)
	}));
	/** Tool-detail modal: one schema popup at a time. */
	const [toolDetail, setToolDetail] = (0, react.useState)(null);
	/** Fetch and show the model-facing tool definition (name/description/parameters). */
	const openToolDetail = (0, react.useCallback)(async (id) => {
		setToolDetail({
			id,
			status: "loading"
		});
		try {
			const detail = unwrap(await remote.getDetail(id), "capabilityPolicy.getDetail");
			setToolDetail(detail === void 0 ? {
				id,
				status: "error",
				message: t("detailNotFound")
			} : {
				id,
				status: "ready",
				detail
			});
		} catch (error) {
			setToolDetail({
				id,
				status: "error",
				message: String(error)
			});
		}
	}, [remote, t]);
	const catalog = useCatalogDocs(remote, t, onNotice);
	const { openCatalogDocs } = catalog;
	const [searchEdit, setSearchEdit] = (0, react.useState)(null);
	const [searchDescription, setSearchDescription] = (0, react.useState)("");
	const [searchSaving, setSearchSaving] = (0, react.useState)(false);
	const openSearchEdit = (0, react.useCallback)(async (id, kind) => {
		setSearchEdit({
			status: "loading",
			id,
			kind
		});
		try {
			const metadata = unwrap(await remote.getSearchMetadata(id, kind), "capabilityPolicy.getSearchMetadata");
			if (metadata === void 0) throw new Error(t("detailNotFound"));
			setSearchDescription(metadata.description ?? metadata.defaultDescription);
			setSearchEdit({
				status: "ready",
				id,
				kind,
				metadata
			});
		} catch (error) {
			setSearchEdit({
				status: "error",
				id,
				kind,
				message: String(error)
			});
		}
	}, [remote, t]);
	const saveSearchEdit = (0, react.useCallback)(async () => {
		if (searchEdit === null || searchEdit.status !== "ready") return;
		setSearchSaving(true);
		try {
			unwrap(await remote.updateSearchMetadata({
				id: searchEdit.id,
				kind: searchEdit.kind,
				description: searchDescription
			}), "capabilityPolicy.updateSearchMetadata");
			setSearchEdit(null);
			onNotice(t("searchMetadataSaved"));
		} catch (error) {
			setSearchEdit({
				...searchEdit,
				message: String(error)
			});
		} finally {
			setSearchSaving(false);
		}
	}, [
		searchEdit,
		searchDescription,
		remote,
		onNotice,
		t
	]);
	/** 注册能力 modal; its default sub-tab follows `activeTab`. */
	const [registerOpen, setRegisterOpen] = (0, react.useState)(false);
	/** 编辑 target; at most one is set. */
	const [editMcp, setEditMcp] = (0, react.useState)(void 0);
	const [editSkill, setEditSkill] = (0, react.useState)(void 0);
	const [skillUpdatesAvailable, setSkillUpdatesAvailable] = (0, react.useState)(0);
	/**
	* Skill directories registered under the skill root. Only those can be
	* edited: a project or bundled skill has no row to repoint, so its row gets
	* no 编辑 button rather than a button that always fails.
	*/
	const [editableSkills, setEditableSkills] = (0, react.useState)(/* @__PURE__ */ new Set());
	const skillSignature = skills.map((skill) => `${skill.id}\u0000${skill.source ?? ""}`).join("");
	(0, react.useEffect)(() => {
		let cancelled = false;
		(async () => {
			try {
				const rows = unwrap(await remote.listSkillLocations(), "capabilityPolicy.listSkillLocations");
				if (!cancelled) setEditableSkills(new Set(rows.map((row) => row.skillName ?? row.name)));
			} catch {}
		})();
		return () => {
			cancelled = true;
		};
	}, [remote, skillSignature]);
	/** Open the 编辑 form for the MCP server behind a Tools-tab group header. */
	const openMcpEdit = (0, react.useCallback)(async (serverName) => {
		try {
			const found = unwrap(await remote.listLocations(), "capabilityPolicy.listLocations").find((row) => row.serverName === serverName);
			if (found === void 0) {
				onNotice(t("notEditable"));
				return;
			}
			setEditMcp(found);
		} catch (e) {
			onNotice(String(e));
		}
	}, [
		remote,
		t,
		onNotice
	]);
	/**
	* Adopt a skill that dsh discovered from a user-level root this plugin reads
	* but does not manage: link its own directory into the user root so it becomes
	* an editable entry. The content is untouched.
	*/
	const adoptSkill = (0, react.useCallback)(async (name) => {
		try {
			const entry = unwrap(await remote.adoptSkillLocation(name), "capabilityPolicy.adoptSkillLocation");
			onNotice(t("skillAdopted", { path: entry }));
			onRefresh();
		} catch (e) {
			onNotice(String(e));
		}
	}, [
		remote,
		t,
		onNotice,
		onRefresh
	]);
	/**
	* Open the 编辑 form for a managed skill entry. `name` is the skill's declared
	* name, which is what the row and the panel address it by — an entry is
	* matched on that rather than on its own, possibly different, name. A bare
	* name can exist in both the user root and a project root, so the row's source
	* decides which entry the click meant; without it we fall back to the first
	* match.
	*/
	const openSkillEdit = (0, react.useCallback)(async (name, source) => {
		try {
			const rows = unwrap(await remote.listSkillLocations(), "capabilityPolicy.listSkillLocations");
			const wanted = PROJECT_SKILL_SOURCES.has(source ?? "") ? "project" : "user";
			const named = rows.filter((row) => (row.skillName ?? row.name) === name);
			const found = named.find((row) => row.root === wanted) ?? named[0];
			if (found === void 0) {
				onNotice(t("notEditable"));
				return;
			}
			setEditSkill(found);
		} catch (e) {
			onNotice(String(e));
		}
	}, [
		remote,
		t,
		onNotice
	]);
	const hasUpdate = !!updateStatus?.updateAvailable && updatePhase !== "done";
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-heading-row",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: "mc-heading",
				children: t("title")
			}), props.presetPicker]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "mc-desc",
			children: t("desc")
		}),
		(updatePhase === "done" || updateStatus?.updateAvailable && !updateStatus.updatable && updateStatus.reason !== "local") && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-update-status",
			role: "status",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: updatePhase === "done" ? t(updateStatus?.reason === "local" ? "pluginSwitched" : "pluginUpdated") : t("updateAvailable", { version: updateStatus?.latest ?? "" }) }), updatePhase !== "done" && updateStatus?.updateAvailable && !updateStatus.updatable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(updateStatus.reason === "non-registry" ? "pluginNonRegistrySource" : "pluginProfileUnavailable") })]
		}),
		diagnostics?.brokenPresets.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
			className: "mc-mode-failure",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: t("modeLoadFailed", { mode: modeName(item.id) }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-mode-failure-body",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: item.reason }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "mc-catalog-btn",
					disabled: busy,
					onClick: onRefresh,
					children: t("retry")
				})]
			})]
		}, item.id)),
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-tabs",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-tab-group",
				role: "tablist",
				"aria-label": t("title"),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					role: "tab",
					className: "mc-tab",
					"aria-selected": activeTab === "tools",
					"data-active": activeTab === "tools" ? "true" : void 0,
					onClick: () => onTabChange("tools"),
					children: t("toolsGroup")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					role: "tab",
					className: "mc-tab",
					"aria-selected": activeTab === "skills",
					"data-active": activeTab === "skills" ? "true" : void 0,
					onClick: () => onTabChange("skills"),
					children: [t("skillsGroup"), skillUpdatesAvailable > 0 ? ` · ${skillUpdatesAvailable}` : ""]
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-heading-actions",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-text-btn",
						onClick: () => setRegisterOpen(true),
						children: t("registerCapability")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-text-btn",
						onClick: () => void openCatalogDocs(),
						children: t("viewCatalog")
					}),
					hasUpdate ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mc-text-btn mc-update-link",
						disabled: updatePhase === "installing",
						onClick: () => setUpdateDialogOpen(true),
						children: t("updateToVersion", { version: updateStatus.latest })
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "mc-version",
						title: PLUGIN_TITLE,
						children: ["v", PLUGIN_VERSION]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
						className: "mc-feedback-link",
						href: "https://github.com/PKUfudawei/dsh-capability-menu",
						target: "_blank",
						rel: "noopener noreferrer",
						children: t("feedback")
					})
				]
			})]
		}),
		snapshot.rows.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-filter",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				type: "search",
				value: filter,
				placeholder: t("filterByName"),
				"aria-label": t("filterByName"),
				title: t("filterHint"),
				onChange: (e) => setFilter(e.target.value)
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "mc-summary",
				children: summary.map(({ cls, count }) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: `mc-chip mc-chip--${cls}`,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: `mc-dot mc-dot--${cls}`,
							"aria-hidden": "true"
						}),
						t(TIER_LABEL_KEYS[cls]),
						" ",
						count
					]
				}, cls))
			})]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ToolGroups, {
			servers,
			openServers,
			busy,
			activeTab,
			needle,
			t,
			onCycle,
			onToggleServer,
			openMcpEdit,
			openToolDetail,
			openSearchEdit
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			role: "tabpanel",
			hidden: activeTab !== "skills",
			className: `mc-panel${skills.length > 0 ? " mc-panel--tight" : ""}`,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "mc-panel-inner",
				children: !snapshot.rows.some((row) => row.kind === "skill") ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "mc-empty",
					children: needle === "" ? t("emptySkills") : t("filterNoMatch")
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkillUpdatePanel, {
					remote,
					filteredSkills: needle === "" ? void 0 : skills,
					t,
					onUpdated: onRefresh,
					onAvailableCount: setSkillUpdatesAvailable,
					tabs: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-tab-group",
						role: "tablist",
						"aria-label": t("skillsGroup"),
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								className: "mc-tab",
								"aria-selected": skillTab === "global",
								"data-active": skillTab === "global" ? "true" : void 0,
								onClick: () => setSkillTab("global"),
								children: t("globalSkills")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								className: "mc-tab",
								"aria-selected": skillTab === "project",
								"data-active": skillTab === "project" ? "true" : void 0,
								onClick: () => setSkillTab("project"),
								children: t("projectSkills")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								className: "mc-tab",
								"aria-selected": skillTab === "preset",
								"data-active": skillTab === "preset" ? "true" : void 0,
								onClick: () => setSkillTab("preset"),
								children: t("presetSkills")
							})
						]
					})
				}), skillTab === "global" ? globalSkills.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkillList, {
					skills: globalSkills,
					diagnostics,
					remote,
					busy,
					t,
					onCycle,
					editableSkills,
					onEditSkill: openSkillEdit,
					onAdoptSkill: adoptSkill,
					onEditSearch: (id) => void openSearchEdit(id, "skill")
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "mc-empty",
					children: t(needle === "" ? "emptyGlobalSkills" : "filterNoMatch")
				}) : skillTab === "project" ? projectSkills.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkillList, {
					skills: projectSkills,
					diagnostics,
					remote,
					busy,
					t,
					onCycle,
					editableSkills,
					onEditSkill: openSkillEdit,
					onAdoptSkill: adoptSkill,
					onEditSearch: (id) => void openSearchEdit(id, "skill")
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "mc-empty",
					children: t(needle === "" ? "emptyProjectSkills" : "filterNoMatch")
				}) : presetGroups.length > 0 ? presetGroups.map(([preset, group]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "mc-skill-group",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-skill-group-title",
						title: preset,
						children: modeName(preset)
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkillList, {
						skills: group,
						diagnostics,
						remote,
						busy,
						t,
						onCycle,
						editableSkills,
						onEditSkill: openSkillEdit,
						onAdoptSkill: adoptSkill,
						onEditSearch: (id) => void openSearchEdit(id, "skill")
					})]
				}, preset)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "mc-empty",
					children: t(needle === "" ? "emptyPresetSkills" : "filterNoMatch")
				})] })
			})
		}),
		toolDetail !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mc-preview-mask",
			onClick: () => setToolDetail(null),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-preview",
				onClick: (e) => e.stopPropagation(),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-preview-head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "mc-preview-title",
							children: toolDetail.detail?.name ?? toolDetail.id
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-preview-close",
							onClick: () => setToolDetail(null),
							children: t("previewClose")
						})]
					}),
					toolDetail.status === "loading" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-preview-hint",
						children: "…"
					}),
					toolDetail.status === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-preview-hint",
						children: toolDetail.message
					}),
					toolDetail.status === "ready" && toolDetail.detail !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-preview-body",
						children: [toolDetail.detail.description.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "mc-tool-description",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MarkdownPreview, {
								text: toolDetail.detail.description,
								t
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
							className: "mc-preview-plain",
							children: JSON.stringify({
								type: "function",
								function: {
									name: toolDetail.detail.name,
									parameters: toolDetail.detail.parameters
								}
							}, null, 2)
						})]
					})
				]
			})
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PluginUpdateDialog, {
			update: pluginUpdate,
			t
		}),
		searchEdit !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mc-preview-mask",
			onClick: () => setSearchEdit(null),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-preview mc-search-dialog",
				onClick: (e) => e.stopPropagation(),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-preview-head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "mc-preview-title",
							children: [
								t("editSearchMetadata"),
								" · ",
								searchEdit.id
							]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-preview-close",
							onClick: () => setSearchEdit(null),
							children: t("previewClose")
						})]
					}),
					searchEdit.status === "loading" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-preview-hint",
						children: "…"
					}),
					searchEdit.status === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-preview-hint",
						children: searchEdit.message
					}),
					searchEdit.status === "ready" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "mc-confirm-body",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "mc-search-field",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "mc-search-label-row",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: "mc-search-description",
										children: t("searchDescription")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										id: "mc-search-description-note",
										children: t("searchMetadataNote")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
									id: "mc-search-description",
									"aria-describedby": "mc-search-description-note",
									value: searchDescription,
									maxLength: searchEdit.metadata?.maxChars,
									disabled: searchSaving,
									onChange: (e) => setSearchDescription(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "mc-search-hint",
								children: [
									searchDescription.length,
									"/",
									searchEdit.metadata?.maxChars
								]
							}),
							searchEdit.message !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "mc-error",
								children: searchEdit.message
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "mc-confirm-actions",
								children: [searchDescription !== searchEdit.metadata?.defaultDescription && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mc-preview-close mc-search-restore",
									disabled: searchSaving,
									title: t("searchMetadataRestoreHint"),
									onClick: () => setSearchDescription(searchEdit.metadata?.defaultDescription ?? ""),
									children: t("searchMetadataRestore")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mc-preview-close",
									disabled: searchSaving,
									onClick: () => void saveSearchEdit(),
									children: t("searchMetadataSave")
								})]
							})
						]
					})
				]
			})
		}),
		(registerOpen || editMcp !== void 0 || editSkill !== void 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LocationModal, {
			remote,
			t,
			defaultKind: activeTab === "skills" ? "skill" : "mcp",
			...editMcp !== void 0 ? { editMcp } : {},
			...editSkill !== void 0 ? { editSkill } : {},
			onClose: () => {
				setRegisterOpen(false);
				setEditMcp(void 0);
				setEditSkill(void 0);
			},
			onChanged: (notice, refreshMcpServer) => {
				if (refreshMcpServer !== void 0) onRefreshMcp(refreshMcpServer);
				else onRefresh();
				if (notice !== void 0) onNotice(notice);
			}
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CatalogDocsDialog, {
			catalog,
			t,
			remote,
			preset: modeContext.preset,
			modeLabel: modeName(modeContext.preset),
			rows: snapshot.rows,
			saves: props.saves
		})
	] });
}
//#endregion
//#region src/client/current-preset.ts
/** A stable primitive snapshot for React; ambiguous/unresolved navigation is read-only. */
function currentPresetKey(sessions) {
	const active = Object.values(sessions.getSnapshot().byId).filter((row) => (row.retainedBy.mainView ?? 0) > 0);
	if (active.length !== 1) return null;
	const preset = active[0].projectionValues?.agentPreset;
	return typeof preset === "string" && preset.trim() ? JSON.stringify([active[0].id, preset]) : null;
}
//#endregion
//#region src/client/revalidate.ts
/**
* When to re-read the catalog, and how often to look — the decisions behind the
* management page keeping itself fresh, kept as pure functions.
*
* Wiring lives in `CapabilitySection.tsx` (timers, the `visibilitychange`
* listener, the two subscriptions); everything that could be got wrong lives
* here, where a test can reach it. This repo has no DOM harness.
*/
/**
* How often a visible, idle page asks the host for its catalog version.
*
* This is the resolution of the one case nothing on the wire announces — a file
* dropped into an already-registered skill directory — so it doubles as "how
* long will I stare at a stale list after an agent changes something next to
* me". 5s keeps that from being annoying; the cost is one tiny request per tick,
* and only while this settings page is on screen.
*/
const POLL_INTERVAL_MS = 5e3;
/** Ceiling for the failure backoff, so a long outage does not spin. */
const POLL_BACKOFF_MAX_MS = 6e4;
/**
* How long one version sample may take before it is treated as a failure.
*
* Without this, a request that neither resolves nor rejects would end the poll
* for good: the next tick is only scheduled after the current one settles, and
* nothing else restarts the effect while the page stays visible and idle.
*/
const POLL_SAMPLE_TIMEOUT_MS = 15e3;
/**
* Delay before the next version poll.
*
* `failures` is the run of consecutive failures ending at this decision: 0
* means the last sample succeeded and the plain interval applies, otherwise the
* delay doubles until it hits the ceiling. This is what turns "the carrier
* died" from a hot loop into a slow retry that heals itself when it comes back.
*/
function pollDelayMs(failures) {
	if (!Number.isFinite(failures) || failures <= 0) return POLL_INTERVAL_MS;
	return Math.min(POLL_INTERVAL_MS * 2 ** failures, POLL_BACKOFF_MAX_MS);
}
/**
* Whether a version sample means the catalog moved under the page.
*
* Deliberately `!==` rather than `>`: the counter is in-process, so it restarts
* from zero when the plugin reloads, and a plain "greater than" test would sit
* there believing a fresh host was the same host. `undefined` (nothing sampled
* yet) only records — the page has just read the snapshot, and re-reading it
* because it has no baseline would be busywork.
*/
function versionChanged(seen, current) {
	return seen !== void 0 && seen !== current;
}
/**
* The value of `work`, or a rejection if it has not settled within `ms`.
*
* Used so a carrier that accepts a request and then goes quiet degrades into
* the same retry path as a carrier that refuses one.
*/
function withDeadline(work, ms) {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => reject(/* @__PURE__ */ new Error(`timed out after ${ms}ms`)), ms);
		work.then((value) => {
			clearTimeout(timer);
			resolve(value);
		}, (error) => {
			clearTimeout(timer);
			reject(error);
		});
	});
}
/** Whether a signal may act now, or has to be parked until the page is idle. */
function canRevalidate(gate) {
	return gate.visible && gate.ready && !gate.busy && !gate.rebuilding;
}
//#endregion
//#region src/client/useCapabilityCatalog.ts
/**
* Whether the document is visible. A hidden settings tab does no polling and
* takes no re-reads; coming back is itself a revalidation trigger.
*/
function useDocumentVisible() {
	const [visible, setVisible] = (0, react.useState)(true);
	(0, react.useEffect)(() => {
		const update = () => setVisible(document.visibilityState !== "hidden");
		update();
		document.addEventListener("visibilitychange", update);
		return () => document.removeEventListener("visibilitychange", update);
	}, []);
	return visible;
}
/** Own catalog reads, optimistic tier edits, and revalidation for one mounted mode. */
function useCapabilityCatalog(props) {
	const { remote, t, subscribeSignals } = props;
	const scopeView = (0, react.useContext)(CapabilityModeContext);
	const [state, setState] = (0, react.useState)(() => {
		return { status: "loading" };
	});
	const stateRef = (0, react.useRef)(state);
	const expectedTiers = (0, react.useRef)(/* @__PURE__ */ new Map());
	stateRef.current = state;
	const alive = (0, react.useRef)(true);
	const saveQueue = props.policySaves.forPreset(scopeView.preset);
	(0, react.useSyncExternalStore)(props.policySaves.subscribe, props.policySaves.getSnapshot, props.policySaves.getSnapshot);
	const busy = saveQueue.dirty;
	const [notice, setNotice] = (0, react.useState)(null);
	const [diagnostics, setDiagnostics] = (0, react.useState)(null);
	const [retryMcp, setRetryMcp] = (0, react.useState)(null);
	const queuedMcpRefresh = (0, react.useRef)(null);
	const [openServers, setOpenServers] = (0, react.useState)(/* @__PURE__ */ new Set());
	const [activeTab, setActiveTab] = (0, react.useState)("tools");
	const readGeneration = (0, react.useRef)(0);
	const reload = (0, react.useCallback)(async () => {
		const generation = ++readGeneration.current;
		const saveVersion = props.policySaves.getSnapshot();
		try {
			const revision = saveQueue.revision;
			const snapshot = await loadSnapshot(remote);
			if (!alive.current || generation !== readGeneration.current || saveVersion !== props.policySaves.getSnapshot() || revision !== saveQueue.revision) return;
			if (saveQueue.dirty) {
				const pending = new Map(saveQueue.choices.map((choice) => [choice.id, choice.tier]));
				stateRef.current = {
					status: "ready",
					snapshot: {
						...snapshot,
						rows: snapshot.rows.map((row) => pending.has(row.id) ? {
							...row,
							class: pending.get(row.id),
							classLabel: void 0
						} : row)
					}
				};
				setState(stateRef.current);
				return;
			}
			const overridden = snapshot.rows.filter((row) => expectedTiers.current.has(row.id) && expectedTiers.current.get(row.id) !== row.class);
			if (expectedTiers.current.size) {
				setNotice(overridden.length ? t("cycleOverridden", { count: overridden.length }) : null);
				expectedTiers.current.clear();
			}
			stateRef.current = {
				status: "ready",
				snapshot
			};
			setState(stateRef.current);
		} catch (e) {
			if (!alive.current || generation !== readGeneration.current || saveVersion !== props.policySaves.getSnapshot()) return;
			setState((prev) => prev.status === "ready" ? prev : {
				status: "error",
				message: String(e)
			});
			setNotice(String(e));
		}
	}, [
		remote,
		saveQueue,
		t,
		props.policySaves
	]);
	(0, react.useEffect)(() => {
		reload();
	}, [reload, scopeView?.revision]);
	(0, react.useEffect)(() => {
		if (remote.getDiagnostics === void 0) return;
		let cancelled = false;
		remote.getDiagnostics().then((result) => {
			if (!cancelled && result.ok) setDiagnostics(result.value);
		}).catch((error) => {
			console.warn("[capability-menu] diagnostics unavailable:", error);
		});
		return () => {
			cancelled = true;
		};
	}, [remote]);
	const [refreshing, setRefreshing] = (0, react.useState)(false);
	/**
	* Rebuild the host catalog, then re-read the classification list. Used after
	* registering a new source so the list reflects it without waiting for the
	* scheduler's debounce window.
	*/
	const refreshCatalog = (0, react.useCallback)(async () => {
		if (refreshing || saveQueue.dirty) return;
		setRefreshing(true);
		setRetryMcp(null);
		try {
			if (remote !== void 0) await withTransientRetry(async () => unwrap(await remote.refresh(), "capabilityPolicy.refresh"));
			await reload();
			if (remote.getDiagnostics !== void 0) {
				const result = unwrap(await remote.getDiagnostics(), "capabilityPolicy.getDiagnostics");
				setDiagnostics(result);
			}
			setNotice(null);
		} catch (e) {
			console.error("[capability-menu] refresh failed:", e);
			setNotice(t("refreshFailed"));
		} finally {
			setRefreshing(false);
		}
	}, [
		refreshing,
		remote,
		reload,
		t,
		saveQueue
	]);
	/**
	* A new MCP row is persisted before dsh applies it and registers its tools.
	* Wait for that asynchronous host reload instead of taking one snapshot too
	* early and requiring the operator to leave and reopen this settings page.
	*/
	const refreshRegisteredMcp = (0, react.useCallback)(async (serverName) => {
		if (refreshing) {
			queuedMcpRefresh.current = serverName;
			return;
		}
		if (remote === void 0) return;
		setRefreshing(true);
		setRetryMcp(null);
		try {
			await withTransientRetry(async () => unwrap(await remote.refresh(), "capabilityPolicy.refresh"));
			const snapshot = await waitForMcpTools(remote, serverName, [
				250,
				500,
				750,
				1e3,
				1e3,
				1e3,
				1e3,
				1e3,
				1e3
			]);
			if (snapshot !== void 0 && !saveQueue.dirty) {
				setState({
					status: "ready",
					snapshot
				});
				setNotice(null);
				setRetryMcp(null);
			} else {
				setNotice(t("mcpToolsPending", { name: serverName }));
				setRetryMcp(serverName);
			}
		} catch (e) {
			console.error("[capability-menu] MCP refresh failed:", e);
			setNotice(t("refreshFailed"));
			setRetryMcp(serverName);
		} finally {
			setRefreshing(false);
		}
	}, [
		refreshing,
		remote,
		t,
		saveQueue
	]);
	(0, react.useEffect)(() => {
		if (refreshing || queuedMcpRefresh.current === null) return;
		const serverName = queuedMcpRefresh.current;
		queuedMcpRefresh.current = null;
		refreshRegisteredMcp(serverName);
	}, [refreshing, refreshRegisteredMcp]);
	const toggleServer = (0, react.useCallback)((server) => {
		setOpenServers((prev) => {
			const next = new Set(prev);
			if (next.has(server)) next.delete(server);
			else next.add(server);
			return next;
		});
	}, []);
	const visible = useDocumentVisible();
	const [pendingSignal, setPendingSignal] = (0, react.useState)(false);
	const seenVersion = (0, react.useRef)(void 0);
	const pollFailures = (0, react.useRef)(0);
	const gate = (0, react.useRef)({
		visible: true,
		ready: false,
		busy: false,
		rebuilding: false
	});
	(0, react.useEffect)(() => {
		gate.current = {
			visible,
			ready: state.status === "ready",
			busy,
			rebuilding: refreshing
		};
	});
	/**
	* A signal that the host catalog may have moved. Runs now when the page is
	* idle; otherwise parks until it is, so a signal that lands mid-click is
	* never dropped (and never repaints the row under the cursor).
	*/
	const onExternalSignal = (0, react.useCallback)(() => {
		if (canRevalidate(gate.current)) refreshCatalog();
		else setPendingSignal(true);
	}, [refreshCatalog]);
	(0, react.useEffect)(() => {
		return subscribeSignals(onExternalSignal);
	}, [subscribeSignals, onExternalSignal]);
	(0, react.useEffect)(() => {
		if (!pendingSignal) return;
		if (!canRevalidate({
			visible,
			ready: state.status === "ready",
			busy,
			rebuilding: refreshing
		})) return;
		setPendingSignal(false);
		refreshCatalog();
	}, [
		pendingSignal,
		visible,
		state.status,
		busy,
		refreshing,
		refreshCatalog
	]);
	(0, react.useEffect)(() => {
		if (!visible || state.status !== "ready" || busy || refreshing) return;
		let stopped = false;
		let timer;
		const tick = async () => {
			try {
				const version = unwrap(await withDeadline(remote.catalogVersion(), POLL_SAMPLE_TIMEOUT_MS), "capabilityPolicy.catalogVersion");
				pollFailures.current = 0;
				if (versionChanged(seenVersion.current, version)) {
					seenVersion.current = version;
					await reload();
				}
			} catch {
				pollFailures.current += 1;
			}
			if (!stopped) timer = setTimeout(() => void tick(), pollDelayMs(pollFailures.current));
		};
		timer = setTimeout(() => void tick(), 0);
		return () => {
			stopped = true;
			if (timer !== void 0) clearTimeout(timer);
		};
	}, [
		visible,
		state.status,
		busy,
		refreshing,
		remote,
		reload
	]);
	(0, react.useEffect)(() => {
		alive.current = true;
		return () => {
			alive.current = false;
			saveQueue.flush();
		};
	}, [saveQueue]);
	(0, react.useEffect)(() => {
		if (!busy && saveQueue.revision > 0) reload();
	}, [
		busy,
		saveQueue,
		reload
	]);
	return {
		remote,
		t,
		state,
		busy,
		saveQueue,
		notice,
		retryMcp,
		refreshing,
		refreshRegisteredMcp,
		reload,
		diagnostics,
		openServers,
		activeTab,
		setActiveTab,
		toggleServer,
		cycleClass: (0, react.useCallback)((ids, kind) => {
			const current = stateRef.current;
			if (!ids.length || current.status !== "ready") return;
			const changes = ids.flatMap((id) => {
				const row = current.snapshot.rows.find((row) => row.id === id);
				return row && !row.mandatory ? [{
					kind: kind === "skill" ? "skills" : "tools",
					id,
					tier: NEXT_TIER[row.class]
				}] : [];
			});
			if (!changes.length) return;
			const tiers = new Map(changes.map((change) => [change.id, change.tier]));
			for (const change of changes) expectedTiers.current.set(change.id, change.tier);
			stateRef.current = {
				status: "ready",
				snapshot: {
					...current.snapshot,
					rows: current.snapshot.rows.map((row) => tiers.has(row.id) ? {
						...row,
						class: tiers.get(row.id),
						classLabel: void 0
					} : row)
				}
			};
			setState(stateRef.current);
			saveQueue.enqueue(changes);
		}, [saveQueue]),
		refreshCatalog,
		setNotice
	};
}
//#endregion
//#region src/client/SkillSyncDialog.tsx
function SkillSyncDialog({ remote, source, modeNames, saves, t }) {
	const [open, setOpen] = (0, react.useState)(false);
	const [targets, setTargets] = (0, react.useState)([]);
	const [preview, setPreview] = (0, react.useState)(null);
	const [busy, setBusy] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)("");
	const [done, setDone] = (0, react.useState)(false);
	const dialog = (0, react.useRef)(null);
	(0, react.useEffect)(() => {
		if (open) dialog.current?.showModal();
	}, [open]);
	const ids = modeNames.ids.filter((id) => id !== source);
	const run = async (confirm) => {
		setBusy(true);
		setError("");
		try {
			await saves.flush();
			if (saves.dirty || saves.failures.length) throw new Error(t("syncSaveFirst"));
			if (confirm && preview) {
				unwrapMessage$1(await remote.syncSkills(source, targets, preview.revision));
				setDone(true);
				setOpen(false);
			} else setPreview(unwrapMessage$1(await remote.previewSkillSync(source, targets)));
		} catch (error) {
			setError(String(error));
			setPreview(null);
		} finally {
			setBusy(false);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "mc-heading-actions",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mc-text-btn",
			onClick: () => {
				setOpen(true);
				setTargets([]);
				setPreview(null);
				setError("");
				setDone(false);
			},
			children: t("syncSkills")
		}), done && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			role: "status",
			children: t("syncComplete")
		})]
	}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dialog", {
		ref: dialog,
		className: "mc-sync-dialog",
		"aria-labelledby": "mc-sync-title",
		onCancel: (event) => {
			if (busy) event.preventDefault();
			else setOpen(false);
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				id: "mc-sync-title",
				children: t("syncSkills")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("syncHelp", { mode: modeNames.name(source) }) }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
				disabled: busy,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("legend", { children: t("syncTargets") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						type: "checkbox",
						checked: ids.length > 0 && targets.length === ids.length,
						onChange: (event) => {
							setTargets(event.target.checked ? ids : []);
							setPreview(null);
						}
					}), t("syncAll")] }),
					ids.map((id) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						type: "checkbox",
						checked: targets.includes(id),
						onChange: (event) => {
							setTargets(event.target.checked ? [...targets, id] : targets.filter((value) => value !== id));
							setPreview(null);
						}
					}), modeNames.name(id)] }, id))
				]
			}),
			preview && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: preview.targets.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
				open: true,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("summary", { children: [
						modeNames.name(row.preset),
						" — ",
						t("syncCounts", {
							resident: row.counts.resident,
							demand: row.counts["on-demand"],
							disabled: row.counts.disabled,
							changed: row.changes.filter((change) => change.before !== change.after).length
						})
					] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: row.changes.filter((change) => change.before !== change.after).map((change) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", { children: [
						change.id,
						": ",
						t(change.before),
						" → ",
						t(change.after)
					] }, change.id)) }),
					row.skipped.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("syncSkipped", { names: row.skipped.join(", ") }) })
				]
			}, row.preset)) }),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "mc-error",
				role: "alert",
				children: error
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-heading-actions",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					disabled: busy,
					onClick: () => setOpen(false),
					children: t("previewClose")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					disabled: busy || targets.length === 0,
					onClick: () => void run(preview !== null),
					children: t(preview ? "syncConfirm" : "syncPreview")
				})]
			})
		]
	})] });
}
//#endregion
//#region src/client/CapabilitySection.tsx
function CapabilitySection(props) {
	const { remoteMount, t } = props;
	const state = (0, react.useSyncExternalStore)(remoteMount.subscribe, remoteMount.getSnapshot, remoteMount.getSnapshot);
	if (state.status === "ready") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionCapabilitySection, {
		...props,
		remote: state.remote
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
		className: "mc-section",
		children: state.status === "loading" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
			className: "mc-empty",
			children: [t("desc"), "…"]
		}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: "mc-error",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: state.error })
		})
	});
}
function SessionCapabilitySection(props) {
	(0, react.useSyncExternalStore)(props.modeNames.subscribe, props.modeNames.getSnapshot, props.modeNames.getSnapshot);
	(0, react.useEffect)(() => {
		if (props.modeNames.status !== "ready") props.modeNames.load();
		return props.subscribeSignals(() => {
			props.modeNames.load();
		});
	}, [props.modeNames, props.subscribeSignals]);
	const binding = (0, react.useSyncExternalStore)((0, react.useCallback)((listener) => props.sessions.subscribe(listener), [props.sessions]), (0, react.useCallback)(() => currentPresetKey(props.sessions), [props.sessions]), () => null);
	(0, react.useSyncExternalStore)(props.policySaves.subscribe, props.policySaves.getSnapshot, props.policySaves.getSnapshot);
	const [selected, select] = (0, react.useState)("");
	const ids = props.modeNames.ids;
	const sessionPreset = binding ? JSON.parse(binding)[1] : null;
	const missing = !!selected && !ids.includes(selected);
	const preset = missing ? null : selected || sessionPreset;
	const presetPicker = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
		className: "mc-preset-picker",
		"aria-label": props.t("editPreset"),
		title: props.t("editPreset"),
		value: selected,
		onChange: (event) => select(event.currentTarget.value),
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
				value: "",
				children: sessionPreset ? props.t("currentPreset", { preset: props.modeNames.name(sessionPreset) }) : props.t("followSession")
			}),
			missing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
				value: selected,
				disabled: true,
				children: selected
			}),
			ids.map((id) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
				value: id,
				children: props.modeNames.name(id)
			}, id))
		]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [props.policySaves.failures.map(([id, queue]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "mc-notice",
		role: "alert",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: props.t("presetSaveFailed", { preset: props.modeNames.name(id) }) }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "mc-catalog-btn",
				onClick: () => void queue.flush(),
				children: props.t("retry")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", { children: props.t("skillErrorDetails") }), String(queue.error)] })
		]
	}, id)), preset === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "mc-heading-row",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: "mc-heading",
				children: props.t("title")
			}), presetPicker]
		}),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			className: "mc-empty",
			role: "status",
			children: props.t(props.modeNames.status === "idle" || props.modeNames.status === "loading" ? "loadingModes" : props.modeNames.status === "error" ? "modeListFailed" : ids.length > 0 ? "loadingSessionMode" : "waitingPreset")
		}),
		props.modeNames.status === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: "mc-text-btn",
			onClick: () => void props.modeNames.load(),
			children: props.t("retry")
		})
	] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModeCapabilitySection, {
		...props,
		preset,
		presetPicker
	}, selected ? "manual:" + selected : binding)] });
}
function ModeCapabilitySection(props) {
	const { preset, policySaves } = props;
	const revision = (0, react.useSyncExternalStore)(policySaves.subscribe, policySaves.getSnapshot, policySaves.getSnapshot);
	const remote = (0, react.useMemo)(() => {
		const overrides = {
			classifyAll: () => props.remote.classifyAll(preset),
			getCatalogDocs: () => props.remote.getCatalogDocs(preset),
			getDetail: (id) => props.remote.getDetail(id, preset)
		};
		return new Proxy(props.remote, { get(target, key) {
			return key in overrides ? overrides[key] : Reflect.get(target, key);
		} });
	}, [props.remote, preset]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CapabilityModeContext.Provider, {
		value: {
			preset,
			modeName: props.modeNames.name,
			revision,
			t: props.t
		},
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CapabilityCatalogPanel, {
			...props,
			remote,
			presetPicker: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [props.presetPicker, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkillSyncDialog, {
				remote: props.remote,
				source: preset,
				modeNames: props.modeNames,
				saves: policySaves,
				t: props.t
			})] })
		})
	});
}
function CapabilityCatalogPanel(props) {
	const { remote, t, state, busy, saveQueue, notice, retryMcp, refreshing, refreshRegisteredMcp, reload, diagnostics, openServers, activeTab, setActiveTab, toggleServer, cycleClass, refreshCatalog, setNotice } = useCapabilityCatalog(props);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: "mc-section",
		children: [
			state.status !== "ready" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-heading-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					className: "mc-heading",
					children: t("title")
				}), props.presetPicker]
			}),
			busy && !saveQueue.error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "mc-source",
				role: "status",
				children: t("policySavePending")
			}),
			state.status === "loading" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
				className: "mc-empty",
				children: [t("desc"), "…"]
			}),
			state.status === "error" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-error",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: state.message }),
					state.message.includes("Failed to fetch") && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "mc-error-hint",
						children: t("carrierFailureHint")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "mc-error-actions",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mc-catalog-btn",
							onClick: () => void reload(),
							children: t("retry")
						})
					})
				]
			}),
			notice !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "mc-notice",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: notice }), retryMcp !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "mc-catalog-btn",
					disabled: refreshing,
					onClick: () => void refreshRegisteredMcp(retryMcp),
					children: t("retry")
				})]
			}),
			state.status === "ready" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CapabilityCatalog, {
				presetPicker: props.presetPicker,
				remote,
				snapshot: state.snapshot,
				saves: props.policySaves,
				diagnostics,
				openServers,
				busy: refreshing,
				activeTab,
				t,
				onTabChange: setActiveTab,
				onToggleServer: toggleServer,
				onCycle: cycleClass,
				onRefresh: () => void refreshCatalog(),
				onRefreshMcp: (serverName) => void refreshRegisteredMcp(serverName),
				onNotice: setNotice
			})
		]
	});
}
//#endregion
//#region src/client/index.ts
/** Dictionary namespace owned by this plugin. */
const NS = "settings.capability";
/** Required services (cordis fiber inject). `remote.capabilityPolicy` is NOT
*  injected: we mount it in `apply`, so declaring it would deadlock the boot
*  ("waiting for service"). Access it via `ctx.get('remote.capabilityPolicy')`,
*  which resolves the mounted namespace service without the inject gate. */
const inject = [
	"slots",
	"locale",
	"remote",
	"sessions",
	"remote.agentPresets"
];
/** Register the 能力菜单 section once `settings.section` is on the ledger. */
function apply(ctx) {
	const zh = {
		syncSkills: "复制技能档位到其他模式",
		syncHelp: "将「{mode}」的技能档位复制到目标模式。复制后，各模式可独立修改。",
		syncTargets: "目标模式",
		syncAll: "全部其他模式",
		syncCounts: "常驻 {resident} / 按需 {demand} / 禁用 {disabled}；改变 {changed} 项",
		syncSkipped: "目标模式不可用，跳过：{names}",
		syncConfirm: "确认复制",
		syncPreview: "预览更改",
		syncComplete: "技能档位已复制",
		syncSaveFirst: "请先重试未保存的档位。",
		editPreset: "选择要配置的模式",
		modeLoadFailed: "「{mode}」加载失败，部分技能可能不可用",
		skillBrowseFailed: "无法读取文件目录。",
		followSession: "跟随当前会话",
		currentPreset: "跟随当前会话 · {preset}",
		waitingPreset: "请选择可用模式，或打开会话后选择「跟随当前会话」。",
		loadingModes: "正在加载模式…",
		loadingSessionMode: "正在等待当前会话的模式，也可以手动选择模式。",
		modeListFailed: "模式列表加载失败。",
		policySourceLabel: "策略来源：{source}",
		presetSaveFailed: "「{preset}」的档位未保存，请重试。",
		policySavePending: "正在保存档位…",
		skillCheckAllHint: "只检查匹配当前搜索的全局或项目技能，不限来源标签",
		skillNoMatchingLocations: "筛选结果中没有可检查的技能",
		groupCycleHint: "将本组当前显示的「{from}」工具切换为「{to}」，仅影响当前模式；必需工具保持常驻。",
		nav: "能力菜单",
		title: "能力菜单",
		feedback: "反馈 ↗",
		updateAvailable: "npm 最新版本 v{version}",
		updateToVersion: "更新至 v{version}",
		updateDialogTitle: "能力菜单有新版本",
		updateVersionComparison: "当前版本 v{current}，npm 最新版本 v{latest}。",
		updateNpmNote: "安装更新后，重启 DSH 生效。",
		updateLocalNote: "当前通过本地源码链接安装。你可以继续更新源码，或切换到 npm 版；源码目录不会删除。",
		updateSourceSteps: "查看源码更新步骤",
		updateSourceStepsHide: "收起源码更新步骤",
		updateSourceStepsIntro: "先处理本地未提交的改动，再在源码目录执行：",
		updateSourceStepsRestart: "完成后重启 DSH。npm 的版本号不能反映本地未发布的改动。",
		installUpdate: "安装更新",
		switchAndInstall: "切换并安装 npm 版",
		updatingPlugin: "正在更新能力菜单…",
		pluginUpdated: "更新完成，重启 DSH 后生效。",
		pluginSwitched: "已切换并安装 npm 版，重启 DSH 后生效。",
		pluginNonRegistrySource: "当前不是从 npm 仓库安装，请按原来源更新。",
		pluginProfileUnavailable: "无法确定当前 DSH profile，请使用 DSH 命令更新。",
		pluginUpdateFailed: "更新失败：",
		desc: "管理当前模式的工具与技能，设置常驻、按需或禁用。",
		resident: "Resident（常驻上下文）",
		"on-demand": "On-demand（按需发现）",
		disabled: "Disabled（禁用）",
		tool: "tool",
		skill: "skill",
		mandatory: "meta",
		toolsGroup: "工具",
		skillsGroup: "技能",
		builtInGroup: "系统内置",
		globalSkills: "全局技能",
		projectSkills: "项目技能",
		presetSkills: "模式技能",
		emptyGlobalSkills: "暂无全局技能",
		emptyProjectSkills: "暂无项目技能",
		emptyPresetSkills: "暂无模式技能",
		filterByName: "搜索名称、分组…",
		filterHint: "忽略大小写。匹配工具/技能名、MCP server、技能来源标签与模式名称或 ID；也可以直接写正则，例如 cordis|ptc 或 /^mcp__dbx/。",
		filterNoMatch: "没有匹配的能力（清空过滤框可恢复完整列表）",
		emptyTools: "暂无工具",
		emptySkills: "暂无技能",
		toolCount: "{count} 个工具",
		residentShort: "常驻",
		onDemandShort: "按需",
		disabledShort: "禁用",
		cycleHint: "点击标签切换分类（按需 → 禁用 → 常驻）",
		notPreviewable: "该文件不是可预览的文本文件",
		previewClose: "关闭",
		markdownCode: "代码",
		markdownWrap: "自动换行",
		markdownUnwrap: "不换行",
		markdownCopy: "复制",
		markdownCopied: "已复制",
		markdownFootnotes: "脚注",
		detailNotFound: "未找到该工具的详情",
		cycleOverridden: "分类未生效：{count} 个能力被更高优先级规则覆盖（如通配规则），可移除对应通配规则后重试",
		refreshFailed: "刷新失败，请查看日志",
		mcpToolsPending: "已注册「{name}」，但暂未加载出工具。请检查连接和认证后点刷新。",
		retry: "重试",
		carrierFailureHint: "请求未到达服务端：浏览器与 dsh 之间的连接已断开（Failed to fetch 属传输层失败，服务端方法未执行）。若刚重启过 dsh web，请先硬刷新页面（Ctrl/Cmd+Shift+R）再重试。",
		registerCapability: "添加能力",
		editMcp: "编辑 MCP 服务器",
		editSkillNamed: "编辑 Skill 目录：{name}",
		edit: "编辑",
		save: "保存",
		remove: "移除",
		cancel: "取消",
		confirmRemove: "确认移除",
		confirmRemoveMcp: "移除 MCP 服务器「{name}」？其 patch 文件中的配置行（含 headers、环境变量）将被删除，mcp__{name}__* 工具随之消失。",
		confirmRemoveSkillLink: "移除 Skill「{name}」？仅删除 ~/.dsh/skills 下的软链，源目录不受影响。",
		confirmRemoveSkillDir: "移除 Skill「{name}」？该项位于 ~/.dsh/skills 下且非软链，将连同文件递归删除，且不可恢复。",
		confirmSaveAnyway: "仍然保存",
		saveConfirmRealDir: "「{name}」这个条目是真实目录、不是软链：保存会先把它连同文件递归删除，再改为指向新路径，且不可恢复。",
		register: "注册",
		notEditable: "该项未在注册表中（可能是项目技能或内置技能），无法编辑。",
		entryNotFound: "目标已不存在，可能已被移除。",
		mcpServers: "MCP 服务器",
		skillDirs: "Skill 目录",
		skillUpdates: "Skill 更新",
		skillCheckProgress: "已检查 {done}/{total}",
		skillCheckQueued: "等待检查",
		skillUpdatingItem: "正在更新 {name}，{done}/{total}",
		skillUpdateComplete: "更新完成：成功 {succeeded} 个，失败 {failed} 个",
		skillAssociatingItem: "正在关联 {name}；旧版本可能需要搜索历史",
		skillUnlinking: "正在解除 {name} 的来源关联",
		skillUnlinked: "已解除来源关联，技能文件保留",
		skillAssociated: "来源关联成功",
		skillSourceFailed: "来源操作失败，详情见对应技能",
		skillGitManaged: "由 Git 管理，请通过 Git 更新",
		skillEditSource: "修改来源",
		skillUnlinkSource: "解除关联",
		skillErrorDetails: "查看技术详情",
		skillCheckUpdates: "检查更新",
		skillSkippedInvalid: "已跳过 {invalid} 个无效目录",
		skillSkippedHint: "仅跳过无效技能目录；本地链接技能会尝试识别 Git 或安装来源记录。",
		skillLinkedDifferent: "与来源内容不同，可能有更新或本地修改",
		skillLinkedReadOnly: "本地链接，仅检查；请通过原安装方式更新",
		skillSourceUnknown: "来源未知，无法判断更新",
		skillSourceUnknownShort: "本地目录 · 未关联来源",
		skillDifferentShort: "内容有差异",
		skillModifiedShort: "本地有修改",
		skillNoLocations: "暂无可检查项",
		skillNoLocationsHint: "未找到可管理的全局或项目技能；模式内置技能不参与更新检查",
		skillUpdateDetails: "更新详情",
		skillHideDetails: "收起详情",
		skillUpdateAll: "全部更新（{count}）",
		skillChecking: "正在检查…",
		skillUpdating: "正在更新…",
		skillInstalledRevision: "当前提交：{revision}",
		skillLatestRevision: "最新提交：{revision}",
		skillUpToDate: "已是最新",
		skillLocalModified: "含本地修改，已暂停自动更新",
		skillUpdateAvailable: "有更新",
		skillChangedFiles: "变更文件（{count}）",
		skillViewChanges: "查看上游变更",
		skillUpdateOne: "更新",
		skillAssociating: "正在关联来源…",
		skillSourceUrl: "GitHub 来源链接",
		skillAssociateSource: "关联来源",
		skillDirPath: "技能来源路径",
		skillRoot: "技能位置",
		skillRootUser: "全局技能（~/.dsh/skills）",
		skillRootProject: "项目技能（<项目根>/.dsh/skills）",
		skillRootHintUser: "所有会话都能看到该技能。",
		skillRootHintProject: "只对 cwd 落在该项目内的会话可见。",
		skillProjectPath: "目标项目路径",
		skillProjectPathHint: "项目内任意一个已存在的路径即可；项目根按 dsh 的规则确定（向上找最近的 .git），技能写进 <项目根>/.dsh/skills。",
		skillRegisteredAt: "已注册到 {path}",
		skillRepointed: "已改为指向 {dir}",
		skillAdopted: "已纳入管理：{path}",
		skillSource: "来源：{source}",
		skillSourceHint: "该技能的源目录不由能力菜单管理，可调整档位，不能在此编辑来源。",
		skillFromPreset: "来源：{preset}",
		skillFromPresetHint: "由「{preset}」提供的技能。此处可调整档位，源文件由该模式管理。",
		sourceBundledHint: "该技能由 DSH 或其插件内置提供，未标记为某个模式专属。此处可调整档位，不能编辑来源。",
		githubImporting: "正在从 GitHub 获取并校验 Skill，完成后会自动注册…",
		importing: "导入中…",
		skillUnmanaged: "未纳入管理",
		sourceCustom: "自定义技能目录",
		sourceBundled: "内置技能",
		adoptSkill: "纳入管理",
		adoptSkillHint: "仅 user-agents 与 custom 来源可纳入管理；会把它软链进 dsh 的技能根目录（默认 ~/.dsh/skills），内容不动。",
		adoptSkillTitle: "纳入管理「{name}」？",
		skillDirHint: "支持本机目录或公开 GitHub HTTPS 技能链接。GitHub 导入会校验 SKILL.md，并只保留对应技能目录；运行 dsh 的机器需安装 Git。技能名取自 SKILL.md。",
		serverName: "serverName",
		serverNameImmutable: "名称用于工具 ID 和权限规则，注册后不可更改。",
		transport: "传输方式",
		transportStdio: "stdio（本地子进程）",
		transportHttp: "streamable-http（HTTP MCP 端点）",
		transportHintStdio: "由客户端将该 MCP server 作为子进程启动，JSON-RPC 报文经标准输入 / 输出交换。",
		transportHintHttp: "客户端通过支持 POST/GET 的 MCP 端点连接。",
		command: "命令",
		args: "参数（空格分隔）",
		cwd: "工作目录",
		env: "环境变量",
		url: "URL",
		headers: "请求头",
		headersHint: "每行一个 Header，格式 Key: Value；Bearer token 等认证凭据在此填写。",
		timeout: "超时（秒）",
		timeoutInvalid: "超时须为数字，单位为秒。",
		viewCatalog: "策略与目录",
		catalogPolicy: "模式策略",
		catalogOnDemand: "按需检索目录",
		catalogPolicyNote: "当前模式的生效档位（只读）。未设置的能力默认常驻。",
		catalogSearchNote: "当前模式有 {count} 项按需能力",
		catalogEmpty: "当前没有按需能力。",
		editSearchMetadata: "编辑检索描述",
		searchMetadataButton: "检索描述",
		searchDescription: "检索描述",
		searchMetadataNote: "这里修改按需检索文字，不会改变能力来源的原始定义。",
		searchMetadataSave: "保存",
		searchMetadataRestore: "还原",
		searchMetadataRestoreHint: "还原为来源描述；点击保存后生效",
		searchMetadataSaved: "检索描述已保存",
		summaryLimit: "检索描述长度上限",
		summaryLimitUnit: "字符",
		summaryLimitInvalid: "请输入不小于 20 的整数",
		summaryLimitDisabled: "检索信息存储未启用",
		summaryLimitSaved: "检索描述长度上限已保存",
		diagnosticShadowed: "同名覆盖：{name} 保留 {winner}，隐藏 {hidden}",
		diagnosticUndocumented: "描述待补：{name}；摘要回退为「{summary}」",
		projectRootLabel: "项目根：{path}",
		skillBrowseUnavailable: "此技能未提供可浏览的文件目录。",
		policyExport: "导出模式策略",
		policyImport: "导入模式策略",
		policyExportTitle: "导出模式策略：{mode}",
		policyExportHelp: "仅导出当前模式手动设置的工具和技能档位。",
		policyExportLoading: "正在读取该模式的档位…",
		policyExportContent: "模式策略 JSON",
		policyExportSummary: "工具 {tools} 项 · 技能 {skills} 项",
		policyCopy: "复制 JSON",
		policyCopyDone: "已复制到剪贴板。",
		policyCopyFailed: "复制失败，请手动选择文本复制。",
		policyDownload: "下载 JSON",
		policyUnavailable: "当前宿主不支持策略导出/导入，请更新插件后重试。",
		policyImportTitle: "导入模式策略：{mode}",
		searchExport: "导出检索设置",
		searchImport: "导入检索设置",
		searchExportHelp: "导出所有模式共用的自定义检索描述和长度上限。",
		searchImportHelp: "所有模式共用。覆盖同项描述并更新长度上限，其余描述保留。",
		searchExportContent: "检索设置 JSON",
		searchImportContent: "或粘贴 JSON",
		searchExportLoading: "正在读取检索设置…",
		searchExportSummary: "自定义描述 {count} 项 · 长度上限 {limit} 字符",
		searchHostRestart: "当前 DSH 尚未加载检索设置接口。请重启 DSH 并刷新页面。",
		transferNoFile: "未选择文件",
		searchTransferPreview: "新增 {added} 项、覆盖 {overwritten} 项；长度上限设为 {limit} 字符。其他描述保留。",
		searchTransferTooLarge: "检索设置文件过大。",
		searchTransferInvalidFile: "不是有效的检索设置文件。",
		searchTransferInvalidLimit: "检索描述长度上限无效。",
		searchTransferInvalidDescription: "检索描述无效或超过长度上限：{id}",
		searchTransferLimitConflict: "描述 {id} 超出导入后的长度上限。",
		searchTransferChanged: "检索设置已变化，请重新预览。",
		policyImportHelp: "仅更新当前模式，未列出的档位保留。",
		policyImportFile: "选择 JSON 文件",
		policyImportText: "或粘贴 JSON",
		policyImportPlaceholder: "{ \"schema\": \"dsh-capability-menu/policy\", ... }",
		policyFileReadFailed: "无法读取所选文件。",
		policyValidate: "校验并预览",
		policyImportConfirm: "确认导入",
		policyImportPreview: "将向模式「{mode}」写入 {tools} 项工具档位和 {skills} 项技能档位：",
		policyImportMergeNote: "快照中未包含的能力，其当前模式内的设置保持不变。",
		policyImportDetails: "查看档位明细",
		policyImportEmpty: "该快照没有显式档位，无需导入。",
		policyImportDone: "已导入 {count} 项档位到模式「{mode}」。",
		policyImporting: "正在导入…",
		policyErrorTooLarge: "快照过大，无法导入。",
		policyErrorInvalidJson: "内容不是有效的 JSON。",
		policyErrorInvalidShape: "快照结构无效",
		policyErrorUnknownField: "快照包含未知字段",
		policyErrorInvalidSchema: "不是能力菜单策略快照（schema 不匹配）。",
		policyErrorUnsupportedVersion: "不支持的快照版本，仅支持版本 1。",
		policyErrorInvalidPluginVersion: "快照的插件版本无效。",
		policyErrorInvalidMode: "快照的模式标识无效。",
		policyErrorModeMismatch: "快照属于模式「{mode}」，与当前模式不匹配。",
		policyErrorInvalidId: "快照包含无效的能力标识",
		policyErrorInvalidTier: "快照包含无效的档位",
		policyErrorTooManyChoices: "快照包含过多档位。",
		policyErrorMandatory: "快照包含必需能力，无法导入：{names}"
	};
	const en = {
		syncSkills: "Copy skill tiers to other modes",
		syncHelp: "Copy the skill tiers from “{mode}” to other modes. Each mode can be edited independently afterwards.",
		syncTargets: "Destination modes",
		syncAll: "All other modes",
		syncCounts: "Resident {resident} / On-demand {demand} / Disabled {disabled}; {changed} changed",
		syncSkipped: "Unavailable in destination, skipped: {names}",
		syncConfirm: "Confirm copy",
		syncPreview: "Preview changes",
		syncComplete: "Skill tiers copied",
		syncSaveFirst: "Retry unsaved tier changes first.",
		editPreset: "Select a mode to configure",
		modeLoadFailed: "“{mode}” failed to load; some Skills may be unavailable",
		skillBrowseFailed: "Could not read the directory.",
		followSession: "Follow current conversation",
		currentPreset: "Follow current conversation · {preset}",
		policySourceLabel: "Policy source: {source}",
		waitingPreset: "Select an available mode, or open a conversation and choose “Follow current conversation”.",
		loadingModes: "Loading modes…",
		loadingSessionMode: "Waiting for the current conversation’s mode. You can also select a mode manually.",
		modeListFailed: "Could not load the mode list.",
		presetSaveFailed: "Tier changes for “{preset}” have not been saved. Please retry.",
		policySavePending: "Saving tiers…",
		skillCheckAllHint: "Check global or project skills matching the current search, across source tabs",
		skillNoMatchingLocations: "No checkable skills match this search",
		groupCycleHint: "Switch the displayed {from} tools in this group to {to}, in the current mode only. Mandatory tools stay Resident.",
		nav: "Capability Menu",
		title: "Capability Menu",
		feedback: "Feedback ↗",
		updateAvailable: "Latest on npm: v{version}",
		updateToVersion: "Update to v{version}",
		updateDialogTitle: "Capability Menu update available",
		updateVersionComparison: "Current version v{current}; latest on npm v{latest}.",
		updateNpmNote: "Restart DSH after installing the update.",
		updateLocalNote: "This is linked to local source. You can update the source or switch this profile to the npm release. The source directory will be kept.",
		updateSourceSteps: "Show source update steps",
		updateSourceStepsHide: "Hide source update steps",
		updateSourceStepsIntro: "Resolve uncommitted changes first, then run these commands in the source directory:",
		updateSourceStepsRestart: "Restart DSH afterward. The npm version number does not account for unpublished local changes.",
		installUpdate: "Install update",
		switchAndInstall: "Switch and install npm release",
		updatingPlugin: "Updating Capability Menu…",
		pluginUpdated: "Update complete. Restart DSH to apply it.",
		pluginSwitched: "Switched to the npm release. Restart DSH to apply it.",
		pluginNonRegistrySource: "This is not an npm registry install. Update it from its original source.",
		pluginProfileUnavailable: "Cannot identify the active DSH profile. Update with the DSH CLI.",
		pluginUpdateFailed: "Update failed:",
		desc: "Manage tools and skills for the current mode: resident, on-demand, or disabled.",
		resident: "Resident",
		"on-demand": "On-demand",
		disabled: "Disabled",
		tool: "tool",
		skill: "skill",
		mandatory: "meta",
		toolsGroup: "Tools",
		skillsGroup: "Skills",
		builtInGroup: "System built-in",
		globalSkills: "Global skills",
		projectSkills: "Project skills",
		presetSkills: "Mode skills",
		emptyGlobalSkills: "No global skills",
		emptyProjectSkills: "No project skills",
		emptyPresetSkills: "No mode skills",
		filterByName: "Search names, groups…",
		filterHint: "Case-insensitive. Matches tool/skill names, MCP servers, skill source labels and mode names or IDs; a regular expression works too, e.g. cordis|ptc or /^mcp__dbx/.",
		filterNoMatch: "No capability matches (clear the filter to see the full list)",
		emptyTools: "No tools",
		emptySkills: "No skills",
		toolCount: "{count} tools",
		residentShort: "Resident",
		onDemandShort: "On-demand",
		disabledShort: "Disabled",
		cycleHint: "Click a tag to cycle its classification (On-demand → Disabled → Resident)",
		notPreviewable: "This file is not a previewable text file",
		previewClose: "Close",
		markdownCode: "Code",
		markdownWrap: "Wrap",
		markdownUnwrap: "Unwrap",
		markdownCopy: "Copy",
		markdownCopied: "Copied",
		markdownFootnotes: "Footnotes",
		detailNotFound: "Tool detail not found",
		cycleOverridden: "Classification not applied: {count} capability(ies) overridden by a higher-priority rule (e.g. a wildcard). Remove the matching wildcard rule and retry.",
		refreshFailed: "Refresh failed; see the log",
		mcpToolsPending: "\"{name}\" is registered, but its tools have not loaded yet. Check its connection and authentication, then refresh.",
		retry: "Retry",
		carrierFailureHint: "The request never reached the server: the browser connection to dsh is broken (\"Failed to fetch\" is a transport failure, so no server method ran). If dsh web was just restarted, hard-refresh the page (Ctrl/Cmd+Shift+R) and retry.",
		registerCapability: "Add capability",
		editMcp: "Edit MCP server",
		editSkillNamed: "Edit skill directory: {name}",
		edit: "Edit",
		save: "Save",
		remove: "Remove",
		cancel: "Cancel",
		confirmRemove: "Confirm removal",
		confirmRemoveMcp: "Remove the MCP server \"{name}\"? Its config row in the patch file (headers and environment included) is deleted, and the mcp__{name}__* tools disappear with it.",
		confirmRemoveSkillLink: "Unregister the skill \"{name}\"? Only the symlink under ~/.dsh/skills is removed; the source directory is left untouched.",
		confirmRemoveSkillDir: "Remove the skill \"{name}\"? It sits under ~/.dsh/skills and is not a symlink, so it will be deleted recursively with all of its files. This cannot be undone.",
		confirmSaveAnyway: "Save anyway",
		saveConfirmRealDir: "The entry \"{name}\" is a real directory, not a symlink: saving deletes it and its files recursively before repointing it, and that cannot be undone.",
		register: "Register",
		notEditable: "This entry is not in the registry (a project or bundled skill), so it cannot be edited.",
		entryNotFound: "The target no longer exists; it may have been removed.",
		mcpServers: "MCP servers",
		skillDirs: "Skill directories",
		skillUpdates: "Skill updates",
		skillCheckProgress: "Checked {done}/{total}",
		skillCheckQueued: "Queued",
		skillUpdatingItem: "Updating {name}, {done}/{total}",
		skillUpdateComplete: "Update complete: {succeeded} succeeded, {failed} failed",
		skillAssociatingItem: "Linking {name}; older snapshots may require a history search",
		skillUnlinking: "Unlinking the source of {name}",
		skillUnlinked: "Source unlinked; Skill files preserved",
		skillAssociated: "Source linked successfully",
		skillSourceFailed: "Source operation failed; see the Skill for details",
		skillGitManaged: "Managed by Git; update using Git",
		skillEditSource: "Edit source",
		skillUnlinkSource: "Unlink source",
		skillErrorDetails: "Technical details",
		skillCheckUpdates: "Check updates",
		skillSkippedInvalid: "Skipped {invalid} invalid directories",
		skillSkippedHint: "Only invalid directories are skipped; local links are checked using Git or installer source records when available.",
		skillLinkedDifferent: "Differs from source: updates or local edits may exist",
		skillLinkedReadOnly: "Local link, check only; update using the original installer",
		skillSourceUnknown: "Unknown source; update status unavailable",
		skillSourceUnknownShort: "Local directory · No source",
		skillDifferentShort: "Content differs",
		skillModifiedShort: "Local changes",
		skillNoLocations: "Nothing to check",
		skillNoLocationsHint: "No manageable global or project skills found; mode-provided skills are excluded from update checks",
		skillUpdateDetails: "Update details",
		skillHideDetails: "Hide details",
		skillUpdateAll: "Update all ({count})",
		skillChecking: "Checking…",
		skillUpdating: "Updating…",
		skillInstalledRevision: "Installed commit: {revision}",
		skillLatestRevision: "Latest commit: {revision}",
		skillUpToDate: "Up to date",
		skillLocalModified: "Local changes; automatic update paused",
		skillUpdateAvailable: "Update available",
		skillChangedFiles: "Changed files ({count})",
		skillViewChanges: "View upstream changes",
		skillUpdateOne: "Update",
		skillAssociating: "Linking source…",
		skillSourceUrl: "GitHub source URL",
		skillAssociateSource: "Link source",
		skillDirPath: "Skill source path",
		skillRoot: "Skill location",
		skillRootUser: "Global (~/.dsh/skills)",
		skillRootProject: "Project (<projectRoot>/.dsh/skills)",
		skillRootHintUser: "Visible to every session.",
		skillRootHintProject: "Visible only to sessions whose cwd sits inside that project.",
		skillProjectPath: "Target project path",
		skillProjectPathHint: "Any existing path inside the project; the project root is derived the way dsh derives it (nearest .git above it) and the skill is written under <projectRoot>/.dsh/skills.",
		skillRegisteredAt: "Registered at {path}",
		skillRepointed: "Repointed to {dir}",
		skillAdopted: "Adopted: {path}",
		skillSource: "Source: {source}",
		skillSourceHint: "Capability Menu does not manage this skill’s source directory. You can change its tier but cannot edit its source here.",
		skillFromPreset: "Source: {preset}",
		skillFromPresetHint: "Provided by “{preset}”. You can change its tier here; the mode manages its source files.",
		sourceBundledHint: "Bundled by DSH or a plugin, with no specific mode attribution. You can change its tier but cannot edit its source here.",
		githubImporting: "Fetching and validating the Skill from GitHub… It will register automatically when complete.",
		importing: "Importing…",
		skillUnmanaged: "Not managed here",
		sourceCustom: "custom skill dirs",
		sourceBundled: "bundled skill",
		adoptSkill: "Adopt",
		adoptSkillHint: "Only user-agents and custom sources can be adopted. This links it into dsh's skill root (default ~/.dsh/skills); the content is untouched.",
		adoptSkillTitle: "Adopt \"{name}\"?",
		skillDirHint: "Enter a local directory or a public GitHub HTTPS skill URL. Imports validate SKILL.md and keep only the selected skill directory. Git must be installed on the machine running dsh. The skill name comes from SKILL.md.",
		serverName: "serverName",
		serverNameImmutable: "The name is locked after registration because tool IDs and permission rules use it.",
		transport: "Transport",
		transportStdio: "stdio (local subprocess)",
		transportHttp: "streamable-http (HTTP MCP endpoint)",
		transportHintStdio: "The client launches the MCP server as a subprocess and exchanges JSON-RPC messages over its standard input and output.",
		transportHintHttp: "Connect through the MCP endpoint URL (supports POST and GET).",
		command: "Command",
		args: "Args (space separated)",
		cwd: "Working directory",
		env: "Environment",
		url: "URL",
		headers: "Headers",
		headersHint: "One header per line as Key: Value; credentials such as a Bearer token go here.",
		timeout: "Timeout (seconds)",
		timeoutInvalid: "Timeout must be a number of seconds.",
		viewCatalog: "Policy & catalog",
		catalogPolicy: "Mode policy",
		catalogOnDemand: "On-demand search catalog",
		catalogPolicyNote: "Effective tiers for this mode (read only). Unset capabilities default to Resident.",
		catalogSearchNote: "{count} On-demand capabilities in this mode",
		catalogEmpty: "No On-demand capabilities.",
		editSearchMetadata: "Edit search description",
		searchMetadataButton: "Search description",
		searchDescription: "Search description",
		searchMetadataNote: "This changes the on-demand search text, not the provider definition.",
		searchMetadataSave: "Save",
		searchMetadataRestore: "Restore",
		searchMetadataRestoreHint: "Restore the provider description; save to apply",
		searchMetadataSaved: "Search description saved",
		summaryLimit: "Search description length limit",
		summaryLimitUnit: "characters",
		summaryLimitInvalid: "Enter an integer of at least 20",
		summaryLimitDisabled: "Search information storage is disabled",
		summaryLimitSaved: "Search description length limit saved",
		diagnosticShadowed: "Name collision: {name} keeps {winner}; hidden from {hidden}",
		diagnosticUndocumented: "Description needed: {name}; search summary falls back to “{summary}”.",
		projectRootLabel: "Project root: {path}",
		skillBrowseUnavailable: "This Skill does not provide a browsable file directory.",
		policyExport: "Export mode policy",
		policyImport: "Import mode policy",
		policyExportTitle: "Export mode policy: {mode}",
		policyExportHelp: "Exports the tool and skill tiers set manually for this mode.",
		policyExportLoading: "Reading this mode’s tiers…",
		policyExportContent: "Mode policy JSON",
		policyExportSummary: "{tools} tools · {skills} skills",
		policyCopy: "Copy JSON",
		policyCopyDone: "Copied to the clipboard.",
		policyCopyFailed: "Copy failed. Select the text and copy it manually.",
		policyDownload: "Download JSON",
		policyUnavailable: "This host does not support policy export/import. Update the plugin and try again.",
		policyImportTitle: "Import mode policy: {mode}",
		searchExport: "Export search settings",
		searchImport: "Import search settings",
		searchExportHelp: "Exports custom search descriptions and the length limit shared by all modes.",
		searchImportHelp: "Shared by all modes. Replaces matching descriptions and updates the length limit; other descriptions stay.",
		searchExportContent: "Search settings JSON",
		searchImportContent: "Or paste JSON",
		searchExportLoading: "Reading search settings…",
		searchExportSummary: "{count} custom descriptions · {limit}-character limit",
		searchHostRestart: "This DSH host has not loaded the search settings endpoint. Restart DSH and refresh the page.",
		transferNoFile: "No file selected",
		searchTransferPreview: "Add {added}, replace {overwritten}; set the length limit to {limit} characters. Other descriptions stay unchanged.",
		searchTransferTooLarge: "Search settings file is too large.",
		searchTransferInvalidFile: "Not a valid search settings file.",
		searchTransferInvalidLimit: "Invalid search description length limit.",
		searchTransferInvalidDescription: "Invalid or overlong search description: {id}",
		searchTransferLimitConflict: "Description {id} exceeds the imported length limit.",
		searchTransferChanged: "Search settings changed. Preview the import again.",
		policyImportHelp: "Only this mode is updated; unlisted tiers stay unchanged.",
		policyImportFile: "Choose a JSON file",
		policyImportText: "Or paste JSON",
		policyImportPlaceholder: "{ \"schema\": \"dsh-capability-menu/policy\", ... }",
		policyFileReadFailed: "Could not read the selected file.",
		policyValidate: "Validate and preview",
		policyImportConfirm: "Confirm import",
		policyImportPreview: "This will write {tools} tool tier(s) and {skills} skill tier(s) to mode “{mode}”:",
		policyImportMergeNote: "Capabilities not present in the snapshot keep their current settings in this mode.",
		policyImportDetails: "Show tier details",
		policyImportEmpty: "This snapshot has no explicit tiers, so there is nothing to import.",
		policyImportDone: "Imported {count} tier(s) into mode “{mode}”.",
		policyImporting: "Importing…",
		policyErrorTooLarge: "The snapshot is too large to import.",
		policyErrorInvalidJson: "The content is not valid JSON.",
		policyErrorInvalidShape: "Invalid snapshot structure",
		policyErrorUnknownField: "The snapshot contains an unknown field",
		policyErrorInvalidSchema: "Not a capability-menu policy snapshot (schema mismatch).",
		policyErrorUnsupportedVersion: "Unsupported snapshot version; only version 1 is supported.",
		policyErrorInvalidPluginVersion: "The snapshot’s plugin version is invalid.",
		policyErrorInvalidMode: "The snapshot’s mode id is invalid.",
		policyErrorModeMismatch: "The snapshot belongs to mode “{mode}”, which does not match the current mode.",
		policyErrorInvalidId: "The snapshot contains an invalid capability id",
		policyErrorInvalidTier: "The snapshot contains an invalid tier",
		policyErrorTooManyChoices: "The snapshot contains too many tier entries.",
		policyErrorMandatory: "The snapshot changes mandatory capabilities, which cannot be imported: {names}"
	};
	ctx.effect(() => ctx.locale.register(NS, {
		zh,
		en
	}), "capability-menu: dictionaries");
	const remoteMount = createRemoteMount(() => ctx.remote.$mount(TYPERT_REMOTE), () => ctx.get("remote.capabilityPolicy"));
	ctx.effect(() => remoteMount.dispose, "capability-menu: remote mount");
	const sessions = ctx.get("sessions").list;
	const policySaves = new PresetPolicySaves(() => {
		const state = remoteMount.getSnapshot();
		if (state.status !== "ready") throw new Error("Capability policy connection is not ready");
		return state.remote;
	});
	ctx.effect(() => {
		const leave = (event) => {
			if (!policySaves.dirty) return;
			policySaves.flush();
			event.preventDefault();
			event.returnValue = "";
		};
		if (typeof window !== "undefined") window.addEventListener("beforeunload", leave);
		return async () => {
			if (typeof window !== "undefined") window.removeEventListener("beforeunload", leave);
			await policySaves.flush();
		};
	}, "capability-menu: pending policy saves");
	const t = ctx.locale.bind(NS);
	const modeNames = new ModeNames(async () => {
		return unwrap(await ctx.get("remote.agentPresets").list(), "agentPresets.list").presets;
	}, ctx.locale.bind("settings.agentPreset"));
	/**
	* The two signals that say "the host catalog may have moved, and this page did
	* not ask": a settings document edit, and a carrier reconnect.
	*
	* `settings/document-updated` is one of the events dsh forwards to browsers
	* (so it arrives over the same validated channel as the remote calls) and it
	* fires for external edits too — composition files are edited outside the
	* browser, and nothing else on the wire announces that. `connection/reset` is
	* the client's own reconnect signal rather than a forwarded one, which is why
	* it is a plain local `ctx.on`; dsh's own settings sections listen to exactly
	* this pair, including the first connection, which closes the window where a
	* change lands between the initial read and the subscription.
	*
	* Neither subscription is fatal: the section falls back to its version poll.
	*/
	const subscribeSignals = (listener) => {
		const disposers = [];
		const forwarded = ctx.remote;
		try {
			if (typeof forwarded.$on !== "function") throw new Error("ctx.remote.$on is unavailable");
			disposers.push(forwarded.$on("settings/document-updated", () => listener()));
		} catch (error) {
			console.error("[capability-menu] settings/document-updated subscription failed:", error);
		}
		try {
			disposers.push(ctx.on("connection/reset", () => listener()));
		} catch (error) {
			console.error("[capability-menu] connection/reset subscription failed:", error);
		}
		return () => {
			for (const dispose of disposers) dispose();
		};
	};
	modeNames.load();
	const injected = () => {
		return {
			remoteMount,
			sessions,
			policySaves,
			modeNames,
			t,
			subscribeSignals
		};
	};
	ctx.slots.inject("settings.section", () => ctx.slots.register({
		name: "settings.section",
		id: "capability",
		order: 12,
		label: () => t("nav"),
		locale: NS,
		inject: injected
	}, CapabilitySection));
	ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
		name: "settings.section.icon",
		id: "capability"
	}, () => (0, react.createElement)(_deepseek_ai_dsh_client_ui_primitives.IconFlatListOutlineMedium)));
	remoteMount.start();
}
//#endregion
exports.apply = apply;
exports.inject = inject;


return module.exports;
}});