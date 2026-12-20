// Bundles src/plugin.js and everything it needs into the one file Stream Deck runs.
import { build } from "esbuild";
import { writeFileSync } from "node:fs";

const out = "app.glance.displays.sdPlugin/bin";

await build({
	entryPoints: ["src/plugin.js"],
	outfile: `${out}/plugin.js`,
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node24", // the Node.js version asked for in manifest.json
	// Optional speed-ups for the ws package. It works without them.
	external: ["bufferutil", "utf-8-validate"],
	// ws is written the older way and calls require(), which a module does not have by default.
	banner: { js: 'import { createRequire as __createRequire } from "node:module";\nconst require = __createRequire(import.meta.url);' },
	legalComments: "none",
	logLevel: "info",
});

// Tells Node.js that plugin.js is a module.
writeFileSync(`${out}/package.json`, JSON.stringify({ type: "module" }) + "\n");
