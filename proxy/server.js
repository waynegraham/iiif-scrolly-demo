import express from "express";
import fetch from "node-fetch";

const app = express();

app.get("/", async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).send("Missing ?url=");

  try {
    const r = await fetch(url, {
      headers: {
        // Some servers behave better with a normal UA.
        "User-Agent": "Mozilla/5.0",
        "Accept": "application/json,application/ld+json,*/*",
      },
    });

    res.status(r.status);
    r.headers.forEach((v, k) => {
      // avoid setting restrictive headers from upstream
      if (!["content-security-policy", "x-frame-options"].includes(k.toLowerCase())) {
        res.setHeader(k, v);
      }
    });
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.send(await r.text());
  } catch (e) {
    res.status(500).send(String(e));
  }
});

app.listen(8787, () => console.log("Proxy on http://localhost:8787"));
