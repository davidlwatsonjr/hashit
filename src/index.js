const crypto = require("crypto");
const express = require("express");
const fileUpload = require("express-fileupload");

const fs = require("fs");
const path = require("path");
const manifestPath = path.join(__dirname, "release-manifest.json");
const release = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : null;
const app = express();
app.use(fileUpload());

app.get("/", (req, res) => {
  const page = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const safe = JSON.stringify(release).replace(/</g, "\\u003c").replace(/&/g, "\\u0026");
  res.type("html").send(page.replace("<!--HASHIT_RELEASE-->", () => '<script type="application/json" id="running-release">' + safe + '</script>'));
});

app.get("/version.json", (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!release) return res.status(404).json({ error: "Release metadata unavailable" });
  res.json(release);
});
app.get("/privacy", (req, res) => res.sendFile(path.join(__dirname, "privacy.html")));
app.get("/release-ui.js", (req, res) => res.sendFile(path.join(__dirname, "release-ui.js")));

app.use(express.static(path.join(__dirname, "public")));
const hashWasm = path.dirname(require.resolve("hash-wasm/package.json"));
for (const name of ["md5", "sha1", "sha256", "sha512"]) {
  const file = `${name}.umd.min.js`;
  app.get(`/vendor/${file}`, (req, res) => res.sendFile(path.join(hashWasm, "dist", file)));
}

app.post("/", (req, res) => {
  try {
    const algorithm = req.query.algorithm || req.body?.algorithm || "sha256";
    const hash = crypto.createHash(algorithm);
    hash.update(req.files.file.data);
    res.send(hash.digest("hex"));
  } catch (e) {
    res.status(400).send("Bad request. Please check your algorithm and file.");
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(
    `The hashit container started successfully and is listening for HTTP requests on ${PORT}`
  );
});
