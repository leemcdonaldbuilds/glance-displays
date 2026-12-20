// Tries the part of the plugin that talks to Glance against the pretend Glance in this folder.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

import { connectedText, errorText, GlanceClient, GlanceError, MESSAGES, parseLink } from "../src/glance.js";
import { Hub } from "../src/hub.js";
import { fit } from "../src/titles.js";
import { FAKE_KEY, makeState, startFakeGlance } from "./fake-glance.mjs";

let fake;
before(async () => (fake = await startFakeGlance()));
after(() => fake.close());
beforeEach(() => {
	fake.state = makeState();
	fake.requests.length = 0;
	fake.switchedOff = false;
	fake.garbage = false;
});

const kind = (k) => (e) => e instanceof GlanceError && e.kind === k;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

test("parseLink splits the phone link into address and key", () => {
	assert.deepEqual(parseLink("http://192.168.1.50:7420/#abc123"), { address: "http://192.168.1.50:7420", key: "abc123" });
	assert.deepEqual(parseLink("  http://192.168.1.50:7420/#abc123\n"), { address: "http://192.168.1.50:7420", key: "abc123" });
	assert.deepEqual(parseLink("192.168.1.50:7420/#abc123"), { address: "http://192.168.1.50:7420", key: "abc123" });
	assert.deepEqual(parseLink("<http://desk-pc:7420/#abc123>"), { address: "http://desk-pc:7420", key: "abc123" });
	assert.deepEqual(parseLink("http://192.168.1.50:7420/?key=abc123"), { address: "http://192.168.1.50:7420", key: "abc123" });
	assert.deepEqual(parseLink(fake.link), { address: fake.address, key: FAKE_KEY });
});

test("parseLink turns down things that are not a Glance link", () => {
	assert.throws(() => parseLink(""), kind("bad-link"));
	assert.throws(() => parseLink(undefined), kind("bad-link"));
	assert.throws(() => parseLink("hello there"), kind("bad-link"));
	assert.throws(() => parseLink("ftp://192.168.1.50/#abc"), kind("bad-link"));
	assert.throws(() => parseLink("http://192.168.1.50:7420/"), kind("no-key"));
	assert.throws(() => parseLink("http://192.168.1.50:7420/#"), kind("no-key"));
	assert.throws(() => parseLink("http://192.168.1.50:7420/#a%0Ab"), kind("bad-link"));
});

test("getState reads scenes and screens", async () => {
	const state = await new GlanceClient(parseLink(fake.link)).getState();
	assert.equal(state.name, "Desk PC");
	assert.deepEqual(state.scenes.map((s) => [s.id, s.name, s.active]), [["s1", "Desk", true], ["s2", "Couch", false], ["s3", "Work from home", false]]);
	assert.equal(state.displays.length, 3);
	assert.deepEqual(state.displays[0].inputs[1], { code: "11", label: "HDMI 1", machine: "Work laptop" });
	assert.deepEqual(state.displays[2].inputs, [], "a screen with no inputs gets an empty list");
	assert.equal(connectedText(state), "Connected to Glance, 3 scenes");
	assert.equal(connectedText({ scenes: [{}] }), "Connected to Glance, 1 scene");
});

test("setScene, setInput and setPower change what Glance reports", async () => {
	const glance = new GlanceClient(parseLink(fake.link));
	await glance.setScene("s2");
	assert.deepEqual((await glance.getState()).scenes.map((s) => s.active), [false, true, false]);

	await glance.setInput("d1", "11");
	let d1 = (await glance.getState()).displays[0];
	assert.equal(d1.input, "11");
	assert.equal(d1.presence, "away");

	await glance.setPower("d2", false);
	assert.equal((await glance.getState()).displays[1].presence, "off");
	await glance.setPower("d2", true);
	assert.equal((await glance.getState()).displays[1].presence, "here");
});

