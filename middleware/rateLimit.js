// Rate limiter in-memory sederhana untuk endpoint publik (tanpa dependensi tambahan).
// Catatan: pada Vercel serverless, hitungan berlaku per instance aktif.
function createRateLimiter({
  windowMs = 10 * 60 * 1000,
  max = 20,
  message = "Terlalu banyak permintaan. Silakan coba lagi beberapa saat lagi.",
} = {}) {
  const hits = new Map();

  function getClientKey(req) {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
      return forwarded.split(",")[0].trim();
    }
    return req.ip || (req.socket && req.socket.remoteAddress) || "unknown";
  }

  return (req, res, next) => {
    const now = Date.now();
    const key = getClientKey(req);

    // Bersihkan entri kedaluwarsa sesekali agar Map tidak tumbuh terus.
    if (hits.size > 500) {
      for (const [k, timestamps] of hits.entries()) {
        const recent = timestamps.filter((t) => now - t < windowMs);
        if (recent.length === 0) hits.delete(k);
        else hits.set(k, recent);
      }
    }

    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.set("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        message,
        retryAfterSeconds: retryAfterSec,
      });
    }

    recent.push(now);
    hits.set(key, recent);
    return next();
  };
}

module.exports = createRateLimiter;
