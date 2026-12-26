// Smoke test untuk UI Chatbot, Swagger/OpenAPI, sinkronisasi route, Auth/RBAC, dan Chatbot OpenRouter.
const assert = require("node:assert/strict");
const test = require("node:test");
const jwt = require("jsonwebtoken");

process.env.NODE_ENV = "development";
process.env.DB_DIALECT = "postgres";
process.env.DB_USER = "postgres";
process.env.DB_PASS = "test";
process.env.DB_DATABASE = "guestlog_test";
process.env.DB_HOST = "127.0.0.1";
process.env.JWT_ACCESS_SECRET = "test-access-secret-key-123456";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-key-123456";
delete process.env.POSTGRES_URL;
delete process.env.OPENROUTER_API_KEY;

let databaseCalls = 0;
const dbPath = require.resolve("../config/db");
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: async () => {
    databaseCalls += 1;
  },
};

const app = require("../index");
const apiRouter = require("../routes/api");
const db = require("../models");

async function withServer(fn) {
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("Web UI Chatbot, Swagger, OpenAPI, dan sinkronisasi seluruh route", async () => {
  await withServer(async (base) => {
    // 1. Halaman Chatbot & aset statis tanpa koneksi DB
    const home = await fetch(base + "/");
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.match(homeHtml, /GuestLog AI/);
    assert.match(homeHtml, /\/assets\/chat\.css/);
    assert.match(homeHtml, /\/assets\/chat\.js/);
    assert.match(homeHtml, /\/assets\/img_guestlog_logo\.png/);
    assert.match(homeHtml, /\/assets\/ill_wedding_invitation\.png/);
    assert.match(homeHtml, /\/assets\/ill_wedding_rings\.png/);
    assert.doesNotMatch(homeHtml, /\/api-docs/);
    assert.doesNotMatch(homeHtml, /OpenRouter/i);

    const chatPage = await fetch(base + "/chat");
    assert.equal(chatPage.status, 200);

    const staticAssets = [
      "/assets/chat.css",
      "/assets/chat.js",
      "/assets/img_guestlog_logo.png",
      "/assets/ill_wedding_invitation.png",
      "/assets/ill_wedding_rings.png",
    ];
    for (const assetPath of staticAssets) {
      const res = await fetch(base + assetPath);
      assert.equal(res.status, 200, `${assetPath} seharusnya 200`);
    }

    // 2. Swagger UI & OpenAPI JSON tanpa koneksi DB
    const docs = await fetch(base + "/api-docs");
    assert.equal(docs.status, 200);
    assert.match(await docs.text(), /SwaggerUIBundle/);

    const specRes = await fetch(base + "/openapi.json");
    assert.equal(specRes.status, 200);
    const spec = await specRes.json();
    assert.equal(spec.openapi, "3.0.3");
    assert.equal(spec.servers[0].url, "/api");
    assert.equal(databaseCalls, 0);

    // 3. Sinkronisasi 100% routes/api.js vs docs/openapi.json
    const actual = apiRouter.stack
      .filter((layer) => layer.route)
      .flatMap((layer) =>
        Object.keys(layer.route.methods).map(
          (method) => `${method} ${layer.route.path.replace(/:(\w+)/g, "{$1}")}`
        )
      );
    const documented = Object.entries(spec.paths).flatMap(([p, ops]) =>
      Object.keys(ops).map((method) => `${method} ${p}`)
    );

    assert.deepEqual(documented.sort(), actual.sort());

    // 4. Validasi seluruh $ref mengarah ke schema yang ada
    const verifyRefs = (node) => {
      if (!node || typeof node !== "object") return;
      if (node.$ref) {
        const refName = node.$ref.split("/").pop();
        assert.ok(spec.components.schemas[refName], `Schema $ref tidak ditemukan: ${node.$ref}`);
      }
      for (const child of Object.values(node)) {
        verifyRefs(child);
      }
    };
    verifyRefs(spec);

    // 5. Validasi security field (public vs bearerAuth)
    const publicOps = new Set([
      "post /auth/register",
      "post /auth/login",
      "post /auth/refresh",
      "post /auth/logout",
      "get /public/acara",
      "get /kehadiran/kode/{kode}",
      "post /kehadiran",
      "get /chatbot/status",
      "post /chatbot",
    ]);

    for (const [p, ops] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(ops)) {
        const key = `${method} ${p}`;
        if (publicOps.has(key)) {
          assert.deepEqual(op.security, [], `${key} seharusnya publik`);
        } else {
          assert.deepEqual(op.security, [{ bearerAuth: [] }], `${key} seharusnya memakai bearerAuth`);
        }
      }
    }

    // 6. Status chatbot tetap bekerja tanpa koneksi DB
    const savedKey = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      const statusRes = await fetch(base + "/api/chatbot/status");
      assert.equal(statusRes.status, 200);
      const statusJson = await statusRes.json();
      assert.equal(statusJson.available, false);
      assert.equal("model" in statusJson, false);
      assert.equal(databaseCalls, 0);
    } finally {
      if (savedKey !== undefined) {
        process.env.OPENROUTER_API_KEY = savedKey;
      }
    }
  });
});

