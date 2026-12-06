
const http = require("node:http");
const { port } = require("./config");

const server = http.createServer((req, res) => {
  // Log every incoming HTTP request
  console.log(JSON.stringify({
    level: "info",
    message: "HTTP request received",
    method: req.method,
    url: req.url
  }));

  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok" }));
    return;
  }

  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({
    message: "Service is running"
  }));
});

server.listen(port, () => {
  console.log(JSON.stringify({
    level: "info",
    message: "Server started",
    port
  }));
});

process.on("SIGTERM", () => {
  console.log(JSON.stringify({
    level: "info",
    message: "SIGTERM received, shutting down"
  }));

  server.close(() => {
    console.log(JSON.stringify({
      level: "info",
      message: "Server closed"
    }));
    process.exit(0);
  });
});
