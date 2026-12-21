function notFoundHandler(req, res) {
  return res.status(404).json({
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Format JSON pada request body tidak valid.",
    });
  }

  if (err && err.name === "SequelizeValidationError") {
    return res.status(400).json({
      message: "Validasi data gagal.",
      errors: err.errors.map((e) => e.message),
    });
  }

  if (err && err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      message: "Data sudah ada (duplikat).",
      errors: err.errors.map((e) => e.message),
    });
  }

  console.error("Unhandled error:", err);

  const isProd = process.env.NODE_ENV === "production";
  return res.status(err.statusCode || 500).json({
    message: isProd
      ? "Terjadi kesalahan pada server."
      : err.message || "Terjadi kesalahan pada server.",
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
