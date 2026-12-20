// Settings panel for all three actions. Stream Deck loads the page, then calls
// connectElgatoStreamDeckSocket with a port to talk to it on.
//
// The page never talks to Glance itself and never keeps the key. A pasted link goes straight to
// the plugin, which stores it, tries it and sends back only the address and the lists below.

(function () {
	"use strict";

	const $ = (id) => document.getElementById(id);
	let ws = null;
	let uuid = "";
	let action = "";
	let settings = {};
	let state = null; // what the plugin last sent: { address, ok, text, scenes, displays }
	let helloTimer = null;

	const send = (msg) => ws && ws.readyState === 1 && ws.send(JSON.stringify(msg));
	const toPlugin = (payload) => send({ event: "sendToPlugin", action, context: uuid, payload });

	function save(patch) {
		settings = Object.assign({}, settings, patch);
		send({ event: "setSettings", action, context: uuid, payload: settings });
	}

	/** Fills a list, keeping the saved choice in it even when Glance cannot be reached. */
	function fill(select, items, chosen, chosenName, prompt) {
		if (!select) return;
		select.textContent = "";
		const add = (value, label) => {
			const o = document.createElement("option");
			o.value = value;
			o.textContent = label;
			select.appendChild(o);
		};
		if (!chosen) add("", prompt);
		if (chosen && !items.some((i) => i.value === chosen)) add(chosen, chosenName || "Saved choice");
		for (const i of items) add(i.value, i.label);
		select.value = chosen || "";
		select.disabled = select.options.length === (chosen ? 0 : 1);
	}

	const inputLabel = (n) => (n.machine ? n.machine + " (" + n.label + ")" : n.label);

	function draw() {
		const scenes = (state && state.scenes) || [];
		const displays = (state && state.displays) || [];

		fill($("scene"), scenes.map((s) => ({ value: s.id, label: s.name })), settings.scene, settings.sceneName, scenes.length ? "Choose a scene" : "No scenes yet");

		const inputPage = !!$("input");
		// Only screens with inputs to choose from can be sent to another computer.
		const usable = inputPage ? displays.filter((d) => d.inputs.length) : displays;
		fill($("display"), usable.map((d) => ({ value: d.id, label: d.name })), settings.display, settings.displayName, usable.length ? "Choose a screen" : inputPage ? "No screens with inputs yet" : "No screens yet");

		if (inputPage) {
			const d = displays.find((x) => x.id === settings.display);
			const inputs = d ? d.inputs : [];
			fill($("input"), inputs.map((n) => ({ value: n.code, label: inputLabel(n) })), settings.input, settings.inputName, d ? "Choose where to send it" : "Choose a screen first");
		}

		if ($("mode")) $("mode").value = settings.mode || "off";
	}

	function showResult(msg) {
		const el = $("result");
		el.textContent = msg.text || "";
		el.className = "result " + (msg.ok ? "good" : "bad");
		$("link").placeholder = msg.address ? "Saved for " + msg.address.replace(/^https?:\/\//, "") : "Paste the link here";
		if (msg.saved) $("link").value = "";
	}

	function onMessage(msg) {
		if (msg.event === "didReceiveSettings") {
			settings = (msg.payload && msg.payload.settings) || {};
			draw();
		} else if (msg.event === "sendToPropertyInspector" && msg.payload && msg.payload.event === "state") {
			clearInterval(helloTimer);
			// A link that was turned down leaves the lists as they were.
			if (!msg.payload.rejected) state = msg.payload;
			showResult(msg.payload);
			draw();
		}
	}

	function sendLink() {
		const link = $("link").value.trim();
		if (!link) return false;
		$("result").className = "result";
		$("result").textContent = "Trying the link";
		toPlugin({ event: "setLink", link });
		return true;
	}

	function wire() {
		const on = (id, fn) => $(id) && $(id).addEventListener("change", fn);
		const name = (select) => (select.selectedOptions[0] ? select.selectedOptions[0].textContent : "");

		on("scene", (e) => e.target.value && save({ scene: e.target.value, sceneName: name(e.target) }));
		on("display", (e) => {
			if (!e.target.value) return;
			// A different screen has different inputs, so the old choice no longer applies.
			save($("input") ? { display: e.target.value, displayName: name(e.target), input: "", inputName: "" } : { display: e.target.value, displayName: name(e.target), mode: $("mode").value });
			draw();
		});
		on("input", (e) => {
			if (!e.target.value) return;
			const d = ((state && state.displays) || []).find((x) => x.id === settings.display);
			const n = d && d.inputs.find((x) => x.code === e.target.value);
			save({ input: e.target.value, inputName: n ? n.machine || n.label : name(e.target) });
		});
		on("mode", (e) => save({ mode: e.target.value }));

		$("link").addEventListener("paste", () => setTimeout(sendLink, 0));
		$("link").addEventListener("keydown", (e) => e.key === "Enter" && sendLink());
		$("test").addEventListener("click", () => {
			if (sendLink()) return;
			$("result").className = "result";
			$("result").textContent = "Trying Glance";
			toPlugin({ event: "test" });
		});
	}

	window.connectElgatoStreamDeckSocket = (port, id, registerEvent, _info, actionInfo) => {
		uuid = id;
		try {
			const info = JSON.parse(actionInfo);
			action = info.action;
			settings = (info.payload && info.payload.settings) || {};
		} catch {
			settings = {};
		}
		draw();

		ws = new WebSocket("ws://127.0.0.1:" + port);
		ws.onopen = () => {
			send({ event: registerEvent, uuid });
			// The plugin may not know this panel is open yet, so ask until it answers.
			let tries = 0;
			const hello = () => (++tries > 8 ? clearInterval(helloTimer) : toPlugin({ event: "hello" }));
			hello();
			helloTimer = setInterval(hello, 700);
		};
		ws.onmessage = (m) => {
			try {
				onMessage(JSON.parse(m.data));
			} catch {
				// not for this page
			}
		};
	};

	wire();
	draw();
})();
