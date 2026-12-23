const { Op } = require("sequelize");
const db = require("../models");
const { parsePositiveInt } = require("../utils/helpers");

const AcaraPernikahan = db.AcaraPernikahan;
const KategoriAcara = db.KategoriAcara;
const User = db.User;
const KehadiranTamu = db.KehadiranTamu;

const VALID_STATUS = ["AKTIF", "ARSIP"];

const acaraInclude = [
  {
    model: KategoriAcara,
    as: "kategori",
    attributes: ["id", "nama_kategori"],
  },
  {
    model: User,
    as: "mempelai",
    attributes: ["id", "nama"],
  },
];

function buildSearchWhere(query, baseWhere = {}) {
  const where = { ...baseWhere };
  const q = (query.q || "").toString().trim();

  if (q) {
    where[Op.or] = [
      { nama_acara: { [Op.iLike]: `%${q}%` } },
      { nama_mempelai: { [Op.iLike]: `%${q}%` } },
      { lokasi: { [Op.iLike]: `%${q}%` } },
    ];
  }

  if (query.kategori_id !== undefined && query.kategori_id !== "") {
    const kategoriId = parsePositiveInt(query.kategori_id);
    if (!kategoriId) {
      return { error: "Filter kategori_id tidak valid." };
    }
    where.kategori_id = kategoriId;
  }

  if (query.tanggal) {
    where.tanggal = String(query.tanggal).trim();
  }

  return { where };
}

async function getPublic(req, res, next) {
  try {
    const built = buildSearchWhere(req.query, { status: "AKTIF" });
    if (built.error) {
      return res.status(400).json({ message: built.error });
    }

    const acara = await AcaraPernikahan.findAll({
      where: built.where,
      include: acaraInclude,
      order: [
        ["tanggal", "ASC"],
        ["id", "ASC"],
      ],
    });

    return res.status(200).json({ data: acara });
  } catch (error) {
    return next(error);
  }
}

async function getAll(req, res, next) {
  try {
    const baseWhere = {};

    if (req.user.role === "MEMPELAI") {
      baseWhere.mempelai_id = req.user.id;
    }

    if (req.query.status) {
      const status = String(req.query.status).trim().toUpperCase();
      if (!VALID_STATUS.includes(status)) {
        return res.status(400).json({ message: "Filter status harus AKTIF atau ARSIP." });
      }
      baseWhere.status = status;
    }

    const built = buildSearchWhere(req.query, baseWhere);
    if (built.error) {
      return res.status(400).json({ message: built.error });
    }

    const acara = await AcaraPernikahan.findAll({
      where: built.where,
      include: acaraInclude,
      order: [
        ["tanggal", "ASC"],
        ["id", "DESC"],
      ],
    });

    return res.status(200).json({ data: acara });
  } catch (error) {
    return next(error);
  }
}

