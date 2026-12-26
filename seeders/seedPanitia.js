require("dotenv").config();
const bcrypt = require("bcryptjs");
const db = require("../models");
const connectDatabase = require("../config/db");

async function seedPanitia() {
  const nama = (process.env.SEED_PANITIA_NAMA || "Admin Panitia").trim();
  const email = (process.env.SEED_PANITIA_EMAIL || "panitia@guestlog.id")
    .trim()
    .toLowerCase();
  const password = process.argv[2] || process.env.SEED_PANITIA_PASSWORD;

  if (!password || password.length < 6) {
    console.error(
      "Password panitia wajib diisi (min 6 karakter) lewat argumen CLI atau SEED_PANITIA_PASSWORD di .env."
    );
    process.exit(1);
  }

  await connectDatabase();

  const existing = await db.User.findOne({ where: { email } });
  if (existing) {
    console.log(`Akun panitia dengan email ${email} sudah ada (ID: ${existing.id}).`);
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const panitia = await db.User.create({
    nama,
    email,
    password: hashedPassword,
    role: "PANITIA",
    status: "AKTIF",
  });

  console.log(`Akun panitia berhasil dibuat: ${panitia.email} (ID: ${panitia.id}).`);
}

seedPanitia()
  .catch((err) => {
    console.error("Gagal seed panitia:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (db.sequelize) {
      await db.sequelize.close();
    }
  });
