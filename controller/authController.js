const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Op } = require("sequelize");
const db = require("../models");
const { sha256 } = require("../utils/helpers");

const User = db.User;
const RefreshToken = db.RefreshToken;

function getAccessSecret() {
  return process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
}

function getRefreshSecret() {
  return process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
}

function signAccessToken(user) {
  return jwt.sign(
    {
      id: user.id,
      nama: user.nama,
      email: user.email,
      role: user.role,
      tokenType: "access",
    },
    getAccessSecret(),
    { expiresIn: process.env.JWT_ACCESS_EXPIRES || "15m" }
  );
}

async function issueRefreshToken(user) {
  const expiresIn = process.env.JWT_REFRESH_EXPIRES || "7d";
  const refreshToken = jwt.sign(
    {
      id: user.id,
      role: user.role,
      tokenType: "refresh",
      jti: crypto.randomUUID(),
    },
    getRefreshSecret(),
    { expiresIn }
  );

  const decoded = jwt.decode(refreshToken);
  const expiresAt = new Date(decoded.exp * 1000);

  await RefreshToken.create({
    user_id: user.id,
    token_hash: sha256(refreshToken),
    expires_at: expiresAt,
    revoked_at: null,
  });

  return refreshToken;
}

function sanitizeUser(user) {
  return {
    id: user.id,
    nama: user.nama,
    email: user.email,
    role: user.role,
    status: user.status,
    created_at: user.createdAt,
    updated_at: user.updatedAt,
  };
}

async function register(req, res, next) {
  try {
    const { nama, email, password } = req.body || {};

    if (!nama || !email || !password) {
      return res.status(400).json({
        message: "Nama, email, dan password wajib diisi.",
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        message: "Password minimal 6 karakter.",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = await User.findOne({ where: { email: normalizedEmail } });

    if (existingUser) {
      return res.status(409).json({
        message: "Email sudah terdaftar.",
      });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);

    const user = await User.create({
      nama: String(nama).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "MEMPELAI",
      status: "AKTIF",
    });

    return res.status(201).json({
      message: "Registrasi berhasil.",
      data: sanitizeUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        message: "Email dan password wajib diisi.",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ where: { email: normalizedEmail } });

    if (!user) {
      return res.status(401).json({
        message: "Email atau password salah.",
      });
    }

    if (user.status !== "AKTIF") {
      return res.status(403).json({
        message: "Akun Anda sedang nonaktif.",
      });
    }

    const validPassword = await bcrypt.compare(String(password), user.password);
    if (!validPassword) {
      return res.status(401).json({
        message: "Email atau password salah.",
      });
    }

    const accessToken = signAccessToken(user);
    const refreshToken = await issueRefreshToken(user);

    return res.status(200).json({
      message: "Login berhasil.",
      accessToken,
      refreshToken,
      user: sanitizeUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

async function refresh(req, res, next) {
  try {
    const { refreshToken } = req.body || {};

    if (!refreshToken) {
      return res.status(400).json({
        message: "refreshToken wajib diisi.",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, getRefreshSecret());
    } catch {
      return res.status(401).json({
        message: "Refresh token tidak valid atau telah kedaluwarsa.",
      });
    }

    if (decoded.tokenType !== "refresh") {
      return res.status(401).json({
        message: "Jenis refresh token tidak valid.",
      });
    }

    const tokenHash = sha256(refreshToken);
    const stored = await RefreshToken.findOne({
      where: {
        token_hash: tokenHash,
        revoked_at: null,
        expires_at: { [Op.gt]: new Date() },
      },
    });

    if (!stored) {
      return res.status(401).json({
        message: "Refresh token sudah dicabut atau kedaluwarsa.",
      });
    }

    const user = await User.findByPk(stored.user_id);
    if (!user || user.status !== "AKTIF") {
      return res.status(403).json({
        message: "Akun tidak ditemukan atau sedang nonaktif.",
      });
    }

    // Rotasi refresh token: cabut token lama, terbitkan pasangan token baru.
    await stored.update({ revoked_at: new Date() });

    const newAccessToken = signAccessToken(user);
    const newRefreshToken = await issueRefreshToken(user);

    return res.status(200).json({
      message: "Token berhasil diperbarui.",
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res, next) {
  try {
    const { refreshToken } = req.body || {};

    if (!refreshToken) {
      return res.status(400).json({
        message: "refreshToken wajib diisi.",
      });
    }

    const tokenHash = sha256(refreshToken);
    const stored = await RefreshToken.findOne({
      where: { token_hash: tokenHash, revoked_at: null },
    });

    if (stored) {
      await stored.update({ revoked_at: new Date() });
    }

    return res.status(200).json({
      message: "Logout berhasil.",
    });
  } catch (error) {
    return next(error);
  }
}

async function me(req, res, next) {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ["password"] },
    });

    if (!user) {
      return res.status(404).json({
        message: "Pengguna tidak ditemukan.",
      });
    }

    return res.status(200).json({ data: user });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
};
