// Fits names onto a key. A key has room for about nine letters a line.

const WIDTH = 9;

/**
 * Breaks a name over a few short lines, cutting what will not fit.
 * @param {string} text
 * @param {number} [lines] Most lines to use.
 */
export function fit(text, lines = 2) {
	const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
	const out = [];
	let line = "";
	for (const word of words) {
		if (!line) line = word;
		else if ((line + " " + word).length <= WIDTH) line += " " + word;
		else {
			out.push(line);
			line = word;
		}
	}
	if (line) out.push(line);
	const kept = out.slice(0, lines).map((l) => (l.length > WIDTH + 1 ? l.slice(0, WIDTH) + "…" : l));
	if (out.length > lines && kept.length) {
		const last = kept[kept.length - 1];
		kept[kept.length - 1] = (last.length >= WIDTH ? last.slice(0, WIDTH - 1) : last) + "…";
	}
	return kept.join("\n");
}

/** What to call an input: the computer plugged into it if known, otherwise its label. */
export function inputName(input) {
	return input?.machine || input?.label || "";
}
