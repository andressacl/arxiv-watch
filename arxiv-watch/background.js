// background.js — service worker (Manifest V3)
// Consults arXiv API, detect new papers and notify about them.

const ALARM_NAME = "arxiv-watch-check";
const ARXIV_API = "https://export.arxiv.org/api/query";

const DEFAULT_SETTINGS = {
  keywords: [],            // ex.: ["diffusion models", "cosmic rays"]
  categories: [],          // ex.: ["cs.CL", "cs.LG"]  (optional)
  intervalMinutes: 1440,   // query frequency (default: 24 hours)
  maxResults: 25,          // results per query
  matchMode: "any"         // "any" = OR between keywords, "all" = AND
};

// ---------- Storage utilities ----------

async function getSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

async function getSeenIds() {
  const { seenIds } = await chrome.storage.local.get("seenIds");
  return new Set(seenIds || []);
}

async function saveSeenIds(idSet) {
  // Mantém só os últimos 500 IDs para não crescer indefinidamente
  const arr = Array.from(idSet).slice(-500);
  await chrome.storage.local.set({ seenIds: arr });
}

async function saveMatches(newMatches) {
  const { matches } = await chrome.storage.local.get("matches");
  const merged = [...newMatches, ...(matches || [])].slice(0, 100);
  await chrome.storage.local.set({ matches: merged });
}

async function setLastCheck() {
  await chrome.storage.local.set({ lastCheck: Date.now() });
}

// ---------- Construção da query arXiv ----------

function buildSearchQuery(settings) {
  const { keywords, categories, matchMode } = settings;
  if (!keywords || keywords.length === 0) return null;

  const joiner = matchMode === "all" ? " AND " : " OR ";
  const kwPart = keywords
    .map((k) => `all:"${k.trim()}"`)
    .join(joiner);

  let query = keywords.length > 1 ? `(${kwPart})` : kwPart;

  if (categories && categories.length > 0) {
    const catPart = categories.map((c) => `cat:${c.trim()}`).join(" OR ");
    query = `${query} AND (${catPart})`;
  }

  return query;
}

// ---------- Parser simples do Atom feed do arXiv ----------
// Service workers de MV3 não têm DOMParser, então extraímos os campos
// com regex, aproveitando que o feed do arXiv tem estrutura fixa.

function parseAtomEntries(xmlText) {
  const entries = [];
  const entryBlocks = xmlText.split("<entry>").slice(1);

  for (const block of entryBlocks) {
    const raw = block.split("</entry>")[0];

    const id = extractTag(raw, "id");
    const title = cleanText(extractTag(raw, "title"));
    const summary = cleanText(extractTag(raw, "summary"));
    const published = extractTag(raw, "published");

    const authorMatches = [...raw.matchAll(/<name>([\s\S]*?)<\/name>/g)];
    const authors = authorMatches.map((m) => cleanText(m[1]));

    const linkMatch = raw.match(/<link[^>]*title="pdf"[^>]*href="([^"]+)"/);
    const pdfUrl = linkMatch ? linkMatch[1] : id;

    if (id) {
      entries.push({
        id: id.trim(),
        title,
        summary,
        published,
        authors,
        url: id.trim(),
        pdfUrl,
      });
    }
  }
  return entries;
}

function extractTag(text, tag) {
  const match = text.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`));
  return match ? match[1] : "";
}

function cleanText(str) {
  return str.replace(/\s+/g, " ").trim();
}

// ---------- Checagem principal ----------

async function checkPapers() {
  const settings = await getSettings();
  const query = buildSearchQuery(settings);

  if (!query) {
    await setLastCheck();
    return { ok: false, reason: "no-keywords" };
  }

  const url =
    `${ARXIV_API}?search_query=${encodeURIComponent(query)}` +
    `&sortBy=submittedDate&sortOrder=descending&max_results=${settings.maxResults}`;

  let xmlText;
  try {
    const res = await fetch(url);
    xmlText = await res.text();
  } catch (err) {
    console.error("arXiv Watch: falha ao buscar feed", err);
    await setLastCheck();
    return { ok: false, reason: "fetch-error" };
  }

  const entries = parseAtomEntries(xmlText);
  const seenIds = await getSeenIds();
  const fresh = entries.filter((e) => !seenIds.has(e.id));

  if (fresh.length > 0) {
    fresh.forEach((e) => seenIds.add(e.id));
    await saveSeenIds(seenIds);
    await saveMatches(fresh);
    await notifyNewPapers(fresh);
  }

  await setLastCheck();
  return { ok: true, newCount: fresh.length };
}

async function notifyNewPapers(papers) {
  // Uma notificação por paper novo (limitado a 5 por checagem para não floodar)
  const toNotify = papers.slice(0, 5);

  for (const paper of toNotify) {
    const notifId = `arxiv-${paper.id}`;
    chrome.notifications.create(notifId, {
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: paper.title || "Novo paper no arXiv",
      message: paper.authors.slice(0, 3).join(", ") || "Ver detalhes",
      contextMessage: "arXiv Watch",
      priority: 1,
    });
  }

  if (papers.length > 5) {
    chrome.notifications.create("arxiv-more", {
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: `+${papers.length - 5} papers novos`,
      message: "Abra o popup da extensão para ver todos.",
      priority: 0,
    });
  }
}

// Clique na notificação abre o paper correspondente
chrome.notifications.onClicked.addListener(async (notifId) => {
  if (!notifId.startsWith("arxiv-") || notifId === "arxiv-more") return;
  const id = notifId.replace("arxiv-", "");
  const { matches } = await chrome.storage.local.get("matches");
  const paper = (matches || []).find((m) => m.id.includes(id));
  if (paper) {
    chrome.tabs.create({ url: paper.url });
  }
  chrome.notifications.clear(notifId);
});

// ---------- Agendamento ----------

async function scheduleAlarm() {
  const settings = await getSettings();
  await chrome.alarms.clear(ALARM_NAME);
  chrome.alarms.create(ALARM_NAME, {
    periodInMinutes: Math.max(1, settings.intervalMinutes),
    delayInMinutes: 1,
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  await scheduleAlarm();
  await checkPapers();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    checkPapers();
  }
});

// Mensagens vindas do popup/options (checar agora, reagendar após salvar settings)
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "check-now") {
    checkPapers().then(sendResponse);
    return true; // resposta assíncrona
  }
  if (msg.type === "settings-updated") {
    scheduleAlarm().then(() => sendResponse({ ok: true }));
    return true;
  }
});
