// Keeps one copy of what Glance last said, shared by every key, and asks again every few
// seconds while at least one key is on show. Nothing here knows about Stream Deck.

import { GlanceClient, GlanceError } from "./glance.js";

export const POLL_MS = 5000;
/** After a press Glance needs a moment, so look again soon and once more a little later. */
export const AFTER_PRESS_MS = [1500, 5000];

export class Hub {
	/** @type {import("./glance.js").State | null} What Glance last said, or null before the first answer. */
	state = null;
	/** @type {unknown} Why the last try failed, or null if it worked. */
	error = null;

	#client = new GlanceClient({});
	#options;
	#listeners = new Set();
	#watchers = 0;
	#timer = null;
	#soon = new Set();
	#running = null;
	#round = 0;

	/** @param {{ fetch?: typeof fetch, timeout?: number, pollMs?: number, afterPressMs?: number[] }} [options] */
	constructor(options = {}) {
		this.#options = options;
	}

	get client() {
		return this.#client;
	}

	/** The address in use, without the key. Empty when no link has been saved. */
	get address() {
		return this.#client.address;
	}

	/** @param {{ address?: string, key?: string } | undefined} link */
	setLink(link) {
		this.#client = new GlanceClient(link ?? {}, this.#options);
		this.#round++;
		this.#running = null;
		this.state = null;
		this.error = null;
		this.#tell();
		if (this.#watchers > 0) void this.refresh();
	}

	/** @param {() => void} fn Called whenever the state or the error changes. */
	onChange(fn) {
		this.#listeners.add(fn);
		return () => this.#listeners.delete(fn);
	}

	/** A key came on show. */
	watch() {
		if (++this.#watchers === 1) {
			this.#timer = setInterval(() => void this.refresh(), this.#options.pollMs ?? POLL_MS);
			void this.refresh();
		}
	}

	/** A key went away. */
	unwatch() {
		this.#watchers = Math.max(0, this.#watchers - 1);
		if (this.#watchers === 0) this.stop();
	}

	stop() {
		clearInterval(this.#timer);
		this.#timer = null;
		for (const t of this.#soon) clearTimeout(t);
		this.#soon.clear();
	}

	/** Ask Glance now. Never throws; the outcome lands in `state` and `error`. */
	refresh() {
		if (this.#running) return this.#running;
		const run = this.#ask().finally(() => {
			if (this.#running === run) this.#running = null;
		});
		this.#running = run;
		return run;
	}

	/** Look again shortly after a press. */
	refreshSoon() {
		for (const ms of this.#options.afterPressMs ?? AFTER_PRESS_MS) {
			const t = setTimeout(() => {
				this.#soon.delete(t);
				void this.refresh();
			}, ms);
			this.#soon.add(t);
		}
	}

	async #ask() {
		const round = this.#round;
		let state = null;
		let error = null;
		try {
			state = await this.#client.getState();
		} catch (e) {
			error = e instanceof GlanceError ? e : new GlanceError("unreachable");
		}
		if (round !== this.#round) return; // the link changed while waiting
		const before = JSON.stringify([this.state, this.error?.kind ?? null]);
		// Keep the last good answer through a failed try, so keys keep their names.
		if (state) this.state = state;
		this.error = error;
		if (JSON.stringify([this.state, this.error?.kind ?? null]) !== before) this.#tell();
	}

	#tell() {
		for (const fn of this.#listeners) {
			try {
				fn();
			} catch {
				// one key failing to draw must not stop the others
			}
		}
	}
}
