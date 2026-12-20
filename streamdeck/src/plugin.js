// Glance for Stream Deck. Keys that switch scenes, send a screen to another computer and
// turn a screen off or on, by talking to Glance on the home network.

import streamDeck from "@elgato/streamdeck";

import { SendScreen } from "./actions/input.js";
import { ScreenPower } from "./actions/power.js";
import { SwitchScene } from "./actions/scene.js";
import { connectedText, errorKind, errorText, GlanceError, parseLink } from "./glance.js";
import { Hub } from "./hub.js";

const hub = new Hub();

streamDeck.actions.registerAction(new SwitchScene(hub));
streamDeck.actions.registerAction(new SendScreen(hub));
streamDeck.actions.registerAction(new ScreenPower(hub));

// Note in the log when the connection comes or goes. Only a short word, never the address or key.
let lastKind;
hub.onChange(() => {
	const kind = hub.error ? errorKind(hub.error) : hub.state ? "connected" : "waiting";
	if (kind !== lastKind) streamDeck.logger.info(`Glance: ${kind}`);
	lastKind = kind;
});

/** What the settings panel needs to fill its lists. No key in here. */
function forPanel() {
	const state = hub.state;
	return {
		event: "state",
		address: hub.address,
		ok: !!state && !hub.error,
		text: hub.error ? errorText(hub.error) : state ? connectedText(state) : "",
		scenes: (state?.scenes ?? []).map((s) => ({ id: s.id, name: s.name })),
		displays: (state?.displays ?? []).map((d) => ({ id: d.id, name: d.name, presence: d.presence ?? "", inputs: d.inputs.map((n) => ({ code: n.code, label: n.label, machine: n.machine ?? "" })) })),
	};
}

const tell = (payload) => streamDeck.ui.sendToPropertyInspector(payload).catch(() => {});

// Messages from the settings panel.
streamDeck.ui.onSendToPlugin(async (ev) => {
	const msg = ev.payload && typeof ev.payload === "object" ? ev.payload : {};
	if (msg.event === "setLink") {
		let link;
		try {
			link = parseLink(msg.link);
		} catch (e) {
			await tell({ event: "state", ...forPanel(), ok: false, text: errorText(e), rejected: true });
			return;
		}
		await streamDeck.settings.setGlobalSettings(link);
		hub.setLink(link);
		await hub.refresh();
		await tell({ ...forPanel(), saved: true });
	} else if (msg.event === "forget") {
		await streamDeck.settings.setGlobalSettings({});
		hub.setLink({});
		await tell(forPanel());
	} else if (msg.event === "hello" || msg.event === "test") {
		if (!hub.client.ready) {
			await tell({ ...forPanel(), ok: false, text: errorText(new GlanceError("no-link")) });
			return;
		}
		await hub.refresh();
		await tell(forPanel());
	}
});

// The link is kept in the plugin's global settings, which Stream Deck stores on this computer.
streamDeck.settings.onDidReceiveGlobalSettings((ev) => hub.setLink(ev.settings));

await streamDeck.connect();
hub.setLink(await streamDeck.settings.getGlobalSettings());
