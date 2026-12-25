require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDatabase = require("./config/db");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Tampilan Chatbot Web UI dan dokumentasi Swagger dapat diakses tanpa koneksi database.
app.use(require("./routes/web"));
app.use(require("./docs/swagger"));

let databaseReady = false;
let databasePromise = null;

app.use(async (req, res, next) => {
  // Status chatbot hanya membaca konfigurasi env (tidak butuh koneksi DB).
  if (req.path === "/api/chatbot/status") {
    return next();
  }

  try {
    if (!databaseReady) {
      if (!databasePromise) {
        databasePromise = connectDatabase();
      }

      await databasePromise;
      databaseReady = true;
    }

    return next();
  } catch (error) {
    console.error("Database initialization failed:", error.message);
    databasePromise = null;

    return res.status(500).json({
      message: "Database initialization failed.",
    });
  }
});

app.use("/api", require("./routes/api"));

app.use(notFoundHandler);
app.use(errorHandler);

// Jalankan server ketika index.js dieksekusi langsung di komputer lokal.
// Vercel tetap dapat mengimpor app tanpa membuka port tambahan.
if (require.main === module && !process.env.VERCEL) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`GuestLog PWS running at http://localhost:${port}`);
    console.log(`Chatbot UI : http://localhost:${port}/chat`);
    console.log(`Swagger UI : http://localhost:${port}/api-docs`);
  });
}

module.exports = app;
