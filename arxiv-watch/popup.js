function timeAgo(ts) {
  if (!ts) return "";
  const diffMin = Math.round((Date.now() - ts) / 60000);
  if (diffMin < 1) return "agora mesmo";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `há ${diffH} h`;
  return `há ${Math.round(diffH / 24)} d`;
}

// (ex.: "2026-07-15T18:32:00Z" → "2026-07-15")
function dateKey(publishedStr) {
  if (!publishedStr) return "sem-data";
  return publishedStr.slice(0, 10);
}

function formatDateHeader(key) {
  if (key === "sem-data") return "Data desconhecida";
  const today = new Date();
  const todayKey = today.toISOString().slice(0, 10);
  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayKey = yesterday.toISOString().slice(0, 10);

  if (key === todayKey) return "Hoje";
  if (key === yesterdayKey) return "Ontem";

  const d = new Date(`${key}T00:00:00Z`);
  return d.toLocaleDateString("pt-BR", {
    weekday: "long", day: "numeric", month: "long",
    year: d.getUTCFullYear() === today.getUTCFullYear() ? undefined : "numeric",
    timeZone: "UTC",
  });
}

function groupByDate(matches) {
  const groups = new Map();
  for (const paper of matches) {
    const key = dateKey(paper.published);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(paper);
  }
  return [...groups.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

async function render() {
  const { matches, settings, lastCheck } = await chrome.storage.local.get([
    "matches",
    "settings",
    "lastCheck",
  ]);

  const list = document.getElementById("list");
  const empty = document.getElementById("empty");
  const noKeywords = document.getElementById("no-keywords");
  list.innerHTML = "";

  const hasKeywords = settings && settings.keywords && settings.keywords.length > 0;

  if (!hasKeywords) {
    noKeywords.hidden = false;
    empty.hidden = true;
  } else if (!matches || matches.length === 0) {
    noKeywords.hidden = true;
    empty.hidden = false;
  } else {
    noKeywords.hidden = true;
    empty.hidden = true;

    const groups = groupByDate(matches);
    for (const [key, papers] of groups) {
      const header = document.createElement("li");
      header.className = "date-header";
      header.textContent = formatDateHeader(key);
      list.appendChild(header);
    
    
      papers.forEach((paper) => {
        const li = document.createElement("li");
        li.className = "paper-item"; 
        const title = document.createElement("div");
        title.className = "paper-title";
        title.textContent = paper.title;
        const meta = document.createElement("div");
        meta.className = "paper-meta";
        meta.textContent = paper.authors.slice(0, 3).join(", ");
        li.appendChild(title);
        li.appendChild(meta);
        li.addEventListener("click", () => chrome.tabs.create({ url: paper.url }));
        list.appendChild(li);
      })};
  }

  document.getElementById("last-check").textContent = lastCheck
    ? `Última checagem: ${timeAgo(lastCheck)}`
    : "Ainda não checado";
}

document.getElementById("check-now").addEventListener("click", (e) => {
  e.target.classList.add("spinning");
  chrome.runtime.sendMessage({ type: "check-now" }, () => {
    e.target.classList.remove("spinning");
    render();
  });
});

document.getElementById("open-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});
document.getElementById("open-options-2").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

render();
