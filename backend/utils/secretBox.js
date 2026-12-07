const crypto = require("crypto");

// Encrypts small secrets (like a user's mail password) before they're stored
// in MongoDB: AES-256-GCM. The key comes from MAIL_SECRET_KEY if set,
// otherwise it's derived from JWT_SECRET. If that secret ever changes, old
// values can't be decrypted — the user simply re-enters their password.

const keyOf = () => {
  const base = process.env.MAIL_SECRET_KEY || process.env.JWT_SECRET;
  if (!base) throw new Error("No encryption key configured (set MAIL_SECRET_KEY or JWT_SECRET)");
  return crypto.createHash("sha256").update(`crm-mail-secret:${base}`).digest();
};

/** -> "v1:<iv>:<tag>:<data>" (base64url parts) */
function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyOf(), iv);
  const data = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(":");
}

/** The plain text, or null if it can't be decrypted (wrong key / tampered). */
function decrypt(box) {
  try {
    const [v, iv, tag, data] = String(box || "").split(":");
    if (v !== "v1") return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", keyOf(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

module.exports = { encrypt, decrypt };
