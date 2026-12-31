
// Every setting comes from the environment.

function loadConfig(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  const siteDir = env.SITE_DIR || "out";
  const appEnv = env.APP_ENV || "development";

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(
      `PORT must be a whole number from 0 to 65535, got "${env.PORT}"`
    );
  }

  return {
    port,
    siteDir,
    appEnv,
    dbUrl: env.DB_URL || null,
    banner: env.BANNER || '',
  };
}

const config = loadConfig();

module.exports = { ...config, loadConfig };

