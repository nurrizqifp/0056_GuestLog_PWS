const express = require("express");
const fs = require("node:fs");
const path = require("node:path");

const router = express.Router();

// Path literal statis agar seluruh aset ikut ter-bundle oleh Vercel Serverless NFT.
const chatHtmlPath = path.join(__dirname, "../public/chat.html");
const chatCssPath = path.join(__dirname, "../public/chat.css");
const chatJsPath = path.join(__dirname, "../public/chat.js");
const logoPngPath = path.join(__dirname, "../public/assets/img_guestlog_logo.png");
const invitationPngPath = path.join(__dirname, "../public/assets/ill_wedding_invitation.png");
const ringsPngPath = path.join(__dirname, "../public/assets/ill_wedding_rings.png");

function sendChatPage(req, res) {
  const html = fs.readFileSync(chatHtmlPath, "utf8");
  return res.type("html").send(html);
}

router.get("/", sendChatPage);
router.get("/chat", sendChatPage);

router.get("/assets/chat.css", (req, res) => {
  const css = fs.readFileSync(chatCssPath, "utf8");
  return res.type("text/css; charset=utf-8").send(css);
});

router.get("/assets/chat.js", (req, res) => {
  const js = fs.readFileSync(chatJsPath, "utf8");
  return res.type("application/javascript; charset=utf-8").send(js);
});

router.get("/assets/img_guestlog_logo.png", (req, res) => {
  const img = fs.readFileSync(logoPngPath);
  return res.type("image/png").send(img);
});

router.get("/assets/ill_wedding_invitation.png", (req, res) => {
  const img = fs.readFileSync(invitationPngPath);
  return res.type("image/png").send(img);
});

router.get("/assets/ill_wedding_rings.png", (req, res) => {
  const img = fs.readFileSync(ringsPngPath);
  return res.type("image/png").send(img);
});

module.exports = router;
