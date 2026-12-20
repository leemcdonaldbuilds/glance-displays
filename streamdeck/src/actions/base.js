// What the three actions have in common: remember which keys are on show, redraw them when
// Glance says something new, and turn a press into a call to Glance.

import streamDeck, { SingletonAction } from "@elgato/streamdeck";

import { errorKind } from "../glance.js";

export class GlanceAction extends SingletonAction {
	/** Show a tick after a press that worked. Off for keys that show the result themselves. */
	tick = true;

	/** @type {import("../hub.js").Hub} */
	hub;
	/** @type {Map<string, { action: any, settings: any, title?: string, state?: number }>} */
	#shown = new Map();

	/** @param {import("../hub.js").Hub} hub */
	constructor(hub) {
		super();
		this.hub = hub;
		hub.onChange(() => {
			for (const key of this.#shown.values()) void this.#draw(key);
		});
	}

	/**
	 * What a key should show. Overridden by each action.
	 * @returns {{ title: string, state?: number }}
	 */
	look(_settings, _state) {
		return { title: "" };
	}

	/** What a press does. Overridden by each action. Throws if the key is not set up. */
	async press(_settings, _state, _client) {}

	onWillAppear(ev) {
		const key = { action: ev.action, settings: ev.payload.settings ?? {} };
		this.#shown.set(ev.action.id, key);
		this.hub.watch();
		return this.#draw(key);
	}

	onWillDisappear(ev) {
		if (this.#shown.delete(ev.action.id)) this.hub.unwatch();
	}

	onDidReceiveSettings(ev) {
		const key = this.#shown.get(ev.action.id);
		if (!key) return;
		key.settings = ev.payload.settings ?? {};
		return this.#draw(key);
	}

	async onKeyDown(ev) {
		try {
			await this.press(ev.payload.settings ?? {}, this.hub.state, this.hub.client);
			if (this.tick) await ev.action.showOk();
			this.hub.refreshSoon();
		} catch (e) {
			// Only a short word for what went wrong. Never the address, the key or the settings.
			streamDeck.logger.warn(`${this.manifestId}: press failed (${errorKind(e)})`);
			await ev.action.showAlert();
			void this.hub.refresh();
		}
	}

	async #draw(key) {
		const { title, state = 0 } = this.look(key.settings, this.hub.state);
		try {
			if (title !== key.title) {
				key.title = title;
				await key.action.setTitle(title);
			}
			if (state !== key.state && key.action.isKey()) {
				key.state = state;
				await key.action.setState(state);
			}
		} catch {
			// the key went away while drawing
		}
	}
}

/** Thrown by `press` when a key has not been given a scene or a screen yet. */
export class NotSetUp extends Error {}
