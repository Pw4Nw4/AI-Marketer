import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { fetchPublicPage, isPublicAddress } from "../src/lib/scrape/public-fetch.ts";

test("only public addresses count as public", () => {
  for (const ip of [
    "10.1.2.3", "127.0.0.1", "169.254.169.254", "172.24.0.5", "192.168.1.1", "100.64.1.2", "0.0.0.0",
    "::1", "::", "fd00::1", "fe80::1", "::ffff:10.1.2.3", "64:ff9b::a01:203", "2002:a01:203::1", "nonsense",
  ]) assert.equal(isPublicAddress(ip), false, ip);
  for (const ip of ["1.1.1.1", "8.8.8.8", "172.15.0.1", "2606:4700:4700::1111"]) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
});

test("internal URLs are refused before any request is made", async () => {
  let hits = 0;
  const server = http.createServer((_, res) => { hits++; res.end("secret"); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  for (const url of [
    `http://127.0.0.1:${port}/`, `http://localhost:${port}/`, "http://127.0.0.1/", "http://localhost/",
    "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:10.1.2.3]/",
    "https://10.1.2.3/", "file:///etc/passwd",
  ]) await assert.rejects(fetchPublicPage(url, {}), /Blocked/, url);
  server.close();
  assert.equal(hits, 0);
});
