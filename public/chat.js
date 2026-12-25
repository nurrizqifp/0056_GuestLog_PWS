(() => {
  const messagesEl = document.getElementById("messages");
  const welcomeStateEl = document.getElementById("welcomeState");
  const chatForm = document.getElementById("chatForm");
  const messageInput = document.getElementById("messageInput");
  const sendBtn = document.getElementById("sendBtn");
  const newChatBtn = document.getElementById("newChatBtn");
  const acaraSelect = document.getElementById("acaraSelect");
  const eventSummary = document.getElementById("eventSummary");
  const statusPill = document.getElementById("statusPill");
  const statusText = document.getElementById("statusText");
  const noticeBanner = document.getElementById("noticeBanner");
  const quickPrompts = document.getElementById("quickPrompts");

  const history = [];
  const eventsMap = new Map();
  let isSending = false;
  let lastFailedMessage = null;

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInline(text) {
    let safe = escapeHtml(text);
    safe = safe.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
    safe = safe.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    return safe;
  }

  function splitTableRow(line) {
    let trimmed = line.trim();
    if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
    if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
    return trimmed.split("|").map((cell) => cell.trim());
  }

  function isTableSeparator(line) {
    const trimmed = line.trim();
    if (!trimmed.includes("-")) return false;
    const cells = splitTableRow(trimmed);
    return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
  }

  // Render markdown ringan secara aman (seluruh HTML mentah di-escape lebih dulu).
  function renderSafeMarkdown(text) {
    const lines = String(text).replace(/\r\n/g, "\n").split("\n");
    const htmlParts = [];
    let listType = null; // "ul" | "ol" | null
    let quoteLines = [];

    function closeList() {
      if (listType) {
        htmlParts.push(`</${listType}>`);
        listType = null;
      }
    }

    function flushQuote() {
      if (quoteLines.length > 0) {
        const inner = quoteLines.map((q) => formatInline(q)).join("<br>");
        htmlParts.push(`<blockquote class="md-quote">${inner}</blockquote>`);
        quoteLines = [];
      }
    }

    for (let i = 0; i < lines.length; i += 1) {
      const rawLine = lines[i];
      const line = rawLine.trim();

      // Blockquote (gabungkan baris > yang berurutan)
      const quoteMatch = line.match(/^>\s?(.*)$/);
      if (quoteMatch) {
        closeList();
        quoteLines.push(quoteMatch[1]);
        continue;
      }
      flushQuote();

      // Horizontal rule
      if (/^(---|\*\*\*|___)$/.test(line)) {
        closeList();
        htmlParts.push('<hr class="md-divider">');
        continue;
      }

      // Markdown table (baris header dengan | diikuti baris separator |---|)
      if (
        line.includes("|") &&
        i + 1 < lines.length &&
        lines[i + 1].trim().includes("|") &&
        isTableSeparator(lines[i + 1])
      ) {
        closeList();
        const headers = splitTableRow(line);
        i += 2; // Lewati baris header & separator
        const bodyRows = [];
        while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
          bodyRows.push(splitTableRow(lines[i]));
          i += 1;
        }
        i -= 1; // Sesuaikan dengan increment loop for

        const headHtml = headers.map((h) => `<th>${formatInline(h)}</th>`).join("");
        const bodyHtml = bodyRows
          .map(
            (row) =>
              `<tr>${headers
                .map((_, idx) => `<td>${formatInline(row[idx] || "")}</td>`)
                .join("")}</tr>`
          )
          .join("");
        htmlParts.push(
          `<div class="md-table-wrap"><table class="md-table"><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></div>`
        );
        continue;
      }

      const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
      const bulletMatch = line.match(/^[-*]\s+(.*)$/);
      const numberMatch = line.match(/^\d+\.\s+(.*)$/);

      if (headingMatch) {
        closeList();
        htmlParts.push(`<h3 class="md-heading">${formatInline(headingMatch[1])}</h3>`);
        continue;
      }

      if (bulletMatch) {
        if (listType !== "ul") {
          closeList();
          htmlParts.push("<ul>");
          listType = "ul";
        }
        htmlParts.push(`<li>${formatInline(bulletMatch[1])}</li>`);
        continue;
      }

      if (numberMatch) {
        if (listType !== "ol") {
          closeList();
          htmlParts.push("<ol>");
          listType = "ol";
        }
        htmlParts.push(`<li>${formatInline(numberMatch[1])}</li>`);
        continue;
      }

      closeList();
      if (line) {
        htmlParts.push(`<p>${formatInline(line)}</p>`);
      }
    }

    flushQuote();
    closeList();
    return htmlParts.join("") || `<p>${escapeHtml(text)}</p>`;
  }

  function formatTime(date = new Date()) {
    return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  function showNotice(message, type = "error", retryText = null) {
    if (!message) {
      noticeBanner.hidden = true;
      noticeBanner.innerHTML = "";
      noticeBanner.className = "notice";
      lastFailedMessage = null;
      return;
    }

    noticeBanner.className = type === "warn" ? "notice warn" : "notice";
    noticeBanner.innerHTML = "";

    const textSpan = document.createElement("span");
    textSpan.textContent = message;
    noticeBanner.appendChild(textSpan);

    if (retryText) {
      lastFailedMessage = retryText;
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "notice-retry";
      retryBtn.textContent = "Coba Lagi";
      retryBtn.addEventListener("click", () => {
        if (lastFailedMessage && !isSending) {
          const msg = lastFailedMessage;
          sendMessage(msg, { isRetry: true });
        }
      });
      noticeBanner.appendChild(retryBtn);
    } else {
      lastFailedMessage = null;
    }

    noticeBanner.hidden = false;
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // lanjut ke fallback textarea
      }
    }

    try {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.setAttribute("readonly", "");
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      const ok = document.execCommand("copy");
      temp.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function appendMessage(role, content) {
    if (welcomeStateEl && welcomeStateEl.parentNode) {
      welcomeStateEl.style.display = "none";
    }

    const row = document.createElement("div");
    row.className = `msg-row ${role}`;

    const bubble = document.createElement("div");
    bubble.className = "bubble";

    if (role === "assistant") {
      bubble.innerHTML = renderSafeMarkdown(content);

      const wrap = document.createElement("div");
      wrap.className = "msg-wrap";

      const avatar = document.createElement("img");
      avatar.src = "/assets/img_guestlog_logo.png";
      avatar.alt = "GuestLog AI";
      avatar.className = "msg-avatar";

      const body = document.createElement("div");
      body.className = "msg-body";

      const footer = document.createElement("div");
      footer.className = "msg-footer";

      const time = document.createElement("span");
      time.className = "msg-time";
      time.textContent = `GuestLog AI • ${formatTime()}`;

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "copy-btn";
      copyBtn.textContent = "Salin";
      copyBtn.addEventListener("click", async () => {
        const ok = await copyTextToClipboard(content);
        if (!ok) return;
        copyBtn.textContent = "Tersalin ✓";
        copyBtn.classList.add("copied");
        setTimeout(() => {
          copyBtn.textContent = "Salin";
          copyBtn.classList.remove("copied");
        }, 1800);
      });

      footer.appendChild(time);
      footer.appendChild(copyBtn);
      body.appendChild(bubble);
      body.appendChild(footer);
      wrap.appendChild(avatar);
      wrap.appendChild(body);
      row.appendChild(wrap);
    } else {
      bubble.textContent = content;
      const time = document.createElement("div");
      time.className = "msg-time";
      time.textContent = `Anda • ${formatTime()}`;
      row.appendChild(bubble);
      row.appendChild(time);
    }

    messagesEl.appendChild(row);
    scrollToBottom();
    return row;
  }

  function appendTypingIndicator() {
    if (welcomeStateEl && welcomeStateEl.parentNode) {
      welcomeStateEl.style.display = "none";
    }

    const row = document.createElement("div");
    row.className = "msg-row assistant";
    row.id = "typingIndicator";

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.innerHTML = '<div class="typing-dots" aria-label="Sedang mengetik"><span></span><span></span><span></span></div>';

    row.appendChild(bubble);
    messagesEl.appendChild(row);
    scrollToBottom();
    return row;
  }

  function removeTypingIndicator() {
    const el = document.getElementById("typingIndicator");
    if (el) el.remove();
  }

  function autoResizeTextarea() {
    messageInput.style.height = "auto";
    messageInput.style.height = `${Math.min(messageInput.scrollHeight, 140)}px`;
  }

  function setBusy(busy) {
    isSending = busy;
    sendBtn.disabled = busy;
    messageInput.disabled = busy;
  }

  async function loadStatus() {
    try {
      const res = await fetch("/api/chatbot/status");
      const data = await res.json();

      if (data.available) {
        statusPill.className = "status-pill status-online";
        statusText.textContent = "Asisten aktif";
      } else {
        statusPill.className = "status-pill status-warn";
        statusText.textContent = "Sedang tidak tersedia";
        showNotice(
          "Maaf, asisten sedang tidak tersedia saat ini. Silakan coba beberapa saat lagi.",
          "warn"
        );
      }
    } catch {
      statusPill.className = "status-pill status-warn";
      statusText.textContent = "Sedang tidak tersedia";
    }
  }

  async function loadPublicEvents() {
    try {
      const res = await fetch("/api/public/acara");
      if (!res.ok) return;
      const payload = await res.json();
      const events = Array.isArray(payload.data) ? payload.data : [];

      for (const ev of events) {
        eventsMap.set(String(ev.id), ev);
        const option = document.createElement("option");
        option.value = String(ev.id);
        option.textContent = `${ev.nama_acara} (${ev.tanggal})`;
        acaraSelect.appendChild(option);
      }

      if (events.length === 0) {
        eventSummary.textContent = "Belum ada acara aktif saat ini. Anda tetap bisa bertanya panduan tamu atau meminta bantuan menulis ucapan.";
      }
    } catch {
      eventSummary.textContent = "Daftar acara sedang tidak dapat dimuat saat ini.";
    }
  }

  function updateEventSummary() {
    const selectedId = acaraSelect.value;
    if (!selectedId || !eventsMap.has(selectedId)) {
      eventSummary.textContent =
        "Pilih acara untuk memberi konteks tanggal, lokasi, dan status konfirmasi ke asisten AI.";
      return;
    }

    const ev = eventsMap.get(selectedId);
    const kategori = ev.kategori ? ev.kategori.nama_kategori : "Umum";
    eventSummary.innerHTML =
      `<strong>${escapeHtml(ev.nama_mempelai)}</strong> &bull; ${escapeHtml(kategori)} &bull; ${escapeHtml(ev.tanggal)} ${escapeHtml(ev.waktu)} &bull; ${escapeHtml(ev.lokasi)}`;
  }

  async function sendMessage(rawText, options = {}) {
    const text = String(rawText || "").trim();
    if (!text || isSending) return;

    showNotice("");
    if (!options.isRetry) {
      appendMessage("user", text);
    }
    messageInput.value = "";
    autoResizeTextarea();
    setBusy(true);
    const typingEl = appendTypingIndicator();

    try {
      const body = {
        message: text,
        history: history.slice(-10),
      };
      if (acaraSelect.value) {
        body.acara_id = Number(acaraSelect.value);
      }

      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({}));
      removeTypingIndicator();

      if (!res.ok) {
        const isConfigMissing = res.status === 503;
        showNotice(
          data.message || `Terjadi kesalahan (HTTP ${res.status}).`,
          isConfigMissing ? "warn" : "error",
          isConfigMissing ? null : text
        );
        if (!messageInput.value.trim()) {
          messageInput.value = text;
          autoResizeTextarea();
        }
        return;
      }

      const reply = data.reply || "Maaf, saya tidak menerima balasan dari AI.";
      appendMessage("assistant", reply);

      history.push({ role: "user", content: text });
      history.push({ role: "assistant", content: reply });
      if (history.length > 20) {
        history.splice(0, history.length - 20);
      }
    } catch {
      typingEl.remove();
      showNotice(
        "Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.",
        "error",
        text
      );
      if (!messageInput.value.trim()) {
        messageInput.value = text;
        autoResizeTextarea();
      }
    } finally {
      setBusy(false);
      messageInput.focus();
    }
  }

  function resetChat() {
    history.length = 0;
    showNotice("");
    const rows = messagesEl.querySelectorAll(".msg-row");
    rows.forEach((row) => row.remove());
    if (welcomeStateEl) {
      welcomeStateEl.style.display = "";
    }
    messageInput.focus();
  }

  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage(messageInput.value);
  });

  messageInput.addEventListener("input", autoResizeTextarea);

  messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage(messageInput.value);
    }
  });

  newChatBtn.addEventListener("click", resetChat);
  acaraSelect.addEventListener("change", updateEventSummary);

  if (quickPrompts) {
    quickPrompts.addEventListener("click", (event) => {
      const btn = event.target.closest(".prompt-chip");
      if (!btn) return;
      const prompt = btn.getAttribute("data-prompt");
      if (prompt) sendMessage(prompt);
    });
  }

  loadStatus();
  loadPublicEvents();
})();
