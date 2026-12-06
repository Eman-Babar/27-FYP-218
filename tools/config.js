const port = Number(process.env.PORT || 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(JSON.stringify({
    level: "error",
    message: "Invalid PORT value"
  }));
  process.exit(1);
}

module.exports = { port };
