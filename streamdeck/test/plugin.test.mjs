// Runs the built plugin (bin/plugin.js) the way Stream Deck would, against a pretend Stream Deck
// and the pretend Glance. Build first: npm run build.
//
// This checks the messages the plugin sends. It cannot check how a real Stream Deck shows them.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { WebSocketServer } from "ws";

import { FAKE_KEY, startFakeGlance } from "./fake-glance.mjs";

const PLUGIN = fileURLToPath(new URL("../app.glance.displays.sdPlugin/", import.meta.url));
const UUID = "app.glance.displays";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

let fake, deck, child, socket, home;
const sent = []; // everything the plugin has told Stream Deck
let globalSettings = {};
let output = "";

const toPlugin = (msg) => socket.send(JSON.stringify(msg));
const appear = (action, context, settings, event = "willAppear") =>
	toPlugin({ event, action: `${UUID}.${action}`, context, device: "dev1", payload: { controller: "Keypad", coordinates: { column: 0, row: 0 }, isInMultiAction: false, settings, state: 0 } });
const press = (action, context, settings) =>
	toPlugin({ event: "keyDown", action: `${UUID}.${action}`, context, device: "dev1", payload: { controller: "Keypad", coordinates: { column: 0, row: 0 }, isInMultiAction: false, settings, state: 0 } });
const fromPanel = (action, context, payload) => toPlugin({ event: "sendToPlugin", action: `${UUID}.${action}`, context, payload });

/** Waits for the plugin to send something that matches, looking only at what came after `from`. */
async function seen(match, from = 0, ms = 4000) {
	const end = Date.now() + ms;
	for (;;) {
		const hit = sent.slice(from).find(match);
		if (hit) return hit;
		if (Date.now() > end) assert.fail("the plugin did not send what was expected. It sent: " + JSON.stringify(sent.slice(from).map((m) => [m.event, m.context, m.payload])));
		await sleep(25);
	}
}

