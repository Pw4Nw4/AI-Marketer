import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import { BlockList, isIP, type LookupFunction } from "node:net";

/**
 * Fetch a web page the agent asked for, refusing anything that is not on the public internet.
 *
 * The agent reads untrusted pages and search results, which can try to steer it to internal
 * addresses (routers, admin panels, cloud metadata). The address is checked at connection time,
 * so a name that resolves to a private IP, or a redirect to one, is refused as well.
 */

const MAX_REDIRECTS = 5;
const MAX_BYTES = 5_000_000;
const TIMEOUT_MS = 15_000;

const privateV4 = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) privateV4.addSubnet(net, bits, "ipv4");

// IPv6 is allow-listed: only global unicast, minus ranges that embed IPv4 or are reserved.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const excludedV6 = new BlockList();
excludedV6.addSubnet("2001::", 23, "ipv6");
excludedV6.addSubnet("2001:db8::", 32, "ipv6");
excludedV6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return !privateV4.check(ip, "ipv4");
  if (family === 6) return globalV6.check(ip, "ipv6") && !excludedV6.check(ip, "ipv6");
  return false;
}

const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, found) => {
    const addresses = found as LookupAddress[];
    if (err) return callback(err, "", 0);
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(new Error(`Blocked: ${hostname} is not a public address`), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function assertAllowed(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Blocked: ${url.protocol} URLs are not allowed`);
  }
  if (url.port) throw new Error("Blocked: only the standard web ports are allowed");
  // Node skips the lookup for literal IPs, so check those here.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) {
    throw new Error(`Blocked: ${host} is not a public address`);
  }
}

type Page = { status: number; location?: string; contentType: string; body: Buffer };

function get(url: URL, headers: Record<string, string>, signal: AbortSignal): Promise<Page> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.get(url, { headers, signal, lookup: publicLookup, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      const done = () =>
        resolve({
          status: res.statusCode ?? 0,
          location: res.headers.location,
          contentType: res.headers["content-type"] ?? "",
          body: Buffer.concat(chunks),
        });
      res.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size > MAX_BYTES) {
          done();
          res.destroy();
        }
      });
      res.on("end", done);
      res.on("error", reject);
    });
    req.on("error", reject);
  });
}

export async function fetchPublicPage(
  start: string,
  headers: Record<string, string>,
  checkUrl: (url: URL) => void = () => {},
): Promise<{ url: string; html: string }> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(start);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertAllowed(url);
    checkUrl(url);
    const page = await get(url, headers, signal);
    if (page.status >= 300 && page.status < 400 && page.location) {
      url = new URL(page.location, url);
      continue;
    }
    if (page.status < 200 || page.status >= 300) throw new Error(`scrape ${page.status} ${url.href}`);
    if (page.contentType && !/html|xml|text\/plain/i.test(page.contentType)) {
      throw new Error(`Not a web page (${page.contentType})`);
    }
    const charset = /charset=["']?([\w-]+)/i.exec(page.contentType)?.[1] ?? "utf-8";
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset);
    } catch {
      decoder = new TextDecoder();
    }
    return { url: url.href, html: decoder.decode(page.body) };
  }
  throw new Error("Too many redirects");
}

/**
 * Resolve a mail server someone typed into Settings and return the address to connect to.
 * Connect to this address, not the name, so a second lookup can't return something else.
 */
export async function resolvePublicHost(host: string): Promise<string> {
  const addresses = await lookup(host, { all: true });
  if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
    throw new Error(`Blocked: ${host} is not a public address`);
  }
  return addresses[0].address;
}

/** POST JSON to a URL someone typed into Settings: https, public addresses only, no redirects. */
export function postPublicJson(
  target: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<{ status: number; body: string }> {
  const url = new URL(target);
  if (url.protocol !== "https:") throw new Error("Blocked: only https is allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) throw new Error(`Blocked: ${host} is not a public address`);
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20_000),
        lookup: publicLookup,
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size > 100_000) res.destroy(new Error("Response too large"));
        });
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }),
        );
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
}
