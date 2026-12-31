import { createHmac, randomBytes } from "crypto";

export function generateSecret(): string {
  return randomBytes(20).toString("hex");
}

export function generateTOTP(secret: string, time?: number): string {
  const counter = Math.floor((time ?? Date.now() / 1000) / 30);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(0, 0);
  buffer.writeUInt32BE(counter, 4);

  const hmac = createHmac("sha1", Buffer.from(secret, "hex")).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = ((hmac[offset] & 0x7f) << 24 | (hmac[offset + 1] & 0xff) << 16 | (hmac[offset + 2] & 0xff) << 8 | (hmac[offset + 3] & 0xff)) % 1000000;

  return code.toString().padStart(6, "0");
}

export function verifyTOTP(secret: string, token: string): boolean {
  const now = Date.now() / 1000;
  for (let i = -1; i <= 1; i++) {
    if (generateTOTP(secret, now + i * 30) === token) return true;
  }
  return false;
}

export function getOtpAuthUrl(secret: string, email: string): string {
  const b32 = Buffer.from(secret, "hex").toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `otpauth://totp/Contrail:${encodeURIComponent(email)}?secret=${b32}&issuer=Contrail&algorithm=SHA1&digits=6&period=30`;
}
