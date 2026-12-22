const { Op } = require("sequelize");
const db = require("../models");
const { parsePositiveInt } = require("../utils/helpers");

const KategoriAcara = db.KategoriAcara;
const AcaraPernikahan = db.AcaraPernikahan;

async function getAll(req, res, next) {
  try {
    const q = (req.query.q || "").toString().trim();
    const where = {};

    if (q) {
      where[Op.or] = [
        { nama_kategori: { [Op.iLike]: `%${q}%` } },
        { deskripsi: { [Op.iLike]: `%${q}%` } },
      ];
    }

    const kategori = await KategoriAcara.findAll({
      where,
      order: [["id", "ASC"]],
    });

    return res.status(200).json({ data: kategori });
  } catch (error) {
    return next(error);
  }
}

async function getById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID kategori tidak valid." });
    }

    const kategori = await KategoriAcara.findByPk(id);
    if (!kategori) {
      return res.status(404).json({ message: "Kategori tidak ditemukan." });
    }

    return res.status(200).json({ data: kategori });
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { nama_kategori, deskripsi } = req.body || {};

    if (!nama_kategori || !String(nama_kategori).trim()) {
      return res.status(400).json({
        message: "nama_kategori wajib diisi.",
      });
    }

    const nama = String(nama_kategori).trim();
    const existing = await KategoriAcara.findOne({
      where: { nama_kategori: nama },
    });

    if (existing) {
      return res.status(409).json({
        message: "Kategori acara sudah ada.",
      });
    }

    const kategori = await KategoriAcara.create({
      nama_kategori: nama,
      deskripsi: deskripsi ? String(deskripsi).trim() : null,
    });

    return res.status(201).json({
      message: "Kategori acara berhasil ditambahkan.",
      data: kategori,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID kategori tidak valid." });
    }

    const kategori = await KategoriAcara.findByPk(id);
    if (!kategori) {
      return res.status(404).json({ message: "Kategori tidak ditemukan." });
    }

    const { nama_kategori, deskripsi } = req.body || {};
    const updates = {};

    if (nama_kategori !== undefined) {
      const nama = String(nama_kategori).trim();
      if (!nama) {
        return res.status(400).json({
          message: "nama_kategori tidak boleh kosong.",
        });
      }

      if (nama !== kategori.nama_kategori) {
        const duplicate = await KategoriAcara.findOne({
          where: { nama_kategori: nama, id: { [Op.ne]: id } },
        });
        if (duplicate) {
          return res.status(409).json({
            message: "Nama kategori sudah digunakan.",
          });
        }
      }

      updates.nama_kategori = nama;
    }

    if (deskripsi !== undefined) {
      updates.deskripsi = deskripsi ? String(deskripsi).trim() : null;
    }

    await kategori.update(updates);

    return res.status(200).json({
      message: "Kategori acara berhasil diperbarui.",
      data: kategori,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID kategori tidak valid." });
    }

    const kategori = await KategoriAcara.findByPk(id);
    if (!kategori) {
      return res.status(404).json({ message: "Kategori tidak ditemukan." });
    }

    const usedCount = await AcaraPernikahan.count({
      where: { kategori_id: id },
    });

    if (usedCount > 0) {
      return res.status(409).json({
        message: "Kategori masih digunakan oleh acara dan tidak dapat dihapus.",
      });
    }

    await kategori.destroy();

    return res.status(200).json({
      message: "Kategori acara berhasil dihapus.",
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
