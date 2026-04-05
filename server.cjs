var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_vite = require("vite");
var import_http_proxy_middleware = require("http-proxy-middleware");
var import_path = __toESM(require("path"), 1);
var DEFAULT_PORT = 3e3;
var DEFAULT_UPSTREAM = "https://mcp.sellersprite.com";
var DEFAULT_MCP_PATH = "/mcp";
function buildUpstreamPath(incomingPath, req) {
  const url = new URL(incomingPath, "http://localhost");
  const suffix = url.pathname.replace(/^\/api\/mcp/, "");
  url.pathname = `${DEFAULT_MCP_PATH}${suffix}`;
  const secretKeyHeader = req.headers["secret-key"];
  if (!url.searchParams.has("secret-key") && typeof secretKeyHeader === "string" && secretKeyHeader.trim()) {
    url.searchParams.set("secret-key", secretKeyHeader.trim());
  }
  return `${url.pathname}${url.search}`;
}
async function startServer() {
  const app = (0, import_express.default)();
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  const upstream = process.env.MCP_UPSTREAM_URL || DEFAULT_UPSTREAM;
  app.disable("x-powered-by");
  app.get("/healthz", (_req, res) => {
    res.status(200).json({ ok: true, upstream, timestamp: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "X-Requested-With, Content-Type, Authorization, Accept, secret-key, mcp-session-id, mcp-protocol-version"
    );
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(
    "/api/mcp",
    (0, import_http_proxy_middleware.createProxyMiddleware)({
      target: upstream,
      changeOrigin: true,
      ws: false,
      xfwd: true,
      proxyTimeout: 12e4,
      timeout: 12e4,
      pathRewrite: (pathValue, req) => buildUpstreamPath(pathValue, req),
      on: {
        proxyReq: (proxyReq, req) => {
          const secretKey = req.headers["secret-key"];
          const masked = typeof secretKey === "string" && secretKey.length > 8 ? `${secretKey.slice(0, 4)}***${secretKey.slice(-4)}` : typeof secretKey === "string" && secretKey ? "***" : "missing";
          console.log(
            `[PROXY_REQ] ${req.method} ${req.url} -> ${upstream}${proxyReq.path} | secret-key=${masked}`
          );
        },
        proxyRes: (proxyRes, req) => {
          console.log(`[PROXY_RES] ${req.method} ${req.url} -> status=${proxyRes.statusCode}`);
        },
        error: (err, req, res) => {
          console.error(`[PROXY_ERR] ${req.method} ${req.url}`, err);
          if (!res.headersSent) {
            res.writeHead(502, { "Content-Type": "application/json" });
          }
          res.end(
            JSON.stringify({
              error: "MCP proxy request failed",
              message: err.message
            })
          );
        }
      }
    })
  );
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on 0.0.0.0:${port}`);
    console.log(`Using MCP upstream: ${upstream}${DEFAULT_MCP_PATH}`);
  });
}
startServer().catch((err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});
