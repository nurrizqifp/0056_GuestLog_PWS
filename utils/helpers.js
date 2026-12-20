const crypto = require("node:crypto");

function parsePositiveInt(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    return null;
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function generateConfirmationCode(length = 8) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

module.exports = {
  parsePositiveInt,
  sha256,
  generateConfirmationCode,
};
