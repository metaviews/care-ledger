// care-ledger — single-page client
// vanilla js, no framework. keeps the artifact small.

const API = "/api";
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// ---------- state ----------
let state = {
  view: "ledger",
  entries: [],
  lore: [],
};

// ---------- helpers ----------
function formatTime(unixMs) {
  const d = new Date(unixMs);
  const now = new Date();
  const diffH = (now - d) / 36e5;
  if (diffH < 1) {
    const m = Math.max(1, Math.round(diffH * 60));
    return `${m}m ago`;
  }
  if (diffH < 24) return `${Math.round(diffH)}h ago`;
  if (diffH < 24 * 7) return `${Math.round(diffH / 24)}d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function slugifyName(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

// ---------- rendering ----------
function renderLedger() {
  const list = $("#ledger");
  const empty = $("#ledger-empty");
  list.innerHTML = "";
  if (!state.entries.length) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  for (const e of state.entries) {
    const li = document.createElement("li");
    li.className = "entry";
    li.innerHTML = `
      <div class="entry-meta">
        <span class="entry-name">${escapeHtml(e.chosen_name)}</span>
        <span class="entry-time">${formatTime(e.created_at)}</span>
      </div>
      <p class="entry-act">${escapeHtml(e.act)}</p>
    `;
    list.appendChild(li);
  }
}

function renderLore() {
  const grid = $("#lore-grid");
  const empty = $("#lore-empty");
  grid.innerHTML = "";
  if (!state.lore.length) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  for (const l of state.lore) {
    const card = document.createElement("article");
    card.className = "lore-card";
    card.innerHTML = `
      <span class="entry-name">${escapeHtml(l.chosen_name)}</span>
      <p class="lore-text">${escapeHtml(l.current_text)}</p>
    `;
    grid.appendChild(card);
  }
}

// ---------- views ----------
function setView(view) {
  state.view = view;
  $$(".view-tab").forEach((tab) => {
    const isActive = tab.dataset.view === view;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });
  $$(".view").forEach((v) => {
    const isVisible = v.dataset.view === view;
    v.classList.toggle("is-visible", isVisible);
    v.hidden = !isVisible;
  });
}

// ---------- api ----------
async function loadLedger() {
  try {
    const res = await fetch(`${API}/entries`);
    if (!res.ok) throw new Error(`ledger fetch failed (${res.status})`);
    const data = await res.json();
    state.entries = data.entries || [];
    renderLedger();
  } catch (err) {
    console.error(err);
  }
}

async function loadLore() {
  try {
    const res = await fetch(`${API}/lore`);
    if (!res.ok) throw new Error(`lore fetch failed (${res.status})`);
    const data = await res.json();
    state.lore = data.lore || [];
    renderLore();
  } catch (err) {
    console.error(err);
  }
}

async function submitEntry({ chosen_name, act }) {
  const res = await fetch(`${API}/entries`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chosen_name, act }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `submit failed (${res.status})`);
  }
  return data;
}

// ---------- dialog ----------
function openDialog() {
  const dlg = $("#contribute-dialog");
  const status = $("#form-status");
  status.textContent = "";
  status.classList.remove("is-error");
  $("#contribute-form").reset();
  if (typeof dlg.showModal === "function") {
    dlg.showModal();
  } else {
    dlg.setAttribute("open", "");
  }
  setTimeout(() => $("#chosen-name").focus(), 50);
}

function closeDialog() {
  const dlg = $("#contribute-dialog");
  if (typeof dlg.close === "function") dlg.close();
  else dlg.removeAttribute("open");
}

async function onSubmit(ev) {
  ev.preventDefault();
  const form = ev.currentTarget;
  const submit = $("#dialog-submit");
  const status = $("#form-status");
  const chosen_name = form.chosen_name.value.trim();
  const act = form.act.value.trim();
  if (!chosen_name || !act) return;
  submit.disabled = true;
  status.textContent = "adding to ledger…";
  status.classList.remove("is-error");
  try {
    const result = await submitEntry({ chosen_name, act });
    status.textContent = result.lore_generated
      ? "added. your lore has begun."
      : "added to ledger.";
    await loadLedger();
    if (result.lore_generated || state.entries.length >= 2) {
      await loadLore();
    }
    setTimeout(closeDialog, 1400);
  } catch (err) {
    status.textContent = err.message || "couldn't add that. try again.";
    status.classList.add("is-error");
  } finally {
    submit.disabled = false;
  }
}

// ---------- init ----------
function init() {
  $$(".view-tab").forEach((tab) => {
    tab.addEventListener("click", () => setView(tab.dataset.view));
  });
  $("#contribute-fab").addEventListener("click", openDialog);
  $("#dialog-cancel").addEventListener("click", closeDialog);
  $("#contribute-form").addEventListener("submit", onSubmit);
  $("#contribute-dialog").addEventListener("click", (e) => {
    // close when clicking the backdrop
    const rect = e.target.getBoundingClientRect();
    if (
      e.target === e.currentTarget &&
      (e.clientX < rect.left || e.clientX > rect.right ||
       e.clientY < rect.top || e.clientY > rect.bottom)
    ) {
      closeDialog();
    }
  });
  loadLedger();
  loadLore();
}

init();