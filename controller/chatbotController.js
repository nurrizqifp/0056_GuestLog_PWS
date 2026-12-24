const db = require("../models");
const { parsePositiveInt } = require("../utils/helpers");

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

function getStatus(req, res) {
  const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();

  return res.status(200).json({
    available: Boolean(apiKey),
  });
}

async function loadEventContext(acaraId) {
  try {
    const AcaraPernikahan = db.AcaraPernikahan;
    const KategoriAcara = db.KategoriAcara;
    const KehadiranTamu = db.KehadiranTamu;

    if (!AcaraPernikahan || !KategoriAcara) {
      return "";
    }

    const activeEvents = await AcaraPernikahan.findAll({
      where: { status: "AKTIF" },
      include: [
        {
          model: KategoriAcara,
          as: "kategori",
          attributes: ["id", "nama_kategori"],
        },
      ],
      order: [["tanggal", "ASC"]],
      limit: 15,
    });

    if (activeEvents.length === 0) {
      return "Saat ini belum ada acara pernikahan aktif yang tercatat di database.";
    }

    const lines = activeEvents.map((ev) => {
      const kategori = ev.kategori ? ev.kategori.nama_kategori : "-";
      return `- [ID ${ev.id}] ${ev.nama_acara} | Mempelai: ${ev.nama_mempelai} | Kategori: ${kategori} | Tanggal: ${ev.tanggal} ${ev.waktu} | Lokasi: ${ev.lokasi}${ev.alamat ? ` (${ev.alamat})` : ""}`;
    });

    let focusSection = "";
    if (acaraId) {
      let selected = activeEvents.find((ev) => ev.id === acaraId);

      // Jika acara yang dipilih tidak termasuk 15 acara pertama, ambil langsung berdasarkan ID.
      if (!selected && typeof AcaraPernikahan.findByPk === "function") {
        selected = await AcaraPernikahan.findByPk(acaraId, {
          include: [
            {
              model: KategoriAcara,
              as: "kategori",
              attributes: ["id", "nama_kategori"],
            },
          ],
        });
      }

      if (selected) {
        const kategori = selected.kategori ? selected.kategori.nama_kategori : "-";
        let statsText = "";

        if (KehadiranTamu && typeof KehadiranTamu.count === "function") {
          const [total, hadir, tidakHadir, menunggu, terverifikasi, ditolak] =
            await Promise.all([
              KehadiranTamu.count({ where: { acara_id: acaraId } }),
              KehadiranTamu.count({ where: { acara_id: acaraId, status_hadir: "HADIR" } }),
              KehadiranTamu.count({ where: { acara_id: acaraId, status_hadir: "TIDAK_HADIR" } }),
              KehadiranTamu.count({ where: { acara_id: acaraId, status_verifikasi: "MENUNGGU" } }),
              KehadiranTamu.count({ where: { acara_id: acaraId, status_verifikasi: "TERVERIFIKASI" } }),
              KehadiranTamu.count({ where: { acara_id: acaraId, status_verifikasi: "DITOLAK" } }),
            ]);

          statsText =
            ` | Ringkasan konfirmasi: total ${total} (Hadir: ${hadir}, Tidak hadir: ${tidakHadir}; ` +
            `Menunggu: ${menunggu}, Terverifikasi: ${terverifikasi}, Ditolak: ${ditolak}).`;
        }

        focusSection =
          `\n\nFokus acara yang dipilih pengguna: [ID ${selected.id}] ${selected.nama_acara} ` +
          `(${selected.nama_mempelai}) | Kategori: ${kategori} | Tanggal: ${selected.tanggal} ${selected.waktu} ` +
          `| Lokasi: ${selected.lokasi}${selected.alamat ? ` (${selected.alamat})` : ""}` +
          `| Status acara: ${selected.status || "AKTIF"}${statsText}`;
      }
    }

    return `Daftar acara aktif dari database:\n${lines.join("\n")}${focusSection}`;
  } catch (error) {
    console.warn("Chatbot context DB warning:", error && error.message ? error.message : error);
    return "Data acara dari database belum tersedia saat ini.";
  }
}

function extractReplyText(data) {
  const choice = data && Array.isArray(data.choices) ? data.choices[0] : null;
  const msg = choice && choice.message ? choice.message : null;
  let text = "";

  if (msg && typeof msg.content === "string") {
    text = msg.content;
  } else if (msg && Array.isArray(msg.content)) {
    text = msg.content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && part.type === "text" && typeof part.text === "string") {
          return part.text;
        }
        return "";
      })
      .join("");
  }

  if (!text.trim() && choice && typeof choice.text === "string") {
    text = choice.text;
  }

  // Bersihkan blok <think>...</think> jika model menyertakannya di dalam content.
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

