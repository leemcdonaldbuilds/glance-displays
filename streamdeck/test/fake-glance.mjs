// A stand-in for Glance, for tests. It answers the same four addresses as the real thing
// (see ui/src-tauri/src/remote.rs) with made-up scenes and screens.
//
// Run it by hand:  node test/fake-glance.mjs [port]
// then use the link it prints.

import http from "node:http";
import { pathToFileURL } from "node:url";

export const FAKE_KEY = "0123456789abcdeffedcba9876543210";

export function makeState() {
	return {
		name: "Desk PC",
		scenes: [
			{ id: "s1", name: "Desk", active: true },
			{ id: "s2", name: "Couch", active: false },
			{ id: "s3", name: "Work from home", active: false },
		],
		displays: [
			{ id: "d1", name: "Main monitor", tint: "#4cc2ff", presence: "here", input: "0f", inputs: [{ code: "0f", label: "DisplayPort 1", machine: "This PC" }, { code: "11", label: "HDMI 1", machine: "Work laptop" }] },
			{ id: "d2", name: "Side monitor", tint: "#7ad88c", presence: "here", input: "11", inputs: [{ code: "11", label: "HDMI 1" }, { code: "12", label: "HDMI 2", machine: "Mac" }] },
			{ id: "d3", name: "TV", tint: "#f5a05a", presence: "off" },
		],
	};
}

/**
 * @param {{ key?: string, port?: number, host?: string }} [options]
 * @returns {Promise<{ address: string, link: string, key: string, state: any, requests: { method: string, url: string }[], switchedOff: boolean, garbage: boolean, close: () => Promise<void> }>}
 */
export async function startFakeGlance(options = {}) {
	const key = options.key ?? FAKE_KEY;
	const fake = { key, state: makeState(), requests: [], switchedOff: false, garbage: false };

	const display = (v) => fake.state.displays.find((d) => d.id === v) ?? fake.state.displays.find((d) => d.name.toLowerCase() === String(v).toLowerCase());

	const server = http.createServer((req, res) => {
		let body = "";
		req.on("data", (c) => (body += c));
		req.on("end", () => {
			fake.requests.push({ method: req.method, url: req.url });
			const reply = (code, kind, text) => res.writeHead(code, { "Content-Type": kind }).end(text);
			if (fake.switchedOff) return reply(403, "text/plain", "Remote control is switched off in Glance");
			const path = req.url.split("?")[0];
			if (path === "/" && req.method === "GET") return reply(200, "text/html", "<h1>Glance</h1>");
			// Header only. The real Glance also takes ?key=, which the plugin must never use.
			if (req.headers.authorization !== "Bearer " + fake.key) return reply(401, "text/plain", "Wrong or missing key");
			if (fake.garbage) return reply(200, "text/html", "<html>router login</html>");
			let json = null;
			try {
				json = JSON.parse(body);
			} catch {
				// same as the real thing: a body that is not JSON counts as empty
			}
			const arg = (name) => (json && typeof json[name] === "string" ? json[name] : undefined);

			if (path === "/api/state") return reply(200, "application/json", JSON.stringify(fake.state));
			if (path === "/api/scene") {
				const want = arg("scene");
				if (!want) return reply(400, "text/plain", "Missing a value");
				const s = fake.state.scenes.find((x) => x.id === want) ?? fake.state.scenes.find((x) => x.name.toLowerCase() === want.toLowerCase());
				if (s) fake.state.scenes.forEach((x) => (x.active = x === s));
				return reply(200, "application/json", '{"ok":true}');
			}
			if (path === "/api/input") {
				const d = arg("display") && display(arg("display"));
				const want = arg("input");
				if (!arg("display") || !want) return reply(400, "text/plain", "Missing a value");
				const n = d?.inputs?.find((i) => [i.code, i.machine, i.label].some((v) => v?.toLowerCase() === want.toLowerCase()));
				if (d && n) {
					d.input = n.code;
					d.presence = n.machine === "This PC" ? "here" : "away";
				}
				return reply(200, "application/json", '{"ok":true}');
			}
			if (path === "/api/power") {
				if (!arg("display")) return reply(400, "text/plain", "Missing a value");
				const d = display(arg("display"));
				if (d) d.presence = json.on === true ? "here" : "off";
				return reply(200, "application/json", '{"ok":true}');
			}
			return reply(404, "text/plain", "Not found");
		});
	});

	await new Promise((ok) => server.listen(options.port ?? 0, options.host ?? "127.0.0.1", ok));
	fake.address = `http://127.0.0.1:${server.address().port}`;
	fake.link = `${fake.address}/#${key}`;
	fake.close = () =>
		new Promise((ok) => {
			server.closeAllConnections?.();
			server.close(() => ok());
		});
	return fake;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	const fake = await startFakeGlance({ port: Number(process.argv[2]) || 7421 });
	console.log("Pretend Glance is running. Paste this link into the plugin:");
	console.log(fake.link);
}
