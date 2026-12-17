#!/usr/bin/env node

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { loadConfig } = require("./config");
const { visitCounter } = require("./db");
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
function createServer(config, counter) {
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
      sendJson(res, 200, {
        status: "ok",
        version,
        env: config.appEnv
      });
      return;
    }

    if (pathname === "/visits") {
      if (!counter) {
        sendJson(res, 503, { error: "database not configured" });
        return;
      }

      counter.hit()
        .then((visits) => {
          sendJson(res, 200, {
            visits,
            served_by: os.hostname()
          });
        })
        .catch((err) => {
          console.error("Visit counter failed:", err.message);
          sendJson(res, 500, { error: "database error" });
        });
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

// Send JSON response
function sendJson(res, status, data) {
  res.writeHead(status, {
    "content-type": "application/json"
  });

  res.end(JSON.stringify(data));
}

// Send HTML response
function sendHtml(res, body) {
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8"
  });

  res.end(body);
}

// Start server
function start(config, counter) {
  const server = createServer(config, counter);

  server.listen(config.port, () => log({
    message: "Server started",
    port: server.address().port,
    env: config.appEnv
  }));

  return server;
}

// Graceful shutdown
function shutdown(server, signal, counter) {
  log({
    message: "Shutting down",
    signal
  });

  server.close(async () => {
    log({ message: "Server closed" });

    if (counter) {
      try {
        await counter.end();
        log({ message: "Database pool closed" });
      } catch (err) {
        console.error("Database shutdown failed:", err.message);
      }
    }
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

  let counter = null;

  async function run() {
    if (config.dbUrl) {
      const { Pool } = require("pg");
      const pool = new Pool({ connectionString: config.dbUrl });
      counter = visitCounter(pool);

      try {
        await counter.init();
      } catch (err) {
        console.error(`cannot reach the database: ${err.message}`);
        await counter.end().catch(() => {});
        process.exit(1);
      }
    }

    const server = start(config, counter);

    process.on("SIGTERM", () => shutdown(server, "SIGTERM", counter));
    process.on("SIGINT", () => shutdown(server, "SIGINT", counter));
  }

  run().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
