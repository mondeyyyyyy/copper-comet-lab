import { describe, test, expect, beforeEach, vi } from "vitest";

describe("crypto", () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  });

  test("encrypt returns iv:tag:ciphertext format with 3 hex parts", async () => {
    const { encrypt } = await import("@/lib/crypto");
    const result = encrypt("hello world", "user-123");
    const parts = result.split(":");
    expect(parts).toHaveLength(3);
    parts.forEach((part) => expect(part).toMatch(/^[0-9a-f]+$/));
  });

  test("decrypt reverses encrypt for arbitrary input", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const inputs = ["hello", "", "🎉 unicode", "a".repeat(10000)];
    for (const input of inputs) {
      const encrypted = encrypt(input, "user-456");
      const decrypted = decrypt(encrypted, "user-456");
      expect(decrypted).toBe(input);
    }
  });

  test("decrypt with wrong key throws descriptive error", async () => {
    const { encrypt } = await import("@/lib/crypto");
    const encrypted = encrypt("secret", "user-789");

    process.env.ENCRYPTION_KEY =
      "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";

    // Force re-import to pick up new key
    vi.resetModules();
    const { decrypt } = await import("@/lib/crypto");
    expect(() => decrypt(encrypted, "user-789")).toThrow(
      /Decryption failed/
    );
  });

  test("encrypt with missing ENCRYPTION_KEY throws", async () => {
    delete process.env.ENCRYPTION_KEY;
    vi.resetModules();
    const { encrypt } = await import("@/lib/crypto");
    expect(() => encrypt("test", "user-1")).toThrow(/ENCRYPTION_KEY/);
  });

  test("decrypt with tampered ciphertext throws", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const encrypted = encrypt("secret", "user-1");
    const parts = encrypted.split(":");
    parts[2] = "ff" + parts[2].slice(2);
    expect(() => decrypt(parts.join(":"), "user-1")).toThrow();
  });

  test("different userIds produce different ciphertext", async () => {
    const { encrypt } = await import("@/lib/crypto");
    const a = encrypt("same input", "user-a");
    const b = encrypt("same input", "user-b");
    expect(a).not.toBe(b);
  });

  test("same userId always derives same key (deterministic)", async () => {
    const { deriveKey } = await import("@/lib/crypto");
    const key1 = deriveKey("user-consistent");
    const key2 = deriveKey("user-consistent");
    expect(key1.toString("hex")).toBe(key2.toString("hex"));
  });

  test("different userIds produce different derived keys", async () => {
    const { deriveKey } = await import("@/lib/crypto");
    const key1 = deriveKey("user-alpha");
    const key2 = deriveKey("user-beta");
    expect(key1.toString("hex")).not.toBe(key2.toString("hex"));
  });
});
