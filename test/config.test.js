const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadConfig } = require("../tools/config");

test("defaults when nothing is set", () => {
  assert.deepStrictEqual(loadConfig({}), {
    port: 3000,
    siteDir: "out",
    appEnv: "development",
    dbUrl: null
  });
});

test("the environment overrides the defaults", () => {
  const config = loadConfig({
    PORT: "8080",
    SITE_DIR: "public",
    APP_ENV: "qa",
    DB_URL: "postgres://site:secret@db:5432/site"
  });

  assert.deepStrictEqual(config, {
    port: 8080,
    siteDir: "public",
    appEnv: "qa",
    dbUrl: "postgres://site:secret@db:5432/site"
  });
});

test("a bad PORT stops the service before it starts", () => {
  assert.throws(
    () => loadConfig({ PORT: "eighty" }),
    /PORT must be a whole/
  );
});

test("default exported port should be 3000", () => {
  delete process.env.PORT;

  const configPath = require.resolve("../tools/config");
  delete require.cache[configPath];

  const config = require("../tools/config");

  assert.equal(config.port, 3000);

  delete require.cache[configPath];
});

test("should use custom PORT value", () => {
  process.env.PORT = "4000";

  const configPath = require.resolve("../tools/config");
  delete require.cache[configPath];

  const config = require("../tools/config");

  assert.equal(config.port, 4000);

  delete process.env.PORT;
  delete require.cache[configPath];
});