async function chat(req, res, next) {
  try {
    const { message, acara_id, history } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        message: "Pesan (message) wajib diisi.",
      });
    }

    const cleanMessage = message.trim();
    if (cleanMessage.length > 1000) {
      return res.status(400).json({
        message: "Pesan maksimal 1000 karakter.",
      });
    }

    let parsedAcaraId = null;
    if (acara_id !== undefined && acara_id !== null && acara_id !== "") {
      parsedAcaraId = parsePositiveInt(acara_id);
      if (!parsedAcaraId) {
        return res.status(400).json({
          message: "acara_id tidak valid.",
        });
      }
    }

    const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
    if (!apiKey) {
      return res.status(503).json({
        message: "Maaf, asisten sedang tidak tersedia saat ini. Silakan coba beberapa saat lagi.",
      });
    }

    const model = (process.env.OPENROUTER_MODEL || "openrouter/free").trim();
    const eventContext = await loadEventContext(parsedAcaraId);

    const systemPrompt = [
      "Anda adalah asisten resmi GuestLog untuk pengguna akhir: tamu undangan, mempelai, dan panitia acara pernikahan.",
      "Jawab dalam Bahasa Indonesia yang ramah, hangat, sopan, ringkas, dan mudah dipahami orang awam.",
      "Fokus bantuan Anda hanya pada kebutuhan pengguna GuestLog: (1) informasi jadwal, tanggal, waktu, lokasi, alamat, dan ringkasan acara pernikahan aktif sesuai konteks di bawah, (2) panduan mengisi konfirmasi kehadiran dan mengecek status menggunakan kode konfirmasi 8 karakter, serta (3) membantu menulis ucapan atau doa pernikahan yang hangat.",
      "Format jawaban agar rapi dan mudah dipindai:",
      "- Gunakan heading singkat (`### Judul`) untuk memisahkan bagian atau nama acara.",
      "- Gunakan daftar poin dengan label tebal (`- **Tanggal:** ...`, `- **Lokasi:** ...`) untuk rincian acara.",
      "- Gunakan daftar bernomor (`1. ...`) untuk langkah panduan atau beberapa pilihan.",
      "- Gunakan blok kutipan (`> ...`) untuk setiap contoh teks ucapan/doa pernikahan agar tampil sebagai kartu kutipan yang mudah disalin.",
      "- Hindari paragraf panjang berdempetan; beri baris kosong antar bagian.",
      "Jika pengguna menanyakan hal teknis developer (seperti pemrograman, API, endpoint, kode sumber, database, server, konfigurasi, file environment, atau nama model AI), tolak dengan sopan dan arahkan kembali ke bantuan seputar acara dan buku tamu pernikahan.",
      "Jangan pernah menyebut istilah atau nama teknologi internal (seperti OpenRouter, Express, Sequelize, PostgreSQL, .env, atau path /api/...).",
      "Jangan pernah mengarang jadwal, nama mempelai, lokasi, atau data yang tidak ada pada konteks acara. Jika info tidak tersedia, sampaikan dengan jujur.",
      "",
      eventContext,
    ].join("\n");

    const sanitizedHistory = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-10)) {
        if (
          item &&
          (item.role === "user" || item.role === "assistant") &&
          typeof item.content === "string" &&
          item.content.trim()
        ) {
          sanitizedHistory.push({
            role: item.role,
            content: item.content.trim().slice(0, 1000),
          });
        }
      }
    }

    const messages = [
      { role: "system", content: systemPrompt },
      ...sanitizedHistory,
      { role: "user", content: cleanMessage },
    ];

    const headers = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "http://localhost:3000",
      "X-Title": process.env.OPENROUTER_APP_NAME || "GuestLog PWS",
    };

    const maxTokens = Number(process.env.OPENROUTER_MAX_TOKENS) || 1500;
    const maxAttempts = 2;
    let lastModel = model;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const response = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.6,
          max_tokens: maxTokens,
          reasoning: { effort: "low" },
        }),
        signal: AbortSignal.timeout(45000),
      });

      if (response.status === 429) {
        return res.status(429).json({
          message: "Layanan asisten sedang sibuk. Silakan coba lagi sebentar lagi.",
        });
      }

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        console.error("OpenRouter error:", response.status, errorText);

        return res.status(502).json({
          message: "Maaf, asisten belum dapat memproses pertanyaan Anda saat ini. Silakan coba lagi.",
        });
      }

      const data = await response.json();

      if (data && data.error) {
        console.error("OpenRouter upstream error:", data.error);
        return res.status(502).json({
          message: "Maaf, asisten belum dapat memproses pertanyaan Anda saat ini. Silakan coba lagi.",
        });
      }

      lastModel = (data && data.model) || model;
      const reply = extractReplyText(data);

      if (reply) {
        return res.status(200).json({
          reply,
          acara_id: parsedAcaraId,
        });
      }

      const choice = data && Array.isArray(data.choices) ? data.choices[0] : null;
      const msg = choice && choice.message ? choice.message : null;
      console.warn("OpenRouter empty reply:", {
        attempt,
        model: lastModel,
        finishReason: choice && choice.finish_reason,
        hasReasoning: Boolean(msg && msg.reasoning),
      });
    }

    return res.status(502).json({
      message: "Maaf, asisten belum dapat memproses pertanyaan Anda saat ini. Silakan coba lagi.",
    });
  } catch (error) {
    if (error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return res.status(504).json({
        message: "Waktu tunggu habis. Silakan coba kirim ulang pesan Anda.",
      });
    }
    return next(error);
  }
}

module.exports = {
  getStatus,
  chat,
};