before(async () => {
	assert.ok(existsSync(join(PLUGIN, "bin/plugin.js")), "run npm run build first");
	fake = await startFakeGlance();

	// A copy, so the log files the plugin writes do not land in the real plugin folder.
	home = mkdtempSync(join(tmpdir(), "glance-sd-"));
	cpSync(join(PLUGIN, "manifest.json"), join(home, "manifest.json"));
	cpSync(join(PLUGIN, "bin"), join(home, "bin"), { recursive: true });

	deck = new WebSocketServer({ port: 0, host: "127.0.0.1" });
	await new Promise((ok) => deck.once("listening", ok));
	const connected = new Promise((ok) => deck.once("connection", ok));
	deck.on("connection", (ws) => {
		socket = ws;
		ws.on("message", (data) => {
			const msg = JSON.parse(data);
			sent.push(msg);
			// What Stream Deck itself does with settings.
			if (msg.event === "getGlobalSettings") toPlugin({ event: "didReceiveGlobalSettings", id: msg.id, payload: { settings: globalSettings } });
			if (msg.event === "setGlobalSettings") globalSettings = msg.payload;
		});
	});

	const info = {
		application: { font: "Segoe UI", language: "en", platform: "windows", platformVersion: "10.0.26100", version: "7.1.0.22000" },
		plugin: { uuid: UUID, version: "0.1.0.0" },
		colors: { buttonMouseOverBackgroundColor: "#464646FF", buttonPressedBackgroundColor: "#303030FF", buttonPressedBorderColor: "#646464FF", buttonPressedTextColor: "#969696FF", highlightColor: "#0078FFFF" },
		devicePixelRatio: 1,
		devices: [{ id: "dev1", name: "Stream Deck", size: { columns: 5, rows: 3 }, type: 0 }],
	};
	child = spawn(process.execPath, ["bin/plugin.js", "-port", String(deck.address().port), "-pluginUUID", UUID, "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)], { cwd: home });
	child.stdout.on("data", (d) => (output += d));
	child.stderr.on("data", (d) => (output += d));
	await Promise.race([connected, sleep(8000).then(() => assert.fail("the plugin never connected:\n" + output))]);
	await seen((m) => m.event === "registerPlugin" && m.uuid === UUID);
	await seen((m) => m.event === "getGlobalSettings");
});

after(async () => {
	child?.kill();
	await new Promise((ok) => (child && child.exitCode === null ? child.once("exit", ok) : ok()));
	await new Promise((ok) => deck.close(ok));
	await fake.close();
	try {
		rmSync(home, { recursive: true, force: true });
	} catch {
		// Windows can hold the log file open a moment longer; it is in the temp folder anyway
	}
});

test("a key with nothing chosen says so, and a press on it shows the warning sign", async () => {
	const from = sent.length;
	appear("scene", "empty", {});
	await seen((m) => m.event === "setTitle" && m.context === "empty" && m.payload.title === "Choose\nscene", from);
	press("scene", "empty", {});
	await seen((m) => m.event === "showAlert" && m.context === "empty", from);
});

test("before a link is saved, the panel is told to paste one", async () => {
	const from = sent.length;
	toPlugin({ event: "propertyInspectorDidAppear", action: `${UUID}.scene`, context: "empty", device: "dev1" });
	fromPanel("scene", "empty", { event: "hello" });
	const reply = await seen((m) => m.event === "sendToPropertyInspector", from);
	assert.equal(reply.payload.ok, false);
	assert.equal(reply.payload.text, "Paste the Glance link first");
});

test("a link that is not one is turned down and not saved", async () => {
	const from = sent.length;
	fromPanel("scene", "empty", { event: "setLink", link: "http://192.168.1.50:7420/" });
	const reply = await seen((m) => m.event === "sendToPropertyInspector", from);
	assert.equal(reply.payload.ok, false);
	assert.equal(reply.payload.text, "That link has no key. Use Copy link under Phone and network in Glance");
	assert.deepEqual(globalSettings, {});
});

test("a link to the wrong place gives the plain error", async () => {
	const from = sent.length;
	fromPanel("scene", "empty", { event: "setLink", link: "http://127.0.0.1:9/#" + FAKE_KEY });
	const reply = await seen((m) => m.event === "sendToPropertyInspector", from, 8000);
	assert.equal(reply.payload.ok, false);
	assert.equal(reply.payload.text, "Could not reach Glance at that address");
});

test("pasting the phone link saves address and key, and reports the scenes", async () => {
	const from = sent.length;
	fromPanel("scene", "empty", { event: "setLink", link: fake.link });
	const reply = await seen((m) => m.event === "sendToPropertyInspector", from);
	assert.equal(reply.payload.ok, true);
	assert.equal(reply.payload.text, "Connected to Glance, 3 scenes");
	assert.equal(reply.payload.address, fake.address);
	assert.deepEqual(reply.payload.scenes, [{ id: "s1", name: "Desk" }, { id: "s2", name: "Couch" }, { id: "s3", name: "Work from home" }]);
	assert.equal(reply.payload.displays.length, 3);
	assert.deepEqual(globalSettings, { address: fake.address, key: FAKE_KEY });
	assert.ok(!JSON.stringify(reply).includes(FAKE_KEY), "the key is not sent back to the panel");
});

test("scene keys show their names and which scene is current", async () => {
	const from = sent.length;
	appear("scene", "desk", { scene: "s1", sceneName: "Desk" });
	appear("scene", "couch", { scene: "s2", sceneName: "Couch" });
	appear("scene", "wfh", { scene: "s3", sceneName: "Old name" });
	await seen((m) => m.event === "setTitle" && m.context === "desk" && m.payload.title === "Desk", from);
	await seen((m) => m.event === "setState" && m.context === "desk" && m.payload.state === 1, from);
	await seen((m) => m.event === "setTitle" && m.context === "couch" && m.payload.title === "Couch", from);
	await seen((m) => m.event === "setState" && m.context === "couch" && m.payload.state === 0, from);
	// The name comes from Glance, so a renamed scene shows its new name, over two lines.
	await seen((m) => m.event === "setTitle" && m.context === "wfh" && m.payload.title === "Work from\nhome", from);
});

test("pressing a scene key switches the scene and the keys follow", async () => {
	const from = sent.length;
	press("scene", "couch", { scene: "s2", sceneName: "Couch" });
	await seen((m) => m.event === "setState" && m.context === "couch" && m.payload.state === 1, from);
	await seen((m) => m.event === "setState" && m.context === "desk" && m.payload.state === 0, from);
	assert.equal(fake.state.scenes.find((s) => s.active).id, "s2");
	assert.ok(!sent.slice(from).some((m) => m.event === "showAlert"));
});

test("a screen key sends the screen to the chosen input", async () => {
	const from = sent.length;
	const settings = { display: "d2", displayName: "Side monitor", input: "12", inputName: "Mac" };
	appear("input", "side-mac", settings);
	await seen((m) => m.event === "setTitle" && m.context === "side-mac" && m.payload.title === "Side…\nMac", from);
	press("input", "side-mac", settings);
	await seen((m) => m.event === "showOk" && m.context === "side-mac", from);
	assert.equal(fake.state.displays[1].input, "12");
});

test("a power key turns a screen off, on, or the other way", async () => {
	const from = sent.length;
	appear("power", "main-off", { display: "d1", displayName: "Main monitor", mode: "off" });
	await seen((m) => m.event === "setTitle" && m.context === "main-off" && m.payload.title === "Main…\nOff", from);
	press("power", "main-off", { display: "d1", mode: "off" });
	await seen((m) => m.event === "showOk" && m.context === "main-off", from);
	assert.equal(fake.state.displays[0].presence, "off");

	// The TV starts off, so "the other way" turns it on.
	const tv = { display: "d3", displayName: "TV", mode: "toggle" };
	appear("power", "tv", tv);
	await seen((m) => m.event === "setTitle" && m.context === "tv" && m.payload.title === "TV\nOff or on", from);
	const mark = sent.length;
	press("power", "tv", tv);
	await seen((m) => m.event === "showOk" && m.context === "tv", mark);
	assert.equal(fake.state.displays[2].presence, "here");
});

test("Test in the panel reports the connection, and a new key in Glance is noticed", async () => {
	let from = sent.length;
	fromPanel("scene", "empty", { event: "test" });
	assert.equal((await seen((m) => m.event === "sendToPropertyInspector", from)).payload.text, "Connected to Glance, 3 scenes");

	fake.key = "a-new-key-made-in-glance-0000000";
	from = sent.length;
	fromPanel("scene", "empty", { event: "test" });
	const reply = await seen((m) => m.event === "sendToPropertyInspector", from);
	assert.equal(reply.payload.ok, false);
	assert.equal(reply.payload.text, "Glance did not accept the key. Copy the phone link again");

	const mark = sent.length;
	press("scene", "desk", { scene: "s1", sceneName: "Desk" });
	await seen((m) => m.event === "showAlert" && m.context === "desk", mark);
});

test("the key is nowhere in what the plugin wrote or logged", async () => {
	const logs = join(home, "logs");
	let text = output;
	const files = existsSync(logs) ? readdirSync(logs) : [];
	for (const f of files) text += readFileSync(join(logs, f), "utf8");
	assert.ok(files.length > 0, "the plugin wrote a log");
	assert.ok(text.includes("Glance: connected"), "the log notes the connection");
	assert.ok(!text.includes(FAKE_KEY), "the key is not in the log");
	for (const r of fake.requests) assert.ok(!r.url.includes(FAKE_KEY) && !r.url.includes("key="), "the key is not in an address");
	// Apart from saving it in Stream Deck's own settings store, the key is never sent to Stream Deck.
	for (const m of sent) if (m.event !== "setGlobalSettings") assert.ok(!JSON.stringify(m).includes(FAKE_KEY), m.event);
});
