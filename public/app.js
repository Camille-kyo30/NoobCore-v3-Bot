const express = require("express");
const http = require("http");
const path = require("path");

const app = express();
const server = http.createServer(app);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve index.html
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/healthz", (req, res) => {
  res.json({ status: "ok" });
});

app.get('/api/stats', (req, res) => {
    const uptimeSeconds = Math.floor(process.uptime());
    const days = Math.floor(uptimeSeconds / 86400);
    const hours = Math.floor((uptimeSeconds % 86400) / 3600);
    const minutes = Math.floor((uptimeSeconds % 3600) / 60);
    const seconds = Math.floor(uptimeSeconds % 60);

    res.json({
        uptime: `${days}d ${hours}h ${minutes}m ${seconds}s`,
        prefix: global.noobCore?.ncsetting?.prefix || "Not loaded",
        uid: global.noobCore?.botID || "Not running"
    });
});

module.exports = async (api, { skipDatabase = false } = {}) => {
  if (!api && !skipDatabase) {
    await require("./connectDB.js")();
  }

  if (server.listening) return;

  const port = Number(process.env.PORT || global.noobCore.ncsetting.port || 5000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid dashboard port: ${port}`);
  }

  await new Promise((resolve, reject) => {
    const onListening = () => {
      server.removeListener("error", onError);
      console.log(`Server is listening on port ${port}`);
      resolve();
    };
    const onError = (error) => {
      server.removeListener("listening", onListening);
      reject(error);
    };

    server.once("listening", onListening);
    server.once("error", onError);
    server.listen(port);
  });
};