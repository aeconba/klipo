import dns from "node:dns/promises";
import net from "node:net";
import { config } from "./config";

const isPrivateIpv4 = (ip: string) => {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
};

const isPrivateIp = (ip: string) => {
  if (net.isIPv4(ip)) return isPrivateIpv4(ip);
  const normalized = ip.toLowerCase();
  if (normalized.startsWith("::ffff:")) return isPrivateIpv4(normalized.slice(7));
  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80")
  );
};

export class InvalidUrlError extends Error {}

export const assertPublicUrl = async (raw: string) => {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new InvalidUrlError("Bu geçerli bir link değil.");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new InvalidUrlError("Sadece http ve https linkleri destekleniyor.");
  }
  if (config.allowPrivateUrls) return url.toString();

  const addresses = await dns.lookup(url.hostname, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new InvalidUrlError("Bu adrese ulaşılamadı.");
  if (addresses.some(({ address }) => isPrivateIp(address))) {
    throw new InvalidUrlError("Bu adres desteklenmiyor.");
  }
  return url.toString();
};
