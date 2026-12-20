import { fit } from "../titles.js";
import { GlanceAction, NotSetUp } from "./base.js";

/** Settings: { scene: id, sceneName: name when it was chosen } */
export class SwitchScene extends GlanceAction {
	manifestId = "app.glance.displays.scene";
	tick = false; // the key lights up when its scene is the current one

	look(settings, state) {
		if (!settings.scene) return { title: "Choose\nscene" };
		const scene = find(settings, state);
		return { title: fit(scene?.name || settings.sceneName || ""), state: scene?.active ? 1 : 0 };
	}

	async press(settings, state, client) {
		if (!settings.scene) throw new NotSetUp();
		await client.setScene(find(settings, state)?.id ?? settings.scene);
	}
}

/** The chosen scene as Glance has it now: by id, or by name if it was made again since. */
function find(settings, state) {
	const scenes = state?.scenes ?? [];
	const name = String(settings.sceneName ?? "").toLowerCase();
	return scenes.find((s) => s.id === settings.scene) ?? (name ? scenes.find((s) => s.name.toLowerCase() === name) : undefined);
}
