
const test = require("node:test");
const assert = require("node:assert/strict");

test("default port should be 3000", () => {
  delete process.env.PORT;

  const configPath = require.resolve("../tools/config");
  delete require.cache[configPath];

  const config = require("../tools/config");

  assert.equal(config.port, 3000);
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
