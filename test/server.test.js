
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");

test("server should return healthy status", async () => {
  const port = 4001;

  const serverProcess = spawn("node", ["tools/server.js"], {
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore"
  });

  try {
    await new Promise((resolve, reject) => {
      const startTime = Date.now();

      const checkServer = () => {
        const req = http.get(`http://localhost:${port}/health`, (res) => {
          let data = "";

          res.on("data", (chunk) => {
            data += chunk;
          });

          res.on("end", () => {
            resolve({ statusCode: res.statusCode, body: data });
          });
        });

        req.on("error", () => {
          if (Date.now() - startTime > 5000) {
            reject(new Error("Server did not start"));
          } else {
            setTimeout(checkServer, 100);
          }
        });
      };

      checkServer();
    }).then(({ statusCode, body }) => {
      assert.equal(statusCode, 200);
      assert.deepEqual(JSON.parse(body), { status: "ok" });
    });
  } finally {
    serverProcess.kill("SIGTERM");
  }
});
