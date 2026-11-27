// Live subtitles: local server for the panel laptop. No dependencies, Node 18+.
//   node server.mjs            -> http://localhost:4173
// It serves the page and creates short-lived OpenAI client secrets so the API key
// never reaches the browser. It listens on 127.0.0.1 only.
import http from "node:http";
import { readFile, appendFile, writeFile, mkdir } from "node:fs/promises";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);

function loadKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY.trim();
  const keyFile = path.join(here, "openai-key.txt");
  if (existsSync(keyFile)) {
    const m = readFileSync(keyFile, "utf8").match(/sk-[A-Za-z0-9_-]{20,}/);
    if (m) return m[0];
  }
  const envFile = path.join(here, ".env");
  if (!existsSync(envFile)) return "";
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?OPENAI_API_KEY\s*=\s*["']?([^"'\s]+)["']?\s*$/);
    if (m) return m[1];
  }
  return "";
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".webm": "audio/webm",
  ".wav": "audio/wav",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json",
};

const SECRETS_URL = "https://api.openai.com/v1/realtime/translations/client_secrets";

// Ask for the richest session first. If the API refuses an option, drop it and retry,
// so a refused extra never costs the subtitles.
async function createSecret(key, { language, noise, english }) {
  const full = { output: { language } };
  const input = {};
  if (english) input.transcription = { model: "gpt-realtime-whisper" };
  if (noise && noise !== "off") input.noise_reduction = { type: noise };
  const attempts = [];
  if (Object.keys(input).length) attempts.push({ ...full, input });
  if (input.transcription && input.noise_reduction)
    attempts.push({ ...full, input: { transcription: input.transcription } });
  attempts.push(full);

  let last = { status: 500, body: { error: { message: "no attempt made" } } };
  for (const audio of attempts) {
    const res = await fetch(SECRETS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ session: { model: "gpt-realtime-translate", audio } }),
    });
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch { body = { error: { message: text.slice(0, 500) } }; }
    if (res.ok) {
      const value = body.value ?? body.client_secret?.value ?? body.client_secret;
      return { status: 200, body: { value, config: audio } };
    }
    last = { status: res.status, body };
    console.log(`[session] ${res.status} with ${JSON.stringify(audio)}: ${body?.error?.message ?? text.slice(0, 200)}`);
    if (res.status === 401 || res.status === 403 || res.status === 429) break; // key or quota: retrying will not help
  }
  return last;
}

function send(res, status, body, type = "application/json") {
  const data = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(data);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/status") return send(res, 200, { openai: Boolean(loadKey()) });

    if (url.pathname === "/session" && req.method === "POST") {
      const key = loadKey();
      if (!key)
        return send(res, 400, {
          error: { message: "No OpenAI key. Paste it into the file openai-key.txt next to server.mjs, then press Start again." },
        });
      let raw = "";
      for await (const chunk of req) raw += chunk;
      let opts = {};
      try { opts = JSON.parse(raw || "{}"); } catch {}
      const out = await createSecret(key, {
        language: /^[a-z]{2}(-[A-Z]{2})?$/.test(opts.language || "") ? opts.language : "fr",
        noise: ["near_field", "far_field", "off"].includes(opts.noise) ? opts.noise : "far_field",
        english: opts.english !== false,
      });
      return send(res, out.status, out.body);
    }

    // The page uploads the microphone audio in small pieces (and the transcript at the end),
    // so a rehearsal can be replayed later: recordings/<name>.webm and recordings/<name>.txt
    if (url.pathname === "/record" && req.method === "POST") {
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) return send(res, 403, { error: { message: "Forbidden" } });
      const name = url.searchParams.get("name") || "";
      if (!/^[\w-]{1,80}$/.test(name)) return send(res, 400, { error: { message: "Bad recording name" } });
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const dir = path.join(here, "recordings");
      await mkdir(dir, { recursive: true });
      if (url.searchParams.get("kind") === "txt") await writeFile(path.join(dir, name + ".txt"), Buffer.concat(chunks));
      else await appendFile(path.join(dir, name + ".webm"), Buffer.concat(chunks));
      return send(res, 200, { ok: true });
    }

    if (req.method !== "GET") return send(res, 405, { error: { message: "Method not allowed" } });
    const rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const file = path.normalize(path.join(here, rel));
    if (!file.startsWith(here + path.sep) || /^(\.|openai-key)/.test(path.basename(file)))
      return send(res, 404, "Not found", "text/plain");
    const data = await readFile(file).catch(() => null);
    if (!data) return send(res, 404, "Not found", "text/plain");
    return send(res, 200, data, TYPES[path.extname(file)] || "application/octet-stream");
  } catch (err) {
    console.error(err);
    send(res, 500, { error: { message: String(err?.message || err) } });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Live subtitles: http://localhost:${PORT}`);
  console.log(loadKey() ? "OpenAI key found." : "No OpenAI key yet (openai-key.txt): the Chrome engine still works.");
});
