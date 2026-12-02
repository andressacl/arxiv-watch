const DEFAULT_SETTINGS = {
  keywords: [],
  categories: [],
  intervalMinutes: 60,
  maxResults: 25,
  matchMode: "any",
};

let state = { ...DEFAULT_SETTINGS };

function renderChips(containerId, items, onRemove) {
  const el = document.getElementById(containerId);
  el.innerHTML = "";
  items.forEach((item, idx) => {
    const chip = document.createElement("div");
    chip.className = "chip";
    chip.innerHTML = `<span>${escapeHtml(item)}</span>`;
    const btn = document.createElement("button");
    btn.textContent = "×";
    btn.title = "Remover";
    btn.addEventListener("click", () => onRemove(idx));
    chip.appendChild(btn);
    el.appendChild(chip);
  });
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

function renderAll() {
  renderChips("keyword-chips", state.keywords, (idx) => {
    state.keywords.splice(idx, 1);
    renderAll();
  });
  renderChips("category-chips", state.categories, (idx) => {
    state.categories.splice(idx, 1);
    renderAll();
  });
  document.getElementById("interval").value = String(state.intervalMinutes);
  document.getElementById("maxResults").value = String(state.maxResults);
  document.querySelector(
    `input[name="matchMode"][value="${state.matchMode}"]`
  ).checked = true;
}

async function load() {
  const { settings } = await chrome.storage.local.get("settings");
  state = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  renderAll();
}

document.getElementById("add-keyword").addEventListener("click", () => {
  const input = document.getElementById("keyword-input");
  const value = input.value.trim();
  if (value && !state.keywords.includes(value)) {
    state.keywords.push(value);
    input.value = "";
    renderAll();
  }
});

document.getElementById("keyword-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    document.getElementById("add-keyword").click();
  }
});

document.getElementById("add-category").addEventListener("click", () => {
  const input = document.getElementById("category-input");
  const value = input.value.trim();
  if (value && !state.categories.includes(value)) {
    state.categories.push(value);
    input.value = "";
    renderAll();
  }
});

document.getElementById("category-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    document.getElementById("add-category").click();
  }
});

document.getElementById("save").addEventListener("click", async () => {
  state.intervalMinutes = parseInt(document.getElementById("interval").value, 10);
  state.maxResults = parseInt(document.getElementById("maxResults").value, 10);
  state.matchMode = document.querySelector(
    'input[name="matchMode"]:checked'
  ).value;

  await chrome.storage.local.set({ settings: state });
  chrome.runtime.sendMessage({ type: "settings-updated" });

  const status = document.getElementById("status");
  status.textContent = "Salvo — a extensão vai checar novos papers a partir de agora.";
  status.classList.add("ok");
  setTimeout(() => {
    status.textContent = "";
    status.classList.remove("ok");
  }, 4000);
});

load();
