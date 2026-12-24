"use strict";

const readline = require("node:readline");
const SellerClient = require("./seller-client");
const { tools } = require("./seller-tools");
const manifest = require("./plugin.json");

const seller = new SellerClient();
const pending = new Map();
const supportedVersions = new Set(["2024-11-05", "2025-03-26", "2025-06-18"]);
const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

const refreshTimer = setInterval(() => {
  SellerClient.checkAuthorizationExpiry().catch(error => {
    if (error.requiresLogin) console.warn("国际站卖家授权失效，请重新登录并更新本机卖家授权文件");
  });
}, 30 * 60 * 1000);
refreshTimer.unref();
input.once("close", () => clearInterval(refreshTimer));

function send(message) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
}

async function handle(message) {
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    send({ id: null, error: { code: -32600, message: "Invalid request" } });
    return;
  }

  const { id, method, params } = message;
  if (id === undefined) {
    if (method === "notifications/cancelled") pending.get(params?.requestId)?.abort();
    return;
  }

  switch (method) {
    case "initialize":
      send({ id, result: {
        protocolVersion: supportedVersions.has(params?.protocolVersion) ? params.protocolVersion : "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: manifest.name, version: manifest.version },
      } });
      break;
    case "ping":
      send({ id, result: {} });
      break;
    case "tools/list":
      send({ id, result: { tools: tools.map((tool) => tool.definition) } });
      break;
    case "tools/call": {
      const controller = new AbortController();
      pending.set(id, controller);
      try {
        const result = await seller.query(params?.name, params?.arguments, { signal: controller.signal });
        if (!controller.signal.aborted) {
          send({ id, result: { content: [{ type: "text", text: JSON.stringify(result) }] } });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          send({ id, result: { isError: true, content: [{ type: "text", text: error.message }] } });
        }
      } finally {
        pending.delete(id);
      }
      break;
    }
    default:
      send({ id, error: { code: -32601, message: "Method not found" } });
  }
}

input.on("line", (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    send({ id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  void handle(message);
});
