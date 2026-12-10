import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const state = { requests: [] };
globalThis.__chronosTestObsidian = {
	requestUrl: async (request) => {
		state.requests.push(request);
		return {
			status: 200,
			json: {
				choices: [{ message: { content: "- 1969 Moon landing" } }],
			},
		};
	},
};

async function load(path) {
	const result = await build({
		entryPoints: [path],
		bundle: true,
		platform: "node",
		format: "esm",
		write: false,
		plugins: [
			{
				name: "obsidian-test-mock",
				setup(builder) {
					builder.onResolve({ filter: /^obsidian$/ }, () => ({
						path: "obsidian",
						namespace: "mock",
					}));
					builder.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
						contents:
							"export const { requestUrl } = globalThis.__chronosTestObsidian;",
						loader: "js",
					}));
				},
			},
		],
	});
	return import(
		`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
	);
}

const { getProvider } = await load("lib/ai/providers/providerFactory.ts");

test.beforeEach(() => {
	state.requests = [];
});

test("AI/ML API sends the key to api.aimlapi.com with the default model", async () => {
	const result = await getProvider({
		provider: "aimlapi",
		apiKey: "test-key",
	}).toChronos("The Moon landing", "prompt");

	assert.equal(result, "- 1969 Moon landing");
	assert.equal(state.requests.length, 1);
	const [request] = state.requests;
	assert.equal(request.url, "https://api.aimlapi.com/v1/chat/completions");
	assert.equal(new URL(request.url).hostname, "api.aimlapi.com");
	assert.equal(request.headers.Authorization, "Bearer test-key");
	assert.equal(request.headers["HTTP-Referer"], undefined);
	assert.equal(JSON.parse(request.body).model, "openai/gpt-6-luna");
});

test("AI/ML API ignores a stored base URL so the key never goes to another host", async () => {
	await getProvider({
		provider: "aimlapi",
		apiKey: "test-key",
		model: "google/gemini-2.5-flash",
		baseUrl: "https://evil.example.com/v1",
	}).toChronos("text", "prompt");

	const [request] = state.requests;
	assert.equal(new URL(request.url).hostname, "api.aimlapi.com");
	assert.ok(!request.url.includes("evil.example.com"));
	assert.equal(JSON.parse(request.body).model, "google/gemini-2.5-flash");
});

test("AI/ML API requires a key before making a request", async () => {
	await assert.rejects(
		getProvider({ provider: "aimlapi" }).toChronos("text", "prompt"),
		/No AI\/ML API key provided/,
	);
	assert.equal(state.requests.length, 0);
});
