const fileInput = document.getElementById("file-input");
const dropzone = document.getElementById("dropzone");
const previewImg = document.getElementById("preview-img");
const analyzeBtn = document.getElementById("analyze-btn");
const backBtn = document.getElementById("back-btn");
const errorBackBtn = document.getElementById("error-back-btn");
const negotiateBtn = document.getElementById("negotiate-btn");
const negotiateOutput = document.getElementById("negotiate-output");
const copyNegotiateBtn = document.getElementById("copy-negotiate-btn");
const historySection = document.getElementById("history-section");
const historyList = document.getElementById("history-list");

const screens = {
  upload: document.getElementById("upload-screen"),
  loading: document.getElementById("loading-screen"),
  results: document.getElementById("results-screen"),
  error: document.getElementById("error-screen"),
};

let base64Image = null;
let lastAnalysis = null; 

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
}


fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    base64Image = reader.result.split(",")[1];
    previewImg.src = reader.result;
    previewImg.hidden = false;
    analyzeBtn.disabled = false;
  };
  reader.readAsDataURL(file);
});


analyzeBtn.addEventListener("click", async () => {
  if (!base64Image) return;
  showScreen("loading");

  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: base64Image }),
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      showAnalysisError(data?.reason);
      return;
    }

    lastAnalysis = data;
    renderResults(data);
    showScreen("results");
  } catch (err) {
    console.error(err);
    showAnalysisError("network_error");
  }
});

function showAnalysisError(reason) {
  const errorText = document.getElementById("error-text");
  if (reason === "daily_quota_exhausted") {
    errorText.textContent = "We've hit today's AI analysis limit on our free tier. Please check back tomorrow, or contact us to try a live demo.";
  } else if (reason === "overloaded" || reason === "rate_limited") {
    errorText.textContent = "Our AI is getting a lot of requests right now. Please wait a few seconds and try again.";
  } else if (reason === "network_error") {
    errorText.textContent = "We couldn't connect right now. Check your connection and try again.";
  } else {
    errorText.textContent = "We couldn't read that agreement. Try a clearer photo.";
  }
  showScreen("error");
}


function renderResults(data) {
  const ring = document.getElementById("score-ring");
  const verdict = document.getElementById("score-verdict");

  if (data.fairnessScore === null || data.fairnessScore === undefined) {
    document.getElementById("score-value").textContent = "—";
    ring.style.setProperty("--score-pct", "0");
    ring.style.setProperty("--ring-color", "#8E8DAE");
    verdict.textContent = "Couldn't read this clearly";
    verdict.style.color = "#8E8DAE";
  } else {
    const score = data.fairnessScore;
    document.getElementById("score-value").textContent = score;

    let color, label;
    if (score >= 75) {
      color = "#7C5CFF"; label = "Looks fair — minor points to check";
    } else if (score >= 45) {
      color = "#F0B429"; label = "Some risk — review before signing";
    } else {
      color = "#FF6B6B"; label = "High risk — negotiate before signing";
    }
    ring.style.setProperty("--score-pct", String(score));
    ring.style.setProperty("--ring-color", color);
    verdict.textContent = label;
    verdict.style.color = color;

    saveToHistory(score, label);
  }

  const list = document.getElementById("flags-list");
  list.innerHTML = "";

  (data.flags || []).forEach((flag) => {
    const card = document.createElement("div");
    card.className = `flag-card ${flag.level || "INFO"}`;
    const sourceLabel =
      flag.source === "rule-engine" ? "Rule-Verified" :
      flag.source === "ai-review" ? "AI Review" : "";
    const sourceBadge = sourceLabel
      ? `<span class="flag-source flag-source--${flag.source}">${sourceLabel}</span>`
      : "";

    card.innerHTML = `
      <div class="flag-card-top">
        <span class="flag-tag">${flag.level || "INFO"}</span>
        ${sourceBadge}
      </div>
      <p class="flag-title">${escapeHtml(flag.title || "")}</p>
      <p class="flag-explanation">${escapeHtml(flag.explanation || "")}</p>
    `;
    list.appendChild(card);
  });

  negotiateOutput.hidden = true;
  negotiateOutput.textContent = "";
  copyNegotiateBtn.hidden = true;
  copyNegotiateBtn.removeAttribute("data-copied");
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

negotiateBtn.addEventListener("click", async () => {
  if (!lastAnalysis) return;
  negotiateBtn.disabled = true;
  negotiateBtn.textContent = "Drafting…";

  try {
    const res = await fetch("/api/negotiate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ flags: lastAnalysis.flags || [] }),
    });

    if (!res.ok) throw new Error("Server error");

    const data = await res.json();
    negotiateOutput.textContent = data.message || "Couldn't draft a message — try again.";
    negotiateOutput.hidden = false;
    copyNegotiateBtn.hidden = false;
    copyNegotiateBtn.removeAttribute("data-copied");
    copyNegotiateBtn.textContent = "📋 Copy message";
  } catch (err) {
    console.error(err);
    negotiateOutput.textContent = "Couldn't draft a message — try again.";
    negotiateOutput.hidden = false;
    copyNegotiateBtn.hidden = true;
  } finally {
    negotiateBtn.disabled = false;
    negotiateBtn.textContent = "Draft a negotiation message";
  }
});

