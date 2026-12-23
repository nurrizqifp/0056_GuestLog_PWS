const bcrypt = require("bcryptjs");
const { Op } = require("sequelize");
const db = require("../models");
const { parsePositiveInt, generateConfirmationCode } = require("../utils/helpers");

const KehadiranTamu = db.KehadiranTamu;
const AcaraPernikahan = db.AcaraPernikahan;
const User = db.User;

const VALID_STATUS_HADIR = ["HADIR", "TIDAK_HADIR"];
const VALID_STATUS_VERIFIKASI = ["MENUNGGU", "TERVERIFIKASI", "DITOLAK"];

const kehadiranInclude = [
  {
    model: AcaraPernikahan,
    as: "acara",
    attributes: ["id", "nama_acara", "nama_mempelai", "tanggal", "waktu", "lokasi", "mempelai_id"],
  },
  {
    model: User,
    as: "verifikator",
    attributes: ["id", "nama", "email"],
  },
];

async function getAll(req, res, next) {
  try {
    const q = (req.query.q || "").toString().trim();
    const statusHadir = (req.query.status_hadir || "").toString().trim().toUpperCase();
    const statusVerifikasi = (req.query.status_verifikasi || "").toString().trim().toUpperCase();
    const where = {};

    if (q) {
      where[Op.or] = [
        { nama_tamu: { [Op.iLike]: `%${q}%` } },
        { ucapan: { [Op.iLike]: `%${q}%` } },
      ];
    }

    if (req.query.acara_id !== undefined && req.query.acara_id !== "") {
      const acaraId = parsePositiveInt(req.query.acara_id);
      if (!acaraId) {
        return res.status(400).json({ message: "Filter acara_id tidak valid." });
      }
      where.acara_id = acaraId;
    }

    if (statusHadir) {
      if (!VALID_STATUS_HADIR.includes(statusHadir)) {
        return res.status(400).json({ message: "Filter status_hadir tidak valid." });
      }
      where.status_hadir = statusHadir;
    }

    if (statusVerifikasi) {
      if (!VALID_STATUS_VERIFIKASI.includes(statusVerifikasi)) {
        return res.status(400).json({ message: "Filter status_verifikasi tidak valid." });
      }
      where.status_verifikasi = statusVerifikasi;
    }

    const acaraWhere =
      req.user.role === "MEMPELAI" ? { mempelai_id: req.user.id } : undefined;

    const rows = await KehadiranTamu.findAll({
      where,
      attributes: { exclude: ["kode_konfirmasi_hash"] },
      include: [
        {
          ...kehadiranInclude[0],
          where: acaraWhere,
          required: Boolean(acaraWhere),
        },
        kehadiranInclude[1],
      ],
      order: [["created_at", "DESC"]],
    });

    return res.status(200).json({ data: rows });
  } catch (error) {
    return next(error);
  }
}

async function getById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "ID kehadiran tidak valid." });
    }

    const row = await KehadiranTamu.findByPk(id, {
      attributes: { exclude: ["kode_konfirmasi_hash"] },
      include: kehadiranInclude,
    });

    if (!row) {
      return res.status(404).json({ message: "Data kehadiran tidak ditemukan." });
    }

    if (
      req.user.role === "MEMPELAI" &&
      row.acara &&
      row.acara.mempelai_id !== req.user.id
    ) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses ke data kehadiran ini.",
      });
    }

    return res.status(200).json({ data: row });
  } catch (error) {
    return next(error);
  }
}

