const jwt = require("jsonwebtoken");

function getAccessSecret() {
  return process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
}

const authMiddleware = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authorization token tidak ditemukan.",
      });
    }

    const token = authHeader.slice("Bearer ".length).trim();

    if (!token) {
      return res.status(401).json({
        message: "Format token tidak valid.",
      });
    }

    const secret = getAccessSecret();
    if (!secret) {
      return res.status(500).json({
        message: "JWT_ACCESS_SECRET belum dikonfigurasi.",
      });
    }

    const decoded = jwt.verify(token, secret);

    if (decoded.tokenType !== "access") {
      return res.status(401).json({
        message: "Jenis token tidak valid.",
      });
    }

    req.user = {
      id: decoded.id,
      nama: decoded.nama,
      email: decoded.email,
      role: decoded.role,
    };

    return next();
  } catch (error) {
    return res.status(401).json({
      message: "Token tidak valid atau telah kedaluwarsa.",
    });
  }
};

module.exports = authMiddleware;
