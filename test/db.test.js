const { test } = require("node:test");
const assert = require("node:assert/strict");
const { visitCounter } = require("../tools/db");

test("init creates the visits table", async () => {
  let sql = "";

  const pool = {
    query: async (query) => {
      sql = query;
      return {};
    }
  };

  const counter = visitCounter(pool);
  await counter.init();

  assert.match(sql, /CREATE TABLE IF NOT EXISTS visits/);
});

test("init ignores a duplicate-key race but rejects other errors", async () => {
  const duplicatePool = {
    query: async () => {
      const err = new Error("duplicate key");
      err.code = "23505";
      throw err;
    }
  };

  const counter = visitCounter(duplicatePool);

  await assert.doesNotReject(counter.init());

  const failingPool = {
    query: async () => {
      const err = new Error("authentication failed");
      err.code = "28P01";
      throw err;
    }
  };

  const failingCounter = visitCounter(failingPool);

  await assert.rejects(failingCounter.init(), /authentication failed/);
});

test("hit increments the counter and returns the new value", async () => {
  let sql = "";

  const pool = {
    query: async (query) => {
      sql = query;
      return { rows: [{ n: 7 }] };
    }
  };

  const counter = visitCounter(pool);
  const result = await counter.hit();

  assert.equal(result, 7);
  assert.match(sql, /ON CONFLICT/);
  assert.match(sql, /RETURNING n/);
});

test("end closes the database pool", async () => {
  let closed = false;

  const pool = {
    end: async () => {
      closed = true;
    }
  };

  const counter = visitCounter(pool);
  await counter.end();

  assert.equal(closed, true);
});
