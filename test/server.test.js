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

test('/visits without a database is a 503', async () => {
  const res = await fetch(`${base}/visits`);

  assert.strictEqual(res.status, 503);
});

test('/visits returns the count from the counter', async () => {
  const counter = { hit: async () => 5 };

  const s = start(
    { port: 0, siteDir: os.tmpdir(), appEnv: 'test' },
    counter
  );

  await once(s, 'listening');

  const res = await fetch(
    `http://localhost:${s.address().port}/visits`
  );

  const body = await res.json();

  assert.strictEqual(body.visits, 5);
  assert.strictEqual(body.served_by, os.hostname());

  shutdown(s, 'test');
  await once(s, 'close');
});

test('a database error is a 500, not a crash', async () => {
  const counter = {
    hit: async () => {
      throw new Error('gone');
    }
  };

  const s = start(
    { port: 0, siteDir: os.tmpdir(), appEnv: 'test' },
    counter
  );

  await once(s, 'listening');

  const res = await fetch(
    `http://localhost:${s.address().port}/visits`
  );

  assert.strictEqual(res.status, 500);

  shutdown(s, 'test');
  await once(s, 'close');
});
