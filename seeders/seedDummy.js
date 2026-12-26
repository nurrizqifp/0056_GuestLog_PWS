require("dotenv").config();
const bcrypt = require("bcryptjs");
const db = require("../models");
const connectDatabase = require("../config/db");

async function upsertUser({ nama, email, password, role, status }) {
  const existing = await db.User.findOne({ where: { email } });
  if (existing) {
    return { record: existing, created: false };
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  const record = await db.User.create({
    nama,
    email,
    password: hashedPassword,
    role,
    status,
  });
  return { record, created: true };
}

async function upsertKategori({ nama_kategori, deskripsi }) {
  const existing = await db.KategoriAcara.findOne({ where: { nama_kategori } });
  if (existing) {
    return { record: existing, created: false };
  }
  const record = await db.KategoriAcara.create({ nama_kategori, deskripsi });
  return { record, created: true };
}

async function upsertAcara(data) {
  const existing = await db.AcaraPernikahan.findOne({
    where: {
      nama_acara: data.nama_acara,
      tanggal: data.tanggal,
    },
  });
  if (existing) {
    return { record: existing, created: false };
  }
  const record = await db.AcaraPernikahan.create(data);
  return { record, created: true };
}

async function upsertKehadiran(data, plainCode, verifikatorId) {
  const existing = await db.KehadiranTamu.findOne({
    where: {
      acara_id: data.acara_id,
      nama_tamu: data.nama_tamu,
    },
  });
  if (existing) {
    return { record: existing, created: false };
  }

  const kodeHash = await bcrypt.hash(plainCode, 10);
  const isVerified =
    data.status_verifikasi === "TERVERIFIKASI" ||
    data.status_verifikasi === "DITOLAK";

  const record = await db.KehadiranTamu.create({
    ...data,
    kode_konfirmasi_hash: kodeHash,
    verified_by: isVerified ? verifikatorId : null,
    verified_at: isVerified ? new Date() : null,
  });
  return { record, created: true };
}

async function seedDummy() {
  await connectDatabase();

  const summary = {
    users: { created: 0, skipped: 0 },
    kategori: { created: 0, skipped: 0 },
    acara: { created: 0, skipped: 0 },
    kehadiran: { created: 0, skipped: 0 },
  };

  // 1. Users
  const userSeeds = [
    {
      key: "panitia",
      nama: "Admin Panitia",
      email: "panitia@guestlog.id",
      password: process.env.SEED_PANITIA_PASSWORD || "Panitia123!",
      role: "PANITIA",
      status: "AKTIF",
    },
    {
      key: "alya",
      nama: "Alya & Raka",
      email: "alya.raka@guestlog.id",
      password: "Mempelai123!",
      role: "MEMPELAI",
      status: "AKTIF",
    },
    {
      key: "naya",
      nama: "Naya & Bagas",
      email: "naya.bagas@guestlog.id",
      password: "Mempelai123!",
      role: "MEMPELAI",
      status: "AKTIF",
    },
    {
      key: "laras",
      nama: "Laras & Fikri",
      email: "laras.fikri@guestlog.id",
      password: "Mempelai123!",
      role: "MEMPELAI",
      status: "AKTIF",
    },
  ];

  const usersMap = {};
  for (const u of userSeeds) {
    const res = await upsertUser(u);
    usersMap[u.key] = res.record;
    if (res.created) summary.users.created += 1;
    else summary.users.skipped += 1;
  }

  // 2. Kategori Acara
  const kategoriSeeds = [
    {
      nama_kategori: "Resepsi",
      deskripsi: "Acara ramah tamah dan syukuran pernikahan bersama keluarga dan tamu.",
    },
    {
      nama_kategori: "Akad Nikah",
      deskripsi: "Prosesi ijab kabul dan doa bersama kedua mempelai.",
    },
  ];

  const kategoriMap = {};
  for (const k of kategoriSeeds) {
    const res = await upsertKategori(k);
    kategoriMap[k.nama_kategori] = res.record;
    if (res.created) summary.kategori.created += 1;
    else summary.kategori.skipped += 1;
  }

  // 3. Acara Pernikahan
  const acaraSeeds = [
    {
      key: "alya",
      kategori_id: kategoriMap.Resepsi.id,
      mempelai_id: usersMap.alya.id,
      nama_acara: "Resepsi Alya & Raka",
      nama_mempelai: "Alya Putri & Raka Pratama",
      tanggal: "2027-01-16",
      waktu: "11:00 WIB",
      lokasi: "Pendopo Taman Sari",
      alamat: "Jl. Taman Sari No. 12, Yogyakarta",
      deskripsi: "Resepsi pernikahan Alya & Raka dengan nuansa taman tradisional modern.",
      status: "AKTIF",
    },
    {
      key: "naya",
      kategori_id: kategoriMap["Akad Nikah"].id,
      mempelai_id: usersMap.naya.id,
      nama_acara: "Akad Nikah Naya & Bagas",
      nama_mempelai: "Naya Dwi & Bagas Mahendra",
      tanggal: "2027-01-23",
      waktu: "08:30 WIB",
      lokasi: "Bale Kencana",
      alamat: "Jl. Kaliurang KM 7, Sleman",
      deskripsi: "Prosesi akad nikah pagi hari bersama keluarga besar dan kerabat dekat.",
      status: "AKTIF",
    },
    {
      key: "laras",
      kategori_id: kategoriMap.Resepsi.id,
      mempelai_id: usersMap.laras.id,
      nama_acara: "Resepsi Laras & Fikri",
      nama_mempelai: "Laras Ayu & Fikri Hakim",
      tanggal: "2027-01-30",
      waktu: "18:30 WIB",
      lokasi: "Gedung Purnama",
      alamat: "Jl. Sudirman No. 45, Yogyakarta",
      deskripsi: "Malam syukuran dan resepsi pernikahan Laras & Fikri.",
      status: "AKTIF",
    },
  ];

  const acaraMap = {};
  for (const a of acaraSeeds) {
    const { key, ...payload } = a;
    const res = await upsertAcara(payload);
    acaraMap[key] = res.record;
    if (res.created) summary.acara.created += 1;
    else summary.acara.skipped += 1;
  }

  // 4. Kehadiran Tamu
  const kehadiranSeeds = [
    {
      kode: "ALYA2027",
      data: {
        acara_id: acaraMap.alya.id,
        nama_tamu: "Nara Putri",
        status_hadir: "HADIR",
        jumlah_orang: 2,
        status_verifikasi: "TERVERIFIKASI",
        alasan: null,
        ucapan: "Selamat menempuh hidup baru Alya & Raka! Semoga langgeng dan penuh kebahagiaan.",
      },
    },
    {
      kode: "ALYA2028",
      data: {
        acara_id: acaraMap.alya.id,
        nama_tamu: "Jihan Fara",
        status_hadir: "HADIR",
        jumlah_orang: 1,
        status_verifikasi: "MENUNGGU",
        alasan: null,
        ucapan: "Bahagia selalu untuk kalian berdua, sampai jumpa di Pendopo Taman Sari!",
      },
    },
    {
      kode: "ALYA2029",
      data: {
        acara_id: acaraMap.alya.id,
        nama_tamu: "Dito Putra",
        status_hadir: "TIDAK_HADIR",
        jumlah_orang: 1,
        status_verifikasi: "TERVERIFIKASI",
        alasan: "Sedang ada tugas dinas luar kota.",
        ucapan: "Mohon maaf belum bisa hadir langsung. Doa terbaik selalu untuk Alya & Raka.",
      },
    },
    {
      kode: "NAYA2027",
      data: {
        acara_id: acaraMap.naya.id,
        nama_tamu: "Maya Sari",
        status_hadir: "HADIR",
        jumlah_orang: 2,
        status_verifikasi: "TERVERIFIKASI",
        alasan: null,
        ucapan: "Barakallahu lakuma Naya & Bagas, semoga menjadi keluarga sakinah mawaddah warahmah.",
      },
    },
    {
      kode: "NAYA2028",
      data: {
        acara_id: acaraMap.naya.id,
        nama_tamu: "Arya Putra",
        status_hadir: "HADIR",
        jumlah_orang: 3,
        status_verifikasi: "MENUNGGU",
        alasan: null,
        ucapan: "Semoga lancar seluruh prosesi akadnya dan diberkahi kebahagiaan.",
      },
    },
    {
      kode: "LARA2027",
      data: {
        acara_id: acaraMap.laras.id,
        nama_tamu: "Dinda Sari",
        status_hadir: "HADIR",
        jumlah_orang: 2,
        status_verifikasi: "TERVERIFIKASI",
        alasan: null,
        ucapan: "Selamat Laras & Fikri! Semoga selalu kompak dan saling mendukung.",
      },
    },
  ];

  for (const item of kehadiranSeeds) {
    const res = await upsertKehadiran(item.data, item.kode, usersMap.panitia.id);
    if (res.created) summary.kehadiran.created += 1;
    else summary.kehadiran.skipped += 1;
  }

  console.log("Seed dummy GuestLog selesai:");
  console.log(`- Users     : ${summary.users.created} dibuat, ${summary.users.skipped} sudah ada`);
  console.log(`- Kategori  : ${summary.kategori.created} dibuat, ${summary.kategori.skipped} sudah ada`);
  console.log(`- Acara     : ${summary.acara.created} dibuat, ${summary.acara.skipped} sudah ada`);
  console.log(`- Kehadiran : ${summary.kehadiran.created} dibuat, ${summary.kehadiran.skipped} sudah ada`);
}

seedDummy()
  .catch((err) => {
    console.error("Gagal seed dummy data:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (db.sequelize) {
      await db.sequelize.close();
    }
  });
