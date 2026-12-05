// test/config.test.js — config is read from whatever environment we pass in.
// test/config.test.js

const { test } = require('node:test');
const assert = require('node:assert');
const { loadConfig } = require('../tools/config');

test('defaults when nothing is set', () => {
  assert.deepStrictEqual(loadConfig({}), {
    port: 3000,
    siteDir: 'out',
    appEnv: 'development'
  });
});

test('the environment overrides the defaults', () => {
  const config = loadConfig({
  const c = loadConfig({
    PORT: '8080',
    SITE_DIR: 'public',
    APP_ENV: 'qa'
  });

  assert.deepStrictEqual(config, {
  assert.deepStrictEqual(c, {
    port: 8080,
    siteDir: 'public',
    appEnv: 'qa'
  });
});

test('a bad PORT stops the service before it starts', () => {
  assert.throws(
    () => loadConfig({ PORT: 'eighty' }),
    /PORT must be a whole/
  );
});