async function getById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID acara tidak valid." });
    }

    const acara = await AcaraPernikahan.findByPk(id, {
      include: acaraInclude,
    });
    if (!acara) {
      return res.status(404).json({ message: "Acara tidak ditemukan." });
    }

    if (req.user.role === "MEMPELAI" && acara.mempelai_id !== req.user.id) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses ke acara ini.",
      });
    }

    return res.status(200).json({ data: acara });
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const {
      kategori_id,
      mempelai_id,
      nama_acara,
      nama_mempelai,
      tanggal,
      waktu,
      lokasi,
      alamat,
      deskripsi,
      status,
    } = req.body || {};

    if (
      !kategori_id ||
      !mempelai_id ||
      !nama_acara ||
      !nama_mempelai ||
      !tanggal ||
      !waktu ||
      !lokasi
    ) {
      return res.status(400).json({
        message:
          "kategori_id, mempelai_id, nama_acara, nama_mempelai, tanggal, waktu, dan lokasi wajib diisi.",
      });
    }

    const parsedKategoriId = parsePositiveInt(kategori_id);
    const parsedMempelaiId = parsePositiveInt(mempelai_id);
    if (!parsedKategoriId || !parsedMempelaiId) {
      return res.status(400).json({
        message: "kategori_id dan mempelai_id harus berupa angka positif.",
      });
    }

    const finalStatus = status ? String(status).trim().toUpperCase() : "AKTIF";
    if (!VALID_STATUS.includes(finalStatus)) {
      return res.status(400).json({
        message: "Status acara harus AKTIF atau ARSIP.",
      });
    }

    const kategori = await KategoriAcara.findByPk(parsedKategoriId);
    if (!kategori) {
      return res.status(404).json({ message: "Kategori acara tidak ditemukan." });
    }

    const mempelai = await User.findByPk(parsedMempelaiId);
    if (!mempelai) {
      return res.status(404).json({ message: "Akun mempelai tidak ditemukan." });
    }

    const acara = await AcaraPernikahan.create({
      kategori_id: parsedKategoriId,
      mempelai_id: parsedMempelaiId,
      nama_acara: String(nama_acara).trim(),
      nama_mempelai: String(nama_mempelai).trim(),
      tanggal: String(tanggal).trim(),
      waktu: String(waktu).trim(),
      lokasi: String(lokasi).trim(),
      alamat: alamat ? String(alamat).trim() : null,
      deskripsi: deskripsi ? String(deskripsi).trim() : null,
      status: finalStatus,
    });

    const result = await AcaraPernikahan.findByPk(acara.id, {
      include: acaraInclude,
    });

    return res.status(201).json({
      message: "Acara pernikahan berhasil ditambahkan.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID acara tidak valid." });
    }

    const acara = await AcaraPernikahan.findByPk(id);
    if (!acara) {
      return res.status(404).json({ message: "Acara tidak ditemukan." });
    }

    const {
      kategori_id,
      mempelai_id,
      nama_acara,
      nama_mempelai,
      tanggal,
      waktu,
      lokasi,
      alamat,
      deskripsi,
      status,
    } = req.body || {};

    const updates = {};

    if (kategori_id !== undefined) {
      const parsedKategoriId = parsePositiveInt(kategori_id);
      if (!parsedKategoriId) {
        return res.status(400).json({ message: "kategori_id tidak valid." });
      }
      const kategori = await KategoriAcara.findByPk(parsedKategoriId);
      if (!kategori) {
        return res.status(404).json({ message: "Kategori acara tidak ditemukan." });
      }
      updates.kategori_id = parsedKategoriId;
    }

    if (mempelai_id !== undefined) {
      const parsedMempelaiId = parsePositiveInt(mempelai_id);
      if (!parsedMempelaiId) {
        return res.status(400).json({ message: "mempelai_id tidak valid." });
      }
      const mempelai = await User.findByPk(parsedMempelaiId);
      if (!mempelai) {
        return res.status(404).json({ message: "Akun mempelai tidak ditemukan." });
      }
      updates.mempelai_id = parsedMempelaiId;
    }

    if (nama_acara !== undefined) updates.nama_acara = String(nama_acara).trim();
    if (nama_mempelai !== undefined) updates.nama_mempelai = String(nama_mempelai).trim();
    if (tanggal !== undefined) updates.tanggal = String(tanggal).trim();
    if (waktu !== undefined) updates.waktu = String(waktu).trim();
    if (lokasi !== undefined) updates.lokasi = String(lokasi).trim();
    if (alamat !== undefined) updates.alamat = alamat ? String(alamat).trim() : null;
    if (deskripsi !== undefined) updates.deskripsi = deskripsi ? String(deskripsi).trim() : null;

    if (status !== undefined) {
      const finalStatus = String(status).trim().toUpperCase();
      if (!VALID_STATUS.includes(finalStatus)) {
        return res.status(400).json({ message: "Status acara harus AKTIF atau ARSIP." });
      }
      updates.status = finalStatus;
    }

    await acara.update(updates);

    const result = await AcaraPernikahan.findByPk(id, {
      include: acaraInclude,
    });

    return res.status(200).json({
      message: "Acara pernikahan berhasil diperbarui.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID acara tidak valid." });
    }

    const acara = await AcaraPernikahan.findByPk(id);
    if (!acara) {
      return res.status(404).json({ message: "Acara tidak ditemukan." });
    }

    const kehadiranCount = await KehadiranTamu.count({
      where: { acara_id: id },
    });

    if (kehadiranCount > 0) {
      await acara.update({ status: "ARSIP" });
      return res.status(200).json({
        message: "Acara sudah memiliki data kehadiran, sehingga status diubah menjadi ARSIP.",
        archived: true,
        data: acara,
      });
    }

    await acara.destroy();

    return res.status(200).json({
      message: "Acara pernikahan berhasil dihapus.",
      archived: false,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getPublic,
  getAll,
  getById,
  create,
  update,
  remove,
};
