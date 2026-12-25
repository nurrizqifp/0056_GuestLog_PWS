const express = require("express");
const router = express.Router();

const authController = require("../controller/authController");
const kategoriController = require("../controller/kategoriController");
const userController = require("../controller/userController");
const acaraController = require("../controller/acaraController");
const kehadiranController = require("../controller/kehadiranController");
const chatbotController = require("../controller/chatbotController");

const authMiddleware = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");
const createRateLimiter = require("../middleware/rateLimit");

const chatbotLimiter = createRateLimiter({
  windowMs: Number(process.env.CHATBOT_RATE_LIMIT_WINDOW_MS) || 10 * 60 * 1000,
  max: Number(process.env.CHATBOT_RATE_LIMIT_MAX) || 20,
  message: "Batas penggunaan chatbot sementara tercapai. Silakan coba lagi beberapa menit lagi.",
});

// Authentication (F1)
router.post("/auth/register", authController.register);
router.post("/auth/login", authController.login);
router.post("/auth/refresh", authController.refresh);
router.post("/auth/logout", authController.logout);
router.get("/auth/me", authMiddleware, authController.me);

// Public Acara (digunakan juga oleh Chatbot UI)
router.get("/public/acara", acaraController.getPublic);

// Kategori Acara (F2 - CRUDS)
router.get("/kategori", authMiddleware, authorizeRoles("PANITIA", "MEMPELAI"), kategoriController.getAll);
router.get("/kategori/:id", authMiddleware, authorizeRoles("PANITIA", "MEMPELAI"), kategoriController.getById);
router.post("/kategori", authMiddleware, authorizeRoles("PANITIA"), kategoriController.create);
router.put("/kategori/:id", authMiddleware, authorizeRoles("PANITIA"), kategoriController.update);
router.delete("/kategori/:id", authMiddleware, authorizeRoles("PANITIA"), kategoriController.remove);

// Users (F3 - CRUDS, khusus PANITIA)
router.get("/users", authMiddleware, authorizeRoles("PANITIA"), userController.getAll);
router.get("/users/:id", authMiddleware, authorizeRoles("PANITIA"), userController.getById);
router.post("/users", authMiddleware, authorizeRoles("PANITIA"), userController.create);
router.put("/users/:id", authMiddleware, authorizeRoles("PANITIA"), userController.update);
router.delete("/users/:id", authMiddleware, authorizeRoles("PANITIA"), userController.remove);

// Acara Pernikahan (F4 - CRUDS)
router.get("/acara", authMiddleware, authorizeRoles("PANITIA", "MEMPELAI"), acaraController.getAll);
router.get("/acara/:id", authMiddleware, authorizeRoles("PANITIA", "MEMPELAI"), acaraController.getById);
router.post("/acara", authMiddleware, authorizeRoles("PANITIA"), acaraController.create);
router.put("/acara/:id", authMiddleware, authorizeRoles("PANITIA"), acaraController.update);
router.delete("/acara/:id", authMiddleware, authorizeRoles("PANITIA"), acaraController.remove);

// Kehadiran Tamu (F5 - CRUDS + Cek Kode Konfirmasi)
// Daftarkan /kehadiran/kode/:kode sebelum /kehadiran/:id agar tidak tertangkap sebagai parameter :id.
router.get("/kehadiran/kode/:kode", kehadiranController.getByKode);
router.get("/kehadiran", authMiddleware, authorizeRoles("PANITIA", "MEMPELAI"), kehadiranController.getAll);
router.get("/kehadiran/:id", authMiddleware, authorizeRoles("PANITIA", "MEMPELAI"), kehadiranController.getById);
router.post("/kehadiran", kehadiranController.create);
router.put("/kehadiran/:id", authMiddleware, authorizeRoles("PANITIA"), kehadiranController.update);
router.delete("/kehadiran/:id", authMiddleware, authorizeRoles("PANITIA", "MEMPELAI"), kehadiranController.remove);

// AI Chatbot OpenRouter
router.get("/chatbot/status", chatbotController.getStatus);
router.post("/chatbot", chatbotLimiter, chatbotController.chat);

module.exports = router;
