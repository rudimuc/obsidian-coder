import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import esbuild from "esbuild";

async function loadPlugin() {
	const mockObsidian = {
		name: "mock-obsidian",
		setup(build) {
			build.onResolve({ filter: /^obsidian$/ }, () => ({
				path: "obsidian",
				namespace: "mock-obsidian",
			}));
			build.onLoad({ filter: /.*/, namespace: "mock-obsidian" }, () => ({
				contents: `
					export class Plugin {
						constructor() {
							this._processors = new Map();
						}
						async loadData() { return {}; }
						async saveData() {}
						addSettingTab() {}
						registerMarkdownCodeBlockProcessor(language, handler) {
							this._processors.set(language, handler);
						}
					}
					export class PluginSettingTab {}
					export class Setting {}
					export class App {}
					export class MarkdownView {}
				`,
				loader: "js",
			}));
		},
	};

	const result = await esbuild.build({
		entryPoints: ["main.ts"],
		bundle: true,
		write: false,
		format: "cjs",
		platform: "node",
		plugins: [mockObsidian],
	});

	const mod = { exports: {} };
	const require = createRequire(import.meta.url);
	const fn = new Function("exports", "require", "module", result.outputFiles[0].text);
	fn(mod.exports, require, mod);
	const CoderPlugin = mod.exports.default;
	const plugin = new CoderPlugin();
	await plugin.onload();
	return plugin;
}

test("ROT18 encoder and decoder are registered on CoderPlugin", async () => {
	const plugin = await loadPlugin();
	const encoder = plugin.getCoder("text", "rot18");
	const decoder = plugin.getCoder("rot18", "text");

	assert.ok(encoder, "Expected text -> rot18 coder to be registered");
	assert.ok(decoder, "Expected rot18 -> text coder to be registered");
	assert.ok(plugin._processors.has("transform-text-rot18"));
	assert.ok(plugin._processors.has("transform-rot18-text"));
});

test("ROT18 shifts letters by 13 and swaps digits 0-4 with 5-9", async () => {
	const plugin = await loadPlugin();
	const encoder = plugin.getCoder("text", "rot18");
	const decoder = plugin.getCoder("rot18", "text");

	assert.ok(encoder && decoder);
	assert.equal(encoder.transform("ABCDEFGHIJKLMNOPQRSTUVWXYZ"), "NOPQRSTUVWXYZABCDEFGHIJKLM");
	assert.equal(encoder.transform("abcdefghijklmnopqrstuvwxyz"), "nopqrstuvwxyzabcdefghijklm");
	assert.equal(encoder.transform("0123456789"), "5678901234");
	assert.equal(encoder.transform("Hello, World! 01234 56789"), "Uryyb, Jbeyq! 56789 01234");
	assert.equal(decoder.transform("Uryyb, Jbeyq! 56789 01234"), "Hello, World! 01234 56789");
});

test("ROT18 preserves non-alphanumeric characters and round-trips", async () => {
	const plugin = await loadPlugin();
	const encoder = plugin.getCoder("text", "rot18");
	const decoder = plugin.getCoder("rot18", "text");

	assert.ok(encoder && decoder);
	const sample = "Test-123_!@#\nLine 2: 987650";
	const encoded = encoder.transform(sample);
	assert.equal(encoded, "Grfg-678_!@#\nYvar 7: 432105");
	assert.equal(decoder.transform(encoded), sample);
	assert.equal(encoder.transform(""), "");
	assert.equal(encoder.checkInput(""), true);
	assert.equal(decoder.checkInput(""), true);
});

test("Markdown processor transforms transform-text-rot18 and transform-rot18-text blocks", async () => {
	const originalDocument = global.document;
	global.document = {
		createTextNode: (text) => ({ nodeType: 3, textContent: text }),
		createElement: (tag) => ({ tagName: tag.toUpperCase(), textContent: "" }),
	};

	try {
		const plugin = await loadPlugin();
		const encodeChildren = [];
		await plugin._processors.get("transform-text-rot18")(
			"Secret 42\n",
			{ appendChild: (node) => encodeChildren.push(node) },
			{}
		);
		assert.equal(encodeChildren.length, 1);
		assert.equal(encodeChildren[0].textContent, "Frperg 97");

		const decodeChildren = [];
		await plugin._processors.get("transform-rot18-text")(
			"Frperg 97\n",
			{ appendChild: (node) => decodeChildren.push(node) },
			{}
		);
		assert.equal(decodeChildren.length, 1);
		assert.equal(decodeChildren[0].textContent, "Secret 42");

		plugin.settings.preserveBreaks = true;
		const preChildren = [];
		await plugin._processors.get("transform-text-rot18")(
			"Abc 12\nDef 34\n",
			{ appendChild: (node) => preChildren.push(node) },
			{}
		);
		assert.equal(preChildren.length, 1);
		assert.equal(preChildren[0].tagName, "PRE");
		assert.equal(preChildren[0].textContent, "Nop 67\nQrs 89");
	} finally {
		global.document = originalDocument;
	}
});

test("Existing coders continue to work without regression", async () => {
	const plugin = await loadPlugin();
	assert.equal(plugin.getCoder("text", "rot13").transform("Hello 123"), "Uryyb 123");
	assert.equal(plugin.getCoder("rot13", "text").transform("Uryyb 123"), "Hello 123");
	assert.equal(plugin.getCoder("text", "atbash").transform("Abc"), "Zyx");
	assert.equal(plugin.getCoder("text", "base16").transform("hi"), "6869");
	assert.equal(plugin.getCoder("text", "base32").transform("hi"), "NBUQ====");
	assert.equal(plugin.getCoder("text", "base64").transform("hi"), "aGk=");
});