test("Auth middleware (401), RBAC (403), dan validasi input (400)", async () => {
  await withServer(async (base) => {
    const protectedEndpoints = [
      "/api/auth/me",
      "/api/kategori",
      "/api/users",
      "/api/acara",
      "/api/kehadiran",
    ];

    for (const ep of protectedEndpoints) {
      const res = await fetch(base + ep);
      assert.equal(res.status, 401, `${ep} seharusnya 401 tanpa token`);
    }

    const mempelaiToken = jwt.sign(
      { id: 2, nama: "Mempelai", email: "m@example.com", role: "MEMPELAI", tokenType: "access" },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "15m" }
    );

    const forbiddenRes = await fetch(base + "/api/users", {
      headers: { Authorization: `Bearer ${mempelaiToken}` },
    });
    assert.equal(forbiddenRes.status, 403);

    const loginRes = await fetch(base + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(loginRes.status, 400);

    const emptyChatRes = await fetch(base + "/api/chatbot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "   " }),
    });
    assert.equal(emptyChatRes.status, 400);
  });
});

test("Chatbot OpenRouter: 503 tanpa API key, 200 dengan mock fetch saat key diisi", async () => {
  const originalFindAll = db.AcaraPernikahan.findAll;
  const originalFindByPk = db.AcaraPernikahan.findByPk;
  const originalCount = db.KehadiranTamu.count;
  const originalFetch = global.fetch;

  db.AcaraPernikahan.findAll = async () => [
    {
      id: 1,
      nama_acara: "Resepsi Budi & Ani",
      nama_mempelai: "Budi & Ani",
      tanggal: "2027-01-15",
      waktu: "10:00",
      lokasi: "Gedung Serbaguna",
      alamat: "Jl. Merdeka No. 1",
      kategori: { id: 1, nama_kategori: "Resepsi" },
    },
  ];
  db.AcaraPernikahan.findByPk = async (id) =>
    id === 99
      ? {
          id: 99,
          nama_acara: "Akad Sinta & Rama",
          nama_mempelai: "Sinta & Rama",
          tanggal: "2027-05-10",
          waktu: "08:00",
          lokasi: "Pendopo Agung",
          alamat: "Jl. Kartini No. 9",
          status: "AKTIF",
          kategori: { id: 2, nama_kategori: "Akad Nikah" },
        }
      : null;
  db.KehadiranTamu.count = async ({ where }) => {
    if (!where) return 0;
    if (where.status_hadir === "HADIR") return 4;
    if (where.status_hadir === "TIDAK_HADIR") return 1;
    if (where.status_verifikasi === "MENUNGGU") return 2;
    if (where.status_verifikasi === "TERVERIFIKASI") return 3;
    if (where.status_verifikasi === "DITOLAK") return 0;
    return 5;
  };

  try {
    await withServer(async (base) => {
      // Tanpa OPENROUTER_API_KEY -> 503
      delete process.env.OPENROUTER_API_KEY;
      const missingKeyRes = await originalFetch(base + "/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Ada acara apa saja?" }),
      });
      assert.equal(missingKeyRes.status, 503);

      // Dengan OPENROUTER_API_KEY -> mock panggilan ke OpenRouter
      process.env.OPENROUTER_API_KEY = "sk-or-test-mock-key";
      process.env.OPENROUTER_MODEL = "openrouter/free";

      let capturedRequest = null;
      global.fetch = async (url, options) => {
        if (String(url).startsWith("https://openrouter.ai/")) {
          capturedRequest = { url, options, body: JSON.parse(options.body) };
          return new Response(
            JSON.stringify({
              model: "openrouter/free",
              choices: [
                {
                  message: {
                    content: "Acara aktif saat ini adalah Resepsi Budi & Ani pada 2027-01-15.",
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return originalFetch(url, options);
      };

      const chatRes = await originalFetch(base + "/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Ringkas acara Sinta & Rama?",
          acara_id: 99,
          history: [{ role: "user", content: "Halo" }],
        }),
      });
      assert.equal(chatRes.status, 200);
      const chatJson = await chatRes.json();
      assert.match(chatJson.reply, /Resepsi Budi & Ani/);
      assert.equal("model" in chatJson, false);

      assert.ok(capturedRequest);
      assert.equal(capturedRequest.url, "https://openrouter.ai/api/v1/chat/completions");
      assert.equal(capturedRequest.options.headers.Authorization, "Bearer sk-or-test-mock-key");
      assert.match(capturedRequest.body.messages[0].content, /Resepsi Budi & Ani/);
      assert.match(capturedRequest.body.messages[0].content, /pengguna akhir/i);
      assert.doesNotMatch(capturedRequest.body.messages[0].content, /REST API/);
      // Memastikan acara_id di luar 15 acara pertama & ringkasan status ikut masuk prompt.
      assert.match(capturedRequest.body.messages[0].content, /Akad Sinta & Rama/);
      assert.match(capturedRequest.body.messages[0].content, /Hadir: 4/);
      assert.match(capturedRequest.body.messages[0].content, /Terverifikasi: 3/);
    });
  } finally {
    db.AcaraPernikahan.findAll = originalFindAll;
    db.AcaraPernikahan.findByPk = originalFindByPk;
    db.KehadiranTamu.count = originalCount;
    global.fetch = originalFetch;
    delete process.env.OPENROUTER_API_KEY;
  }
});

test("Chatbot OpenRouter: parse array/<think> dan retry otomatis 1x saat jawaban kosong", async () => {
  const originalFindAll = db.AcaraPernikahan.findAll;
  const originalFetch = global.fetch;

  db.AcaraPernikahan.findAll = async () => [];

  try {
    await withServer(async (base) => {
      process.env.OPENROUTER_API_KEY = "sk-or-test-mock-key";
      process.env.OPENROUTER_MODEL = "openrouter/free";

      // 1. Content array + tag <think> dibersihkan dengan benar
      global.fetch = async (url, options) => {
        if (String(url).startsWith("https://openrouter.ai/")) {
          const body = JSON.parse(options.body);
          assert.deepEqual(body.reasoning, { effort: "low" });
          assert.equal(body.max_tokens, 1500);
          return new Response(
            JSON.stringify({
              model: "liquid/lfm-3-1.7b:free",
              choices: [
                {
                  finish_reason: "stop",
                  message: {
                    content: [
                      { type: "text", text: "<think>mikir dulu</think>Halo, selamat datang!" },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return originalFetch(url, options);
      };

      const arrayRes = await originalFetch(base + "/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Halo array" }),
      });
      assert.equal(arrayRes.status, 200);
      const arrayJson = await arrayRes.json();
      assert.equal(arrayJson.reply, "Halo, selamat datang!");

      // 2. Percobaan pertama kosong (reasoning terpotong), percobaan kedua berhasil
      let attempts = 0;
      global.fetch = async (url, options) => {
        if (String(url).startsWith("https://openrouter.ai/")) {
          attempts += 1;
          if (attempts === 1) {
            return new Response(
              JSON.stringify({
                model: "mock-reasoning-model",
                choices: [
                  {
                    finish_reason: "length",
                    message: { content: "", reasoning: "sedang berpikir panjang..." },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response(
            JSON.stringify({
              model: "mock-fallback-model",
              choices: [
                {
                  finish_reason: "stop",
                  message: { content: "Selamat menempuh hidup baru!" },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return originalFetch(url, options);
      };

      const retryRes = await originalFetch(base + "/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Buat ucapan" }),
      });
      assert.equal(retryRes.status, 200);
      assert.equal(attempts, 2);
      const retryJson = await retryRes.json();
      assert.equal(retryJson.reply, "Selamat menempuh hidup baru!");
      assert.equal("model" in retryJson, false);
    });
  } finally {
    db.AcaraPernikahan.findAll = originalFindAll;
    global.fetch = originalFetch;
    delete process.env.OPENROUTER_API_KEY;
  }
});

test("Rate limiter middleware mengembalikan 429 dan Retry-After saat melewati batas", () => {
  const createRateLimiter = require("../middleware/rateLimit");
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, message: "Limit tercapai" });

  const req = { headers: { "x-forwarded-for": "203.0.113.10" }, ip: "127.0.0.1" };
  let nextCount = 0;
  let lastStatus = 200;
  let lastBody = null;
  let retryAfter = null;

  const res = {
    set(key, val) {
      if (key === "Retry-After") retryAfter = val;
    },
    status(code) {
      lastStatus = code;
      return this;
    },
    json(body) {
      lastBody = body;
      return this;
    },
  };

  limiter(req, res, () => { nextCount += 1; });
  limiter(req, res, () => { nextCount += 1; });
  limiter(req, res, () => { nextCount += 1; });

  assert.equal(nextCount, 2);
  assert.equal(lastStatus, 429);
  assert.equal(lastBody.message, "Limit tercapai");
  assert.ok(Number(retryAfter) >= 1);
});
