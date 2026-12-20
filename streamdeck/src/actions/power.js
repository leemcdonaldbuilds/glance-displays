import { fit } from "../titles.js";
import { GlanceAction, NotSetUp } from "./base.js";

const WORDS = { off: "Off", on: "On", toggle: "Off or on" };

/** Settings: { display: id, displayName, mode: "off" | "on" | "toggle" } */
export class ScreenPower extends GlanceAction {
	manifestId = "app.glance.displays.power";

	look(settings, state) {
		if (!settings.display) return { title: "Choose\nscreen" };
		const display = state?.displays.find((d) => d.id === settings.display);
		return { title: fit(display?.name || settings.displayName || "", 1) + "\n" + (WORDS[settings.mode] ?? WORDS.off) };
	}

	async press(settings, state, client) {
		if (!settings.display) throw new NotSetUp();
		let on = settings.mode === "on";
		if (settings.mode === "toggle") on = state?.displays.find((d) => d.id === settings.display)?.presence === "off";
		await client.setPower(settings.display, on);
	}
}
