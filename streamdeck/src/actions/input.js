import { fit, inputName } from "../titles.js";
import { GlanceAction, NotSetUp } from "./base.js";

/** Settings: { display: id, displayName, input: code, inputName } */
export class SendScreen extends GlanceAction {
	manifestId = "app.glance.displays.input";

	look(settings, state) {
		if (!settings.display || !settings.input) return { title: "Choose\nscreen" };
		const display = state?.displays.find((d) => d.id === settings.display);
		const input = display?.inputs.find((n) => n.code === settings.input);
		const title = fit(display?.name || settings.displayName || "", 1) + "\n" + fit(inputName(input) || settings.inputName || "", 1);
		// Lit while the screen is showing this PC on that very input, the same rule the phone page uses.
		return { title, state: display?.presence === "here" && display.input === settings.input ? 1 : 0 };
	}

	async press(settings, _state, client) {
		if (!settings.display || !settings.input) throw new NotSetUp();
		await client.setInput(settings.display, settings.input);
	}
}
