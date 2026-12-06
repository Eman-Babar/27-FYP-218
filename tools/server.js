#!/usr/bin/env node

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { loadConfig } = require("./config");
const { version } = require("../package.json");

// Structured JSON logging
function log(fields) {
  console.log(JSON.stringify({
    time: new Date().toISOString(),
    level: "info",
    ...fields
  }));
}

// Create HTTP server
function createServer(config) {
  return http.createServer((req, res) => {
    const started = Date.now();

    res.on("finish", () => log({
      message: "HTTP request received",
      method: req.method,
      path: req.url,
      status: res.statusCode,
      ms: Date.now() - started
    }));

    const { pathname } = new URL(req.url, "http://localhost");

    if (pathname === "/health") {
      res.writeHead(200, {
        "content-type": "application/json"
      });

      res.end(JSON.stringify({
        status: "ok",
        version,
        env: config.appEnv
      }));
      return;
    }

    if (pathname === "/") {
      fs.readdir(config.siteDir, (err, names) => {
        const pages = (names || []).filter((name) =>
          name.endsWith(".html")
        );

        const links = pages.map((page) =>
          `<p><a href="/${page}">${page}</a></p>`
        );

        sendHtml(res, links.join("\n"));
      });
      return;
    }

    const name = path.basename(pathname);

    fs.readFile(path.join(config.siteDir, name), (err, body) => {
      if (err || !name.endsWith(".html")) {
        res.writeHead(404, {
          "content-type": "text/plain"
        });

        res.end("not found\n");
        return;
      }

      sendHtml(res, body);
    });
  });
}

// Send HTML response
function sendHtml(res, body) {
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8"
  });

  res.end(body);
}

// Start server
function start(config) {
  const server = createServer(config);

  server.listen(config.port, () => log({
    message: "Server started",
    port: server.address().port,
    env: config.appEnv
  }));

  return server;
}

// Graceful shutdown
function shutdown(server, signal) {
  log({
    message: "Shutting down",
    signal
  });

  server.close(() => {
    log({ message: "Server closed" });
  });
}

module.exports = { createServer, start, shutdown };

// Run only when executed directly
if (require.main === module) {
  let config;

  try {
    config = loadConfig();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }

  const server = start(config);

  process.on("SIGTERM", () => shutdown(server, "SIGTERM"));
  process.on("SIGINT", () => shutdown(server, "SIGINT"));
}