test("the key goes in the header and never in the address", async () => {
	const glance = new GlanceClient(parseLink(fake.link));
	await glance.getState();
	await glance.setScene("s3");
	await glance.setInput("d1", "0f");
	await glance.setPower("d1", false);
	assert.equal(fake.requests.length, 4);
	assert.deepEqual(fake.requests.map((r) => `${r.method} ${r.url}`), ["GET /api/state", "POST /api/scene", "POST /api/input", "POST /api/power"]);
	for (const r of fake.requests) assert.ok(!r.url.includes(FAKE_KEY) && !r.url.includes("?"));
	assert.ok(!glance.address.includes(FAKE_KEY));
});

test("a wrong key is reported as such, without repeating it", async () => {
	const glance = new GlanceClient({ address: fake.address, key: "not-the-right-key" });
	const err = await glance.getState().then(() => null, (e) => e);
	assert.ok(kind("wrong-key")(err));
	assert.equal(errorText(err), MESSAGES["wrong-key"]);
	assert.ok(!String(err.stack).includes("not-the-right-key"));
	await assert.rejects(glance.setScene("s2"), kind("wrong-key"));
	assert.equal(fake.state.scenes[0].active, true, "nothing changed");
});

test("plain errors for the other ways it can fail", async () => {
	const link = parseLink(fake.link);
	await assert.rejects(new GlanceClient({}).getState(), kind("no-link"));

	// Nothing listens on port 9 of this machine.
	const err = await new GlanceClient({ address: "http://127.0.0.1:9", key: FAKE_KEY }).getState().then(() => null, (e) => e);
	assert.ok(kind("unreachable")(err));
	assert.equal(err.message, "Could not reach Glance at that address");
	assert.ok(!JSON.stringify([err.message, err.stack, err.cause ?? ""]).includes(FAKE_KEY));

	fake.garbage = true;
	await assert.rejects(new GlanceClient(link).getState(), kind("bad-reply"));
	fake.garbage = false;

	fake.switchedOff = true;
	await assert.rejects(new GlanceClient(link).getState(), kind("switched-off"));
});

test("a Glance that never answers is given up on", async () => {
	const slow = () => new Promise((_, no) => setTimeout(() => no(new Error("aborted")), 50));
	await assert.rejects(new GlanceClient(parseLink(fake.link), { fetch: slow, timeout: 20 }).getState(), kind("unreachable"));
});

test("the hub keeps asking while a key is on show, and notices a change", async () => {
	const hub = new Hub({ pollMs: 40, afterPressMs: [10] });
	let changes = 0;
	hub.onChange(() => changes++);
	hub.setLink(parseLink(fake.link));
	hub.watch();
	try {
		await sleep(120);
		assert.equal(hub.error, null);
		assert.equal(hub.state.scenes.find((s) => s.active).name, "Desk");
		const quiet = changes;
		await sleep(120);
		assert.equal(changes, quiet, "no news, no redraw");

		await hub.client.setScene("s2");
		hub.refreshSoon();
		await sleep(120);
		assert.equal(hub.state.scenes.find((s) => s.active).name, "Couch");
		assert.ok(changes > quiet);

		// Glance goes away: the last answer is kept so keys keep their names.
		fake.switchedOff = true;
		await sleep(120);
		assert.equal(hub.error.kind, "switched-off");
		assert.equal(hub.state.scenes.length, 3);

		fake.switchedOff = false;
		await sleep(120);
		assert.equal(hub.error, null);
	} finally {
		hub.unwatch();
	}
	const asked = fake.requests.length;
	await sleep(150);
	assert.equal(fake.requests.length, asked, "stops asking once no key is on show");
});

test("names are cut to fit a key", () => {
	assert.equal(fit("Desk"), "Desk");
	assert.equal(fit("Work from home"), "Work from\nhome");
	assert.equal(fit("Main monitor", 1), "Main…");
	assert.equal(fit("Everything on at once please"), "Everything\non at…");
	assert.equal(fit(""), "");
});