async function getByKode(req, res, next) {
  try {
    const kode = String(req.params.kode || "").trim().toUpperCase();
    if (kode.length < 6 || kode.length > 16) {
      return res.status(400).json({ message: "Format kode konfirmasi tidak valid." });
    }

    const candidates = await KehadiranTamu.findAll({
      where: {
        kode_konfirmasi_hash: { [Op.ne]: null },
      },
      include: kehadiranInclude,
    });

    let matched = null;
    for (const candidate of candidates) {
      const ok = await bcrypt.compare(kode, candidate.kode_konfirmasi_hash);
      if (ok) {
        matched = candidate;
        break;
      }
    }

    if (!matched) {
      return res.status(404).json({
        message: "Kode konfirmasi tidak ditemukan.",
      });
    }

    const plain = matched.toJSON();
    delete plain.kode_konfirmasi_hash;

    return res.status(200).json({ data: plain });
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const {
      acara_id,
      nama_tamu,
      status_hadir,
      jumlah_orang,
      alasan,
      bukti_url,
      ucapan,
    } = req.body || {};

    if (!acara_id || !nama_tamu || !status_hadir) {
      return res.status(400).json({
        message: "acara_id, nama_tamu, dan status_hadir wajib diisi.",
      });
    }

    const parsedAcaraId = parsePositiveInt(acara_id);
    if (!parsedAcaraId) {
      return res.status(400).json({ message: "acara_id tidak valid." });
    }

    const nama = String(nama_tamu).trim();
    if (nama.length < 3 || nama.length > 60) {
      return res.status(400).json({
        message: "nama_tamu harus antara 3 hingga 60 karakter.",
      });
    }

    const finalStatusHadir = String(status_hadir).trim().toUpperCase();
    if (!VALID_STATUS_HADIR.includes(finalStatusHadir)) {
      return res.status(400).json({
        message: "status_hadir harus HADIR atau TIDAK_HADIR.",
      });
    }

    const finalJumlah = jumlah_orang === undefined ? 1 : Number(jumlah_orang);
    if (!Number.isInteger(finalJumlah) || finalJumlah < 1 || finalJumlah > 10) {
      return res.status(400).json({
        message: "jumlah_orang harus bilangan bulat antara 1 sampai 10.",
      });
    }

    const acara = await AcaraPernikahan.findByPk(parsedAcaraId);
    if (!acara) {
      return res.status(404).json({ message: "Acara pernikahan tidak ditemukan." });
    }

    if (acara.status !== "AKTIF") {
      return res.status(409).json({
        message: "Acara sudah diarsipkan dan tidak menerima konfirmasi kehadiran baru.",
      });
    }

    const kodeKonfirmasi = generateConfirmationCode(8);
    const kodeHash = await bcrypt.hash(kodeKonfirmasi, 10);

    const kehadiran = await KehadiranTamu.create({
      acara_id: parsedAcaraId,
      kode_konfirmasi_hash: kodeHash,
      nama_tamu: nama,
      status_hadir: finalStatusHadir,
      jumlah_orang: finalJumlah,
      status_verifikasi: "MENUNGGU",
      alasan: alasan ? String(alasan).trim() : null,
      bukti_url: bukti_url ? String(bukti_url).trim() : null,
      ucapan: ucapan ? String(ucapan).trim() : null,
    });

    const result = await KehadiranTamu.findByPk(kehadiran.id, {
      attributes: { exclude: ["kode_konfirmasi_hash"] },
      include: kehadiranInclude,
    });

    return res.status(201).json({
      message: "Konfirmasi kehadiran berhasil dikirim.",
      kode_konfirmasi: kodeKonfirmasi,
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
      return res.status(400).json({ message: "ID kehadiran tidak valid." });
    }

    const row = await KehadiranTamu.findByPk(id);
    if (!row) {
      return res.status(404).json({ message: "Data kehadiran tidak ditemukan." });
    }

    const {
      nama_tamu,
      status_hadir,
      jumlah_orang,
      status_verifikasi,
      alasan,
      bukti_url,
      ucapan,
    } = req.body || {};

    const updates = {};

    if (nama_tamu !== undefined) {
      const nama = String(nama_tamu).trim();
      if (nama.length < 3 || nama.length > 60) {
        return res.status(400).json({
          message: "nama_tamu harus antara 3 hingga 60 karakter.",
        });
      }
      updates.nama_tamu = nama;
    }

    if (status_hadir !== undefined) {
      const val = String(status_hadir).trim().toUpperCase();
      if (!VALID_STATUS_HADIR.includes(val)) {
        return res.status(400).json({
          message: "status_hadir harus HADIR atau TIDAK_HADIR.",
        });
      }
      updates.status_hadir = val;
    }

    if (jumlah_orang !== undefined) {
      const num = Number(jumlah_orang);
      if (!Number.isInteger(num) || num < 1 || num > 10) {
        return res.status(400).json({
          message: "jumlah_orang harus bilangan bulat antara 1 sampai 10.",
        });
      }
      updates.jumlah_orang = num;
    }

    if (status_verifikasi !== undefined) {
      const val = String(status_verifikasi).trim().toUpperCase();
      if (!VALID_STATUS_VERIFIKASI.includes(val)) {
        return res.status(400).json({
          message: "status_verifikasi harus MENUNGGU, TERVERIFIKASI, atau DITOLAK.",
        });
      }
      updates.status_verifikasi = val;
      if (val === "TERVERIFIKASI" || val === "DITOLAK") {
        updates.verified_by = req.user.id;
        updates.verified_at = new Date();
      } else {
        updates.verified_by = null;
        updates.verified_at = null;
      }
    }

    if (alasan !== undefined) updates.alasan = alasan ? String(alasan).trim() : null;
    if (bukti_url !== undefined) updates.bukti_url = bukti_url ? String(bukti_url).trim() : null;
    if (ucapan !== undefined) updates.ucapan = ucapan ? String(ucapan).trim() : null;

    await row.update(updates);

    const result = await KehadiranTamu.findByPk(id, {
      attributes: { exclude: ["kode_konfirmasi_hash"] },
      include: kehadiranInclude,
    });

    return res.status(200).json({
      message: "Data kehadiran berhasil diperbarui.",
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
      return res.status(400).json({ message: "ID kehadiran tidak valid." });
    }

    const row = await KehadiranTamu.findByPk(id, {
      include: [
        {
          model: AcaraPernikahan,
          as: "acara",
          attributes: ["id", "mempelai_id"],
        },
      ],
    });

    if (!row) {
      return res.status(404).json({ message: "Data kehadiran tidak ditemukan." });
    }

    if (
      req.user.role === "MEMPELAI" &&
      row.acara &&
      row.acara.mempelai_id !== req.user.id
    ) {
      return res.status(403).json({
        message: "Anda tidak memiliki akses untuk menghapus data kehadiran ini.",
      });
    }

    await row.destroy();

    return res.status(200).json({
      message: "Data kehadiran berhasil dihapus.",
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAll,
  getById,
  getByKode,
  create,
  update,
  remove,
};
