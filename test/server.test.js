// Test the Twelve-Factor HTTP service.

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { spawn } = require("node:child_process");
const { start, shutdown } = require("../tools/server");

let server;
let base;

before(async () => {
  const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), "site-"));

  fs.writeFileSync(
    path.join(siteDir, "hello.html"),
    "<h1>Hello</h1>"
  );

  server = start({
    port: 0,
    siteDir,
    appEnv: "test"
  });

  await once(server, "listening");

  base = `http://localhost:${server.address().port}`;
});

after(async () => {
  shutdown(server, "test");
  await once(server, "close");
});

test("/health reports status and environment", async () => {
  const res = await fetch(`${base}/health`);

  assert.equal(res.status, 200);

  const body = await res.json();

  assert.equal(body.status, "ok");
  assert.equal(body.env, "test");
  assert.ok(body.version);
});

test("a built page is served as HTML", async () => {
  const res = await fetch(`${base}/hello.html`);

  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  assert.match(await res.text(), /<h1>Hello<\/h1>/);
});

test("the home page links to every page", async () => {
  const res = await fetch(`${base}/`);

  assert.match(await res.text(), /<a href="\/hello.html">/);
});

test("a missing page returns 404", async () => {
  const res = await fetch(`${base}/nope.html`);

  assert.equal(res.status, 404);
});

test("only HTML files are served", async () => {
  const res = await fetch(`${base}/package.json`);

  assert.equal(res.status, 404);
});

test("server starts from command line and responds to health checks", async () => {
  const port = 4001;

  const child = spawn("node", ["tools/server.js"], {
    env: {
      ...process.env,
      PORT: String(port),
      APP_ENV: "test"
    },
    stdio: "ignore"
  });

  try {
    const result = await new Promise((resolve, reject) => {
      const started = Date.now();

      function check() {
        const req = require("node:http").get(
          `http://localhost:${port}/health`,
          (res) => {
            let data = "";

            res.on("data", (chunk) => {
              data += chunk;
            });

            res.on("end", () => {
              resolve({
                statusCode: res.statusCode,
                body: data
              });
            });
          }
        );

        req.on("error", () => {
          if (Date.now() - started > 5000) {
            reject(new Error("Server did not start"));
          } else {
            setTimeout(check, 100);
          }
        });
      }

      check();
    });

    assert.equal(result.statusCode, 200);

    const body = JSON.parse(result.body);

    assert.equal(body.status, "ok");
    assert.equal(body.env, "test");
  } finally {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await once(child, "exit");
    }
  }
});


test("/visits returns 503 when no database counter is configured", async () => {
  const res = await fetch(`${base}/visits`);

  assert.equal(res.status, 503);

  const body = await res.json();
  assert.equal(body.error, "no database configured");
});

test("/visits returns the count and server hostname", async () => {
  const counter = {
    hit: async () => 5
  };

  const testServer = start({
    port: 0,
    siteDir: "out",
    appEnv: "test"
  }, counter);

  await once(testServer, "listening");

  try {
    const url = `http://localhost:${testServer.address().port}`;
    const res = await fetch(`${url}/visits`);

    assert.equal(res.status, 200);

    const body = await res.json();

    assert.equal(body.visits, 5);
    assert.equal(body.served_by, os.hostname());
  } finally {
    await new Promise((resolve) => testServer.close(resolve));
  }
});

test("/visits returns 500 when the database counter fails", async () => {
  const counter = {
    hit: async () => {
      throw new Error("database unavailable");
    }
  };

  const testServer = start({
    port: 0,
    siteDir: "out",
    appEnv: "test"
  }, counter);

  await once(testServer, "listening");

  try {
    const url = `http://localhost:${testServer.address().port}`;
    const res = await fetch(`${url}/visits`);

    assert.equal(res.status, 500);

    const body = await res.json();
    assert.equal(body.error, "database unavailable");
  } finally {
    await new Promise((resolve) => testServer.close(resolve));
  }
});
test("server exits when configuration is invalid", async () => {
  const child = spawn("node", ["tools/server.js"], {
    env: {
      ...process.env,
      PORT: "invalid"
    },
    stdio: ["ignore", "ignore", "pipe"]
  });

  let stderr = "";

  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  const [code] = await once(child, "exit");

  assert.equal(code, 1);
  assert.match(stderr, /PORT must be a whole number/);
});

test("server exits when database initialization fails", async () => {
  const child = spawn("node", ["tools/server.js"], {
    env: {
      ...process.env,
      PORT: "0",
      DB_URL: "postgres://test:test@127.0.0.1:1/test"
    },
    stdio: ["ignore", "ignore", "pipe"]
  });

  let stderr = "";

  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  const [code] = await once(child, "exit");

  assert.equal(code, 1);
  assert.match(stderr, /cannot reach the database/);
});

test("server handles SIGINT and shuts down gracefully", async () => {
  const child = spawn("node", ["tools/server.js"], {
    env: {
      ...process.env,
      PORT: "0",
      APP_ENV: "test"
    },
    stdio: ["ignore", "pipe", "ignore"]
  });

  let stdout = "";

  const started = new Promise((resolve, reject) => {
    child.stdout.setEncoding("utf8");

    child.stdout.on("data", (chunk) => {
      stdout += chunk;

      if (stdout.includes('"message":"Server started"')) {
        resolve();
      }
    });

    child.once("error", reject);
    child.once("exit", (code) => {
      if (code !== null && code !== 0) {
        reject(new Error("Server exited before starting"));
      }
    });
  });

  try {
    await started;

    child.kill("SIGINT");

    const [code] = await once(child, "exit");

    assert.equal(code, 0);
    assert.match(stdout, /shutting down/);
    assert.match(stdout, /stopped/);
  } finally {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await once(child, "exit");
    }
  }
});

test('the banner is shown on the home page, as text', async () => {
  const s = start({ port: 0, siteDir: os.tmpdir(), appEnv: 'test',
    banner: 'Tests & <b>trials</b>' });
  await once(s, 'listening');
  const res = await fetch(`http://localhost:${s.address().port}/`);
  assert.match(await res.text(), /Tests &amp; &lt;b>trials/);
  shutdown(s, 'test');
  await once(s, 'close');
});
