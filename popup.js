let lastRows = [];
let highlighted = false;

function scanPageImages() {
  const perfMap = new Map();
  if (typeof performance !== "undefined" && performance.getEntriesByType) {
    for (const entry of performance.getEntriesByType("resource")) {
      if (entry.initiatorType === "img" || entry.initiatorType === "css") {
        const size = entry.transferSize || entry.encodedBodySize || 0;
        if (size > 0) perfMap.set(entry.name, size);
      }
    }
  }

  const imgs = Array.from(document.querySelectorAll("img")).filter((img) => {
    const rect = img.getBoundingClientRect();
    return rect.width >= 24 && rect.height >= 24;
  });

  return imgs.map((img) => {
    const src = img.currentSrc || img.src || "";
    const alt = (img.getAttribute("alt") || "").trim();
    const cleanUrl = src.split("?")[0].toLowerCase();
    const isModern = /\.(webp|avif|svg)$/.test(cleanUrl) || src.includes("format=webp") || src.includes("f_auto");
    const bytes = perfMap.get(src) || 0;
    const kb = bytes > 0 ? Math.round(bytes / 1024) : 0;
    const natW = img.naturalWidth || 0;
    const natH = img.naturalHeight || 0;
    const renW = Math.round(img.getBoundingClientRect().width);
    const oversized = natW > 0 && renW > 0 && natW > renW * 2.2;

    const issues = [];
    if (!alt) issues.push("missing_alt");
    if (!isModern && !src.startsWith("data:")) issues.push("legacy_format");
    if (kb > 250) issues.push("heavy");
    if (oversized) issues.push("oversized");

    let filename = src;
    try {
      const u = new URL(src);
      filename = u.pathname.split("/").filter(Boolean).pop() || u.hostname;
    } catch {
      filename = src.slice(0, 48);
    }

    return { src, filename, alt, natW, natH, kb, issues };
  });
}

function toggleHighlights(enable) {
  const CLASS_NAME = "puresku-ext-highlight";
  const existingStyle = document.getElementById("puresku-ext-style");
  if (!enable) {
    document.querySelectorAll("." + CLASS_NAME).forEach((el) => el.classList.remove(CLASS_NAME));
    if (existingStyle) existingStyle.remove();
    return;
  }
  if (!existingStyle) {
    const style = document.createElement("style");
    style.id = "puresku-ext-style";
    style.textContent = `.${CLASS_NAME}{outline:3px solid #a32a1e !important;outline-offset:-3px !important;}`;
    document.head.appendChild(style);
  }
  document.querySelectorAll("img").forEach((img) => {
    const rect = img.getBoundingClientRect();
    const alt = (img.getAttribute("alt") || "").trim();
    if (rect.width >= 24 && rect.height >= 24 && !alt) {
      img.classList.add(CLASS_NAME);
    }
  });
}

function render(rows) {
  lastRows = rows;
  const missingAlt = rows.filter((r) => r.issues.includes("missing_alt")).length;
  const legacy = rows.filter((r) => r.issues.includes("legacy_format")).length;
  const heavy = rows.filter((r) => r.issues.includes("heavy")).length;

  document.getElementById("statTotal").textContent = String(rows.length);
  document.getElementById("statAlt").textContent = String(missingAlt);
  document.getElementById("statFormat").textContent = String(legacy);
  document.getElementById("statHeavy").textContent = String(heavy);

  const issuesOnly = rows.filter((r) => r.issues.length > 0);
  const statusEl = document.getElementById("status");
  statusEl.textContent =
    issuesOnly.length === 0
      ? `All ${rows.length} visible images look clean.`
      : `Showing ${Math.min(issuesOnly.length, 40)} of ${issuesOnly.length} images with issues:`;

  const listEl = document.getElementById("list");
  listEl.textContent = "";

  for (const row of issuesOnly.slice(0, 40)) {
    const li = document.createElement("li");
    li.className = "item";

    const img = document.createElement("img");
    img.className = "thumb";
    img.src = row.src;
    img.alt = "";

    const body = document.createElement("div");
    body.className = "item-body";

    const name = document.createElement("div");
    name.className = "item-src";
    name.textContent = row.filename;
    name.title = row.src;

    const meta = document.createElement("div");
    meta.className = "item-meta";
    const parts = [];
    if (row.natW > 0) parts.push(`${row.natW}×${row.natH}px`);
    if (row.kb > 0) parts.push(`${row.kb} KB`);
    meta.textContent = parts.join(" · ") || "Inline / external image";

    const badges = document.createElement("div");
    badges.className = "badges";
    const labels = {
      missing_alt: ["Missing alt", true],
      legacy_format: ["Not WebP", false],
      heavy: ["Heavy >250KB", true],
      oversized: ["Oversized", false],
    };
    for (const key of row.issues) {
      const [text, isWarn] = labels[key] || [key, false];
      const span = document.createElement("span");
      span.className = isWarn ? "badge warn" : "badge";
      span.textContent = text;
      badges.appendChild(span);
    }

    body.appendChild(name);
    body.appendChild(meta);
    body.appendChild(badges);
    li.appendChild(img);
    li.appendChild(body);
    listEl.appendChild(li);
  }
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id || !tab.url || !/^https?:/.test(tab.url)) {
    document.getElementById("status").textContent = "Open any http/https store page to run the audit.";
    return;
  }

  try {
    document.getElementById("pageHost").textContent = new URL(tab.url).hostname;
  } catch {
    // ignore
  }

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: scanPageImages,
  });

  render(Array.isArray(result) ? result : []);

  document.getElementById("btnHighlight").addEventListener("click", async () => {
    highlighted = !highlighted;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: toggleHighlights,
      args: [highlighted],
    });
    document.getElementById("btnHighlight").textContent = highlighted
      ? "Clear highlights"
      : "Highlight missing alt";
  });

  document.getElementById("btnCsv").addEventListener("click", async () => {
    const csv = [
      "filename,url,width,height,size_kb,alt_text,issues",
      ...lastRows.map((r) =>
        [
          r.filename,
          r.src,
          r.natW,
          r.natH,
          r.kb,
          r.alt,
          r.issues.join(";"),
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      ),
    ].join("\n");
    await navigator.clipboard.writeText(csv);
    document.getElementById("btnCsv").textContent = "Copied CSV!";
    setTimeout(() => {
      document.getElementById("btnCsv").textContent = "Copy CSV";
    }, 1500);
  });
}

init().catch(() => {
  document.getElementById("status").textContent = "Could not inspect this page.";
});
