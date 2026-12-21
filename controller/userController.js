const bcrypt = require("bcryptjs");
const { Op } = require("sequelize");
const db = require("../models");
const { parsePositiveInt } = require("../utils/helpers");

const User = db.User;
const RefreshToken = db.RefreshToken;
const AcaraPernikahan = db.AcaraPernikahan;

const VALID_ROLES = ["PANITIA", "MEMPELAI"];
const VALID_STATUS = ["AKTIF", "NONAKTIF"];

async function getAll(req, res, next) {
  try {
    const q = (req.query.q || "").toString().trim();
    const role = (req.query.role || "").toString().trim().toUpperCase();
    const status = (req.query.status || "").toString().trim().toUpperCase();

    const where = {};
    if (q) {
      where[Op.or] = [
        { nama: { [Op.iLike]: `%${q}%` } },
        { email: { [Op.iLike]: `%${q}%` } },
      ];
    }
    if (role) {
      if (!VALID_ROLES.includes(role)) {
        return res.status(400).json({ message: "Filter role tidak valid." });
      }
      where.role = role;
    }
    if (status) {
      if (!VALID_STATUS.includes(status)) {
        return res.status(400).json({ message: "Filter status tidak valid." });
      }
      where.status = status;
    }

    const users = await User.findAll({
      where,
      attributes: { exclude: ["password"] },
      order: [["id", "ASC"]],
    });

    return res.status(200).json({ data: users });
  } catch (error) {
    return next(error);
  }
}

async function getById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID user tidak valid." });
    }

    const user = await User.findByPk(id, {
      attributes: { exclude: ["password"] },
    });
    if (!user) {
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }

    return res.status(200).json({ data: user });
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { nama, email, password, role, status } = req.body || {};

    if (!nama || !email || !password) {
      return res.status(400).json({
        message: "nama, email, dan password wajib diisi.",
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        message: "Password minimal 6 karakter.",
      });
    }

    const finalRole = role ? String(role).trim().toUpperCase() : "MEMPELAI";
    const finalStatus = status ? String(status).trim().toUpperCase() : "AKTIF";

    if (!VALID_ROLES.includes(finalRole)) {
      return res.status(400).json({ message: "Role harus PANITIA atau MEMPELAI." });
    }
    if (!VALID_STATUS.includes(finalStatus)) {
      return res.status(400).json({ message: "Status harus AKTIF atau NONAKTIF." });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ message: "Email sudah terdaftar." });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      nama: String(nama).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: finalRole,
      status: finalStatus,
    });

    const safeUser = await User.findByPk(user.id, {
      attributes: { exclude: ["password"] },
    });

    return res.status(201).json({
      message: "Pengguna berhasil ditambahkan.",
      data: safeUser,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID user tidak valid." });
    }

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }

    const { nama, email, password, role, status } = req.body || {};
    const updates = {};

    if (nama !== undefined) {
      if (!String(nama).trim()) {
        return res.status(400).json({ message: "nama tidak boleh kosong." });
      }
      updates.nama = String(nama).trim();
    }

    if (email !== undefined) {
      const normalizedEmail = String(email).trim().toLowerCase();
      if (!normalizedEmail) {
        return res.status(400).json({ message: "email tidak boleh kosong." });
      }
      if (normalizedEmail !== user.email) {
        const duplicate = await User.findOne({
          where: { email: normalizedEmail, id: { [Op.ne]: id } },
        });
        if (duplicate) {
          return res.status(409).json({ message: "Email sudah digunakan." });
        }
      }
      updates.email = normalizedEmail;
    }

    if (password !== undefined && password !== "") {
      if (String(password).length < 6) {
        return res.status(400).json({ message: "Password minimal 6 karakter." });
      }
      updates.password = await bcrypt.hash(String(password), 10);
    }

    if (role !== undefined) {
      const finalRole = String(role).trim().toUpperCase();
      if (!VALID_ROLES.includes(finalRole)) {
        return res.status(400).json({ message: "Role harus PANITIA atau MEMPELAI." });
      }
      updates.role = finalRole;
    }

    if (status !== undefined) {
      const finalStatus = String(status).trim().toUpperCase();
      if (!VALID_STATUS.includes(finalStatus)) {
        return res.status(400).json({ message: "Status harus AKTIF atau NONAKTIF." });
      }
      updates.status = finalStatus;
    }

    await user.update(updates);

    // Cabut semua refresh token aktif jika user dinonaktifkan.
    if (updates.status === "NONAKTIF") {
      await RefreshToken.update(
        { revoked_at: new Date() },
        { where: { user_id: id, revoked_at: null } }
      );
    }

    const safeUser = await User.findByPk(id, {
      attributes: { exclude: ["password"] },
    });

    return res.status(200).json({
      message: "Pengguna berhasil diperbarui.",
      data: safeUser,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID user tidak valid." });
    }

    if (id === req.user.id) {
      return res.status(400).json({
        message: "Anda tidak dapat menghapus akun Anda sendiri.",
      });
    }

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }

    const acaraCount = await AcaraPernikahan.count({
      where: { mempelai_id: id },
    });
    if (acaraCount > 0) {
      return res.status(409).json({
        message: "Pengguna masih terhubung dengan data acara dan tidak dapat dihapus.",
      });
    }

    await user.destroy();

    return res.status(200).json({
      message: "Pengguna berhasil dihapus.",
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
};
