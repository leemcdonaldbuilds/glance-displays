// Talks to Glance over its small web API. Nothing here knows about Stream Deck, so it can be
// tested on its own (see test/).
//
// The key only ever travels in the Authorization header. It is never put in an address and
// never appears in an error message, so it cannot end up in a log.

/** How long to wait for Glance before giving up. */
export const TIMEOUT_MS = 4000;

/** What the user is told when something goes wrong. */
export const MESSAGES = {
	"no-link": "Paste the Glance link first",
	"bad-link": "That does not look like a Glance link",
	"no-key": "That link has no key. Use Copy link under Phone and network in Glance",
	unreachable: "Could not reach Glance at that address",
	"wrong-key": "Glance did not accept the key. Copy the phone link again",
	"switched-off": "Phone control is switched off in Glance",
	"bad-reply": "Something answered at that address, but it was not Glance",
};

export class GlanceError extends Error {
	/** @param {keyof typeof MESSAGES} kind */
	constructor(kind) {
		super(MESSAGES[kind]);
		this.name = "GlanceError";
		this.kind = kind;
	}
}

/**
 * Splits the link Glance copies ("http://192.168.1.50:7420/#key") into its address and key.
 * Also accepts the link without "http://" and the older "?key=" form.
 * @param {unknown} text What the user pasted.
 * @returns {{ address: string, key: string }}
 */
export function parseLink(text) {
	let s = typeof text === "string" ? text.trim() : "";
	// A link copied out of a chat or an email often arrives wrapped in brackets or quotes.
	s = s.replace(/^[<"'(\[]+|[>"')\]]+$/g, "").trim();
	if (!s || /\s/.test(s)) throw new GlanceError("bad-link");
	if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "http://" + s;

	let url;
	try {
		url = new URL(s);
	} catch {
		throw new GlanceError("bad-link");
	}
	if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname) throw new GlanceError("bad-link");

	let key = url.hash.replace(/^#/, "");
	if (!key) key = url.searchParams.get("key") ?? "";
	try {
		key = decodeURIComponent(key).trim();
	} catch {
		key = key.trim();
	}
	if (!key) throw new GlanceError("no-key");
	// A key is sent as a header, so it cannot hold spaces, line breaks or anything unusual.
	if (!/^[\x21-\x7e]+$/.test(key)) throw new GlanceError("bad-link");

	return { address: url.origin, key };
}

/**
 * @typedef {{ id: string, name: string, active: boolean }} Scene
 * @typedef {{ code: string, label: string, machine?: string }} Input
 * @typedef {{ id: string, name: string, tint?: string, presence?: "here" | "away" | "off", input?: string, inputs: Input[] }} Display
 * @typedef {{ name?: string, scenes: Scene[], displays: Display[] }} State
 */

/** Keeps only what the plugin uses, in a known shape, whatever Glance sends. */
function tidy(raw) {
	if (!raw || typeof raw !== "object" || !Array.isArray(raw.scenes) || !Array.isArray(raw.displays)) throw new GlanceError("bad-reply");
	const text = (v) => (typeof v === "string" ? v : v === undefined || v === null ? "" : String(v));
	/** @type {State} */
	const state = {
		scenes: raw.scenes.filter((s) => s && typeof s === "object").map((s) => ({ id: text(s.id), name: text(s.name), active: s.active === true })),
		displays: raw.displays
			.filter((d) => d && typeof d === "object")
			.map((d) => ({
				id: text(d.id),
				name: text(d.name),
				tint: text(d.tint) || undefined,
				presence: d.presence === "here" || d.presence === "away" || d.presence === "off" ? d.presence : undefined,
				input: text(d.input) || undefined,
				inputs: (Array.isArray(d.inputs) ? d.inputs : [])
					.filter((n) => n && typeof n === "object")
					.map((n) => ({ code: text(n.code), label: text(n.label), machine: text(n.machine) || undefined })),
			})),
	};
	if (typeof raw.name === "string" && raw.name) state.name = raw.name;
	return state;
}

export class GlanceClient {
	#address;
	#key;
	#fetch;
	#timeout;

	/**
	 * @param {{ address?: string, key?: string }} link
	 * @param {{ fetch?: typeof fetch, timeout?: number }} [options]
	 */
	constructor(link, options = {}) {
		this.#address = (link?.address ?? "").replace(/\/+$/, "");
		this.#key = link?.key ?? "";
		this.#fetch = options.fetch ?? globalThis.fetch;
		this.#timeout = options.timeout ?? TIMEOUT_MS;
	}

	/** The address without the key, safe to show and to log. */
	get address() {
		return this.#address;
	}

	get ready() {
		return !!this.#address && !!this.#key;
	}

	/** @returns {Promise<State>} */
	async getState() {
		const res = await this.#call("/api/state");
		let json;
		try {
			json = await res.json();
		} catch {
			throw new GlanceError("bad-reply");
		}
		return tidy(json);
	}

	/** @param {string} scene Id or name. */
	async setScene(scene) {
		await this.#call("/api/scene", { scene });
	}

	/**
	 * @param {string} display Id or name.
	 * @param {string} input Code, label or the name of the computer plugged in.
	 */
	async setInput(display, input) {
		await this.#call("/api/input", { display, input });
	}

	/**
	 * @param {string} display Id or name.
	 * @param {boolean} on
	 */
	async setPower(display, on) {
		await this.#call("/api/power", { display, on: !!on });
	}

	async #call(path, body) {
		if (!this.ready) throw new GlanceError("no-link");
		const stop = new AbortController();
		const timer = setTimeout(() => stop.abort(), this.#timeout);
		let res;
		try {
			res = await this.#fetch(this.#address + path, {
				method: body ? "POST" : "GET",
				headers: body ? { Authorization: "Bearer " + this.#key, "Content-Type": "application/json" } : { Authorization: "Bearer " + this.#key },
				body: body ? JSON.stringify(body) : undefined,
				signal: stop.signal,
				redirect: "error",
			});
		} catch {
			// Deliberately drops the cause: nothing from the request is passed on.
			throw new GlanceError("unreachable");
		} finally {
			clearTimeout(timer);
		}
		if (res.status === 401) throw new GlanceError("wrong-key");
		if (res.status === 403) throw new GlanceError("switched-off");
		if (!res.ok) throw new GlanceError("bad-reply");
		return res;
	}
}

/** "Connected to Glance, 3 scenes" */
export function connectedText(state) {
	const n = state.scenes.length;
	return `Connected to Glance, ${n} ${n === 1 ? "scene" : "scenes"}`;
}

/** A plain sentence for anything that was thrown. */
export function errorText(err) {
	return err instanceof GlanceError ? err.message : "Something went wrong";
}

/** A short word for the log. Never includes the address or the key. */
export function errorKind(err) {
	return err instanceof GlanceError ? err.kind : "unexpected";
}