copyNegotiateBtn.addEventListener("click", async () => {
  const text = negotiateOutput.textContent;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    copyNegotiateBtn.setAttribute("data-copied", "true");
    copyNegotiateBtn.textContent = "✅ Copied";
    setTimeout(() => {
      copyNegotiateBtn.removeAttribute("data-copied");
      copyNegotiateBtn.textContent = "📋 Copy message";
    }, 2000);
  } catch (err) {
    console.error("Clipboard write failed:", err);
    copyNegotiateBtn.textContent = "Couldn't copy — select text manually";
  }
});

function resetToUpload() {
  base64Image = null;
  lastAnalysis = null;
  fileInput.value = "";
  previewImg.hidden = true;
  analyzeBtn.disabled = true;

  // Previously this didn't clear the ring/flags, so a brief stale flash
  // of the last result could appear before new data loaded. Now reset
  // explicitly.
  const ring = document.getElementById("score-ring");
  ring.style.setProperty("--score-pct", "0");
  ring.style.setProperty("--ring-color", "#8E8DAE");
  document.getElementById("score-value").textContent = "--";
  document.getElementById("score-verdict").textContent = "—";
  document.getElementById("flags-list").innerHTML = "";
  negotiateOutput.hidden = true;
  negotiateOutput.textContent = "";
  copyNegotiateBtn.hidden = true;
  copyNegotiateBtn.removeAttribute("data-copied");

  renderHistory();
  showScreen("upload");
}

backBtn.addEventListener("click", resetToUpload);
errorBackBtn.addEventListener("click", resetToUpload);

// --- Local history -----------------------------------------------------
// Lightweight, on-device-only "recent checks" list. There is no backend
// persistence (no DB, no accounts) — this is intentionally just
// localStorage, scoped to this browser. It does not let a user "come
// back to their results" across devices, but it does mean a returning
// visitor on the same device/browser sees their past checks instead of
// a blank slate every time.

const HISTORY_KEY = "rentrakshak_history";
const MAX_HISTORY_ITEMS = 5;

function saveToHistory(score, label) {
  let history = [];
  try {
    history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    history = [];
  }
  history.unshift({ score, label, timestamp: Date.now() });
  history = history.slice(0, MAX_HISTORY_ITEMS);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch (err) {
    console.warn("Could not save to local history:", err);
  }
}

function formatRelativeDate(timestamp) {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
}

function renderHistory() {
  let history = [];
  try {
    history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    history = [];
  }

  if (history.length === 0) {
    historySection.hidden = true;
    return;
  }

  historySection.hidden = false;
  historyList.innerHTML = "";

  history.forEach((entry) => {
    const item = document.createElement("div");
    item.className = "history-item";

    let color = "#7C5CFF";
    if (entry.score < 45) color = "#FF6B6B";
    else if (entry.score < 75) color = "#F0B429";

    item.innerHTML = `
      <span class="history-item-score" style="color: ${color}">${entry.score}/100</span>
      <span class="history-item-label">${escapeHtml(entry.label)}</span>
      <span class="history-item-date">${formatRelativeDate(entry.timestamp)}</span>
    `;
    historyList.appendChild(item);
  });
}

// Render any existing history on first load.
renderHistory();