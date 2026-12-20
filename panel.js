const $ = (id) => document.getElementById(id);
const palette = [
  "#b79aff",
  "#83bfff",
  "#70d7bd",
  "#f6b477",
  "#fa97b5",
  "#d0da79",
];
const paths = {
  settings: "M3 7h6m4 0h8M3 17h10m4 0h4M9 4v6h4V4zM13 14v6h4v-6z",
  glass: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  fold: "M7 3l5 5 5-5M7 21l5-5 5 5",
  add: "M5 12h14M12 5v14",
  done: "M6 6l12 12M6 18L18 6",
  library: "M5 4h14v17l-7-5-7 5z",
  arrow: "M9 6l6 6-6 6",
  folder: "M2 6q0-2 2-2h6l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z",
  star: "M12 2l3 6.5 7 1-5 5L18 22l-6-3.5L6 22l1-7.5-5-5 7-1z",
  globe: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18",
};
function icon(k) {
  const ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg"),
    p = document.createElementNS(ns, "path");
  for (const [name, v] of Object.entries({
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.7",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  }))
    svg.setAttribute(name, v);
  p.setAttribute("d", paths[k]);
  svg.append(p);
  return svg;
}
function el(tag, cls = "", txt = "") {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = txt;
  return n;
}
function button(title, k, fn, cls = "") {
  const b = el("button", cls);
  b.type = "button";
  b.title = title;
  b.setAttribute("aria-label", title);
  if (k) b.append(icon(k));
  b.onclick = fn;
  return b;
}
const badges = {
  "github.com": ["GH", "#303540"],
  "x.com": ["𝕏", "#151516"],
  "awsapps.com": ["aws", "#a94e04"],
  "console.cloud.google.com": ["GC", "#2665c4"],
  "teams.cloud.microsoft": ["T", "#5751bd"],
  "notion.com": ["N", "#262629"],
  "newrelic.com": ["NR", "#017d67"],
  "chatgpt.com": ["GPT", "#137a68"],
  "gemini.google.com": ["✦", "#6156c6"],
  "claude.ai": ["✳", "#ba5434"],
  "youtube.com": ["▶", "#d32031"],
  "outlook.office365.com": ["O", "#1465ba"],
};
function monogram(n) {
  const host = new URL(n.url).hostname.replace(/^www\./, "");
  const known = Object.keys(badges).find(
    (k) => host === k || host.endsWith("." + k),
  );
  const [label, bg] = badges[known] || [
    host.slice(0, 2).toUpperCase(),
    "hsl(" +
      Array.from(host).reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 0) +
      " 46% 39%)",
  ];
  const mark = el("b", "mono", label);
  mark.style.background = bg;
  return mark;
}
function favicon(url) {
  return chrome.runtime.getURL(
    "/_favicon/?pageUrl=" + encodeURIComponent(url) + "&size=32",
  );
}
function pixels(img) {
  const canvas = el("canvas");
  canvas.width = canvas.height = 16;
  canvas.getContext("2d").drawImage(img, 0, 0, 16, 16);
  return canvas.toDataURL();
}
const blank = new Image();
blank.src = favicon("https://missing.invalid/");
const placeholder = blank
  .decode()
  .then(() => pixels(blank))
  .catch(() => null);
function logo(n) {
  if (!/^https?:/i.test(n.url)) return icon("globe");
  const img = el("img");
  img.alt = "";
  img.draggable = false;
  img.loading = "lazy";
  const fallback = () => img.replaceWith(monogram(n));
  img.onerror = fallback;
  img.onload = async () => {
    const empty = await placeholder;
    if (empty && pixels(img) === empty) fallback();
  };
  img.src = chrome.runtime.getURL(
    "/_favicon/?size=32&pageUrl=" + encodeURIComponent(n.url),
  );
  return img;
}
function connectPanel() {
  const port = chrome.runtime.connect({ name: "panel:" + win });
  port.onDisconnect.addListener(() => {
    if (chrome.runtime.id) setTimeout(connectPanel, 250);
  });
}
const prefs = {
  mode: "auto",
  size: 14,
  density: 39,
  cols: 4,
  reuse: true,
  labels: true,
  colors: {},
  names: {},
  localPins: {},
  alwaysSearch: false,
  hidePinned: true,
  hideBookmarks: true,
  pins: {},
  order: {},
  expanded: {},
  ...(await chrome.storage.local.get("prefs")).prefs,
};
const win = (await chrome.windows.getCurrent()).id;
let index,
  spaces,
  current,
  tabs = [],
  drag,
  serial = 0;
const save = () => chrome.storage.local.set({ prefs });
const norm = (s) => s.normalize("NFKC").toLowerCase().trim();
const title = (n) => n.title || n.url || "ブックマーク";
const pins = () => prefs.pins[current.id];
const color = (s) =>
  prefs.colors[s.id] || palette[spaces.indexOf(s) % palette.length];
function ordered(folder) {
  const order = prefs.order[folder.id];
  if (!order) return folder.children;
  const map = new Map(folder.children.map((n) => [n.id, n]));
  return [...new Set([...order, ...map.keys()])]
    .map((id) => map.get(id))
    .filter(Boolean);
}
function loadSpaces(tree) {
  index = new Map();
  $("root").replaceChildren();
  function visit(n, path) {
    index.set(n.id, n);
    if (!n.children) return;
    const label = path ? path + " / " + title(n) : title(n);
    $("root").add(new Option(label, n.id));
    n.children.forEach((child) => visit(child, n.id === "0" ? "" : label));
  }
  visit(tree, "");
  const root =
    index.get(prefs.root) ||
    [...index.values()].find((n) => n.children && n.title === "Arc") ||
    tree;
  prefs.root = root.id;
  $("root").value = root.id;
  spaces = root.children.filter((n) => n.children);
  if (!spaces.length || root.children.some((n) => n.url)) spaces.unshift(root);

  current = spaces.find((n) => n.id === prefs.space) || spaces[0];
  // Seed only links shared at the start of every exported Favorites list.
  if (root.title === "Arc" && spaces.length > 1) {
    const lists = spaces.map(
      (s) => s.children.find((f) => f.title === "Favorites")?.children || [],
    );
    let i = 0;
    while (
      i < 12 &&
      lists[0][i]?.url &&
      lists.every((a) => a[i]?.url === lists[0][i].url)
    )
      i++;
    spaces.forEach(
      (s, j) => (prefs.pins[s.id] ??= lists[j].slice(0, i).map((n) => n.id)),
    );
  }
}
function switchTo(s) {
  current = s;
  prefs.space = s.id;
  resetSearch();
  closeSpaces();
  prefs.pins[s.id] ??= [];
  save();
  render();
  document.querySelector("main").scrollTop = 0;
}
function appearance() {
  $("tiles").classList.toggle("labels", prefs.labels);
  const css = document.documentElement.style;
  css.colorScheme = prefs.mode === "auto" ? "light dark" : prefs.mode;
  for (const [k, v] of Object.entries({
    accent: color(current),
    size: prefs.size + "px",
    row: prefs.density + "px",
    cols: prefs.cols,
  }))
    css.setProperty("--" + k, v);
  $("colors").replaceChildren(
    ...palette.map((v, i) => {
      const b = button(
        ["ラベンダー", "空色", "ミント", "杏色", "ローズ", "ライム"][i],
        null,
        () => {
          prefs.colors[current.id] = v;
          save();
          render();
        },
      );
      b.style.background = v;
      b.classList.toggle("selected", v === color(current));
      return b;
    }),
  );
}
let sources = {};
const sourceKey = (id) => "source:" + id;
function originOf(t) {
  const id = sources[sourceKey(t.id)];
  return id && pinNode(id)?.url;
}
function findOpen(list, n) {
  const bound = list.filter((t) => sources[sourceKey(t.id)] === n.id);
  return (
    bound.find((t) => t.active) ||
    bound[0] ||
    list.find((t) => t.active && t.url === n.url) ||
    list.find((t) => t.url === n.url)
  );
}
async function bind(t, n) {
  if (!n.id) return;
  await chrome.runtime.sendMessage({
    type: "bind",
    id: t.id,
    source: n.id,
    url: n.url,
  });
  await refresh();
}
let activeEntry, ancestors;
function selectActive() {
  activeEntry = null;
  ancestors = new Set();
  const t = tabs.find((t) => t.active);
  if (!t) return;
  const source = sources[sourceKey(t.id)];
  const matches = [];
  function walk(folder) {
    for (const n of folder.children) {
      if (n.children) walk(n);
      else if (n.id === source || n.url === t.url) matches.push(n);
    }
  }
  walk(current);
  activeEntry =
    matches.find((n) => n.id === source) ||
    (matches.length === 1 ? matches[0] : null);
  for (
    let p = activeEntry?.parentId;
    p && p !== current.id;
    p = index.get(p)?.parentId
  )
    ancestors.add(p);
}
// Only for display, never reuse a different account or document by heuristic.
function service(raw, tab) {
  if (!raw?.startsWith("https://")) return;
  const u = new URL(raw),
    host = u.hostname;
  if (host === "outlook.office365.com" && u.pathname.startsWith("/mail/"))
    return "mail";
  if (
    host === "console.cloud.google.com" &&
    (!tab || u.pathname === "/welcome")
  )
    return "gcp";
  if (host === "app.sendgrid.com" && u.pathname === "/") return "sendgrid";
  if (host === "app.terraform.io" && (!tab || u.pathname.startsWith("/login")))
    return "terraform";
  if (host.endsWith(".awsapps.com") && u.pathname.startsWith("/start"))
    return "aws";
  if (!tab) return;
  if (host.endsWith(".signin.aws") && u.pathname.startsWith("/platform"))
    return "aws";
  if (host === "login.twilio.com" && /sendgrid/i.test(tab.title))
    return "sendgrid";
  if (
    host === "accounts.google.com" &&
    /console\.cloud\.google\.com/i.test(raw)
  )
    return "gcp";
}
async function openLink(n, e) {
  const fresh = e?.metaKey || e?.ctrlKey;
  if (!fresh && prefs.reuse) {
    const found = findOpen(await chrome.tabs.query({ windowId: win }), n);
    if (found) {
      await chrome.tabs.update(found.id, { active: true });
      await bind(found, n);
      return;
    }
  }
  if (
    !/^(https?|file|chrome):/i.test(n.url) ||
    /^chrome:\/\/(restart|quit|crash|kill|hang)/i.test(n.url)
  ) {
    $("status").textContent =
      "この種類のリンクはブックマーク マネージャで確認してください。";
    return;
  }
  const created = await chrome.tabs.create({
    windowId: win,
    url: n.url,
    active: !fresh,
  });
  await bind(created, n);
}
function reorder(node, id, key, ids, commit) {
  node.draggable = true;
  node.ondragstart = (e) => {
    e.stopPropagation();
    drag = { id, key };
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };
  node.ondragend = () => {
    drag = null;
    document
      .querySelectorAll(".mark")
      .forEach((n) => n.classList.remove("mark"));
  };
  node.ondragover = (e) => {
    if (drag?.key === key) {
      e.preventDefault();
      node.classList.add("mark");
    }
  };
  node.ondragleave = () => node.classList.remove("mark");
  node.ondrop = (e) => {
    e.preventDefault();
    node.classList.remove("mark");
    if (drag?.key !== key || drag.id === id) return;
    const list = ids(),
      from = list.indexOf(drag.id),
      to = list.indexOf(id);
    if (from < 0 || to < 0) return;
    list.splice(from, 1);
    list.splice(to, 0, drag.id);
    drag = null;
    commit(list);
    save();
    render();
  };
}
const pinNode = (id) => prefs.localPins[id] || index.get(id);
const pinFor = (url) => pins().find((id) => pinNode(id)?.url === url);
let moving, highlight, expandTimer, toastTimer;
function notify(text) {
  const status = $("status");
  status.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (status.textContent = ""), 2600);
}
function highlightTarget(target) {
  if (target === highlight) return;
  clearTimeout(expandTimer);
  highlight?.classList.remove("drop");
  highlight = target;
  target?.classList.add("drop");
  const folder = target?.querySelector(".folder:not(.open)");
  if (!folder) return;
  expandTimer = setTimeout(() => {
    if (!moving || !folder.isConnected) return;
    const n = index.get(folder.id.slice(1));
    if (!n?.children) return;
    prefs.expanded[n.id] = true;
    folder.classList.add("open");
    folder.setAttribute("aria-expanded", "true");
    folder.onclick = () => {
      prefs.expanded[n.id] = false;
      save();
      render();
    };
    const sub = el("div", "children");
    target.after(sub);
    draw(n, sub);
    save();
  }, 600);
}
function finishDrag() {
  moving = null;
  highlightTarget(null);
  document.body.classList.remove("dragging");
}
function draggableTab(row, t) {
  if (!/^(https?|file|chrome):/i.test(t.url)) return;
  row.draggable = true;
  row.ondragstart = (e) => {
    moving = { url: t.url, title: title(t) };
    e.dataTransfer.setData("text/plain", "Sidebar");
    e.dataTransfer.effectAllowed = "copy";
    document.body.classList.add("dragging");
  };
  row.ondragend = () => {
    if (moving) {
      finishDrag();
      render();
    }
  };
}
function destination(e) {
  const tiles = e.target.closest("#tiles");
  if (tiles) return tiles;
  const row = e.target.closest("#tree .item");
  return row?.querySelector(".folder") ? row : null;
}
document.addEventListener(
  "dragover",
  (e) => {
    if (!moving) return;
    const target = destination(e);
    highlightTarget(target);
    if (!target) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
  },
  true,
);
document.addEventListener(
  "drop",
  async (e) => {
    if (!moving) return;
    e.preventDefault();
    e.stopPropagation();
    const target = destination(e),
      tab = moving;
    finishDrag();
    if (!target) return;
    if (target === $("tiles")) {
      if (pinFor(tab.url)) return notify("すでに固定しています");
      const id = "local-" + crypto.randomUUID();
      prefs.localPins[id] = { ...tab, id };
      const at = pins().indexOf(e.target.closest(".tile")?.dataset.pin);
      pins().splice(at < 0 ? pins().length : at, 0, id);
      save();
      render();
      notify("このスペースに固定しました");
      return;
    }
    const parentId = target.querySelector(".folder").id.slice(1);
    try {
      const children = await chrome.bookmarks.getChildren(parentId);
      if (children.some((n) => n.url === tab.url))
        return notify("このフォルダに保存済みです");
      await chrome.bookmarks.create({ parentId, ...tab });
      notify("「" + title(index.get(parentId)) + "」に保存しました");
    } catch {
      notify("このフォルダには保存できませんでした");
    }
  },
  true,
);

function togglePin(n) {
  const list = pins(),
    i = list.indexOf(pinFor(n.url));
  if (i < 0) list.push(n.id);
  else {
    const [id] = list.splice(i, 1);
    if (prefs.localPins[id]) delete prefs.names["pin:" + current.id + ":" + id];
    delete prefs.localPins[id];
  }
  save();
  render();
}
const shortNames = {
  "github.com": "GitHub",
  "x.com": "X",
  "awsapps.com": "AWS",
  "console.cloud.google.com": "GCP",
  "teams.cloud.microsoft": "Teams",
  "notion.com": "Notion",
  "newrelic.com": "New Relic",
  "chatgpt.com": "ChatGPT",
  "gemini.google.com": "Gemini",
  "claude.ai": "Claude",
  "youtube.com": "YouTube",
  "outlook.office365.com": "Outlook",
};
function cleanTitle(n) {
  return title(n).replace(/^\s*(?:\(\d+\+?\)|（\d+\+?）)\s*/, "") || title(n);
}
function aliasKey(n, tile) {
  return tile ? "pin:" + current.id + ":" + n.id : "bookmark:" + n.id;
}
function displayName(n, tile = false) {
  const value = prefs.names[aliasKey(n, tile)];
  if (value !== undefined) return value || cleanTitle(n);
  if (tile && !n.id.startsWith("local-")) {
    const host = new URL(n.url).hostname;
    const domain = Object.keys(shortNames).find(
      (d) => host === d || host.endsWith("." + d),
    );
    if (
      domain &&
      pins().filter((id) => {
        const other = pinNode(id);
        if (!other) return false;
        const h = new URL(other.url).hostname;
        return h === domain || h.endsWith("." + domain);
      }).length === 1
    )
      return shortNames[domain];
  }
  return cleanTitle(n);
}
let pendingOpen;
function editName(n, tile) {
  clearTimeout(pendingOpen);
  const key = aliasKey(n, tile);
  const field = $("alias");
  $("editTitle").textContent = tile
    ? "Favorites の表示名"
    : "ブックマークの表示名";
  $("original").textContent = "保存時の名前　" + title(n);
  field.value = displayName(n, tile);
  $("unpin").hidden = !tile;
  $("unpin").onclick = () => {
    $("rename").close();
    togglePin(n);
  };
  function apply(value) {
    if (value || tile) prefs.names[key] = value;
    else delete prefs.names[key];
    $("rename").close();
    save();
    render();
  }
  $("restore").onclick = () => apply("");
  $("editForm").onsubmit = (e) => {
    e.preventDefault();
    apply(field.value.trim());
  };
  $("rename").showModal();
  field.select();
}
function link(n, tile = false, path = "") {
  const live = findOpen(tabs, n),
    fixed = !!pinFor(n.url);
  const b = button(
    (path ? path + " / " : "") + displayName(n, tile),
    null,
    (e) => {
      if (e.detail === 0 || e.ctrlKey || e.metaKey) return openLink(n, e);
      if (e.detail === 1) pendingOpen = setTimeout(() => openLink(n, e), 330);
    },
    tile ? "tile" : "name",
  );
  b.ondblclick = () => editName(n, tile);
  b.oncontextmenu = (e) => {
    e.preventDefault();
    editName(n, tile);
  };
  b.onkeydown = (e) => {
    if (e.key === "F2") {
      e.preventDefault();
      editName(n, tile);
    }
  };
  b.title = title(n) + " · ダブルクリックで名前を変更";
  b.append(logo(n));
  if (live) b.classList.add("live");
  if (tile) {
    b.dataset.pin = n.id;
    b.append(el("span", "", displayName(n, tile)));
    if (live?.active) b.classList.add("active");
    reorder(
      b,
      n.id,
      "tiles",
      () => [...pins()],
      (list) => (prefs.pins[current.id] = list),
    );
    return b;
  }
  const row = el("div", "item");
  if (activeEntry?.id === n.id) {
    row.classList.add("active");
    b.setAttribute("aria-current", "page");
  }
  b.append(el("span", "", displayName(n, tile)));
  row.append(
    b,
    button(
      fixed ? "固定解除" : "上部に固定",
      "star",
      () => togglePin(n),
      fixed ? "starred" : "",
    ),
  );
  return row;
}
function draw(folder, target, q = "", path = "", depth = 0) {
  for (const n of ordered(folder)) {
    let row;
    if (n.url) {
      if (!q && pinFor(n.url)) continue;
      if (
        q &&
        !norm(
          displayName(n) + " " + title(n) + " " + n.url + " " + path,
        ).includes(q)
      )
        continue;
      row = link(n, false, path);
    } else if (q) {
      draw(n, target, q, path + " / " + title(n));
      continue;
    } else {
      const on = !!prefs.expanded[n.id];
      row = el("div", "item");
      const b = button(
        title(n),
        "arrow",
        () => {
          prefs.expanded[n.id] = !on;
          save();
          render();
          document.getElementById("f" + n.id)?.focus({ preventScroll: true });
        },
        "name folder" + (on ? " open" : ""),
      );
      b.id = "f" + n.id;
      b.setAttribute("aria-expanded", String(on));
      b.append(icon("folder"), el("span", "", title(n)));
      row.append(b);
    }
    target.append(row);
    if (!q)
      reorder(
        row,
        n.id,
        folder.id,
        () => ordered(folder).map((x) => x.id),
        (list) => (prefs.order[folder.id] = list),
      );
    if (n.children && prefs.expanded[n.id]) {
      const sub = el("div", depth < 5 ? "children" : "");
      target.append(sub);
      draw(n, sub, "", path, depth + 1);
    } else if (n.children && ancestors.has(n.id) && !pinFor(activeEntry.url)) {
      const sub = el("div", "children peek");
      sub.append(link(activeEntry));
      target.append(sub);
    }
  }
}
function render() {
  if (!current || moving) return;
  appearance();
  $("spaceName").textContent = title(current);
  $("badge").textContent = Array.from(title(current))[0];
  $("switcher").replaceChildren(
    ...spaces.map((s) => {
      const b = button(
        title(s),
        null,
        () => switchTo(s),
        s === current ? "current" : "",
      );
      b.textContent = Array.from(title(s))[0];
      return b;
    }),
  );
  $("tiles").replaceChildren(
    ...pins()
      .map(pinNode)
      .filter((n) => n?.url)
      .map((n) => link(n, true)),
  );
  const q = norm($("query").value),
    tree = $("tree");
  $("caption").textContent = q ? "検索結果" : "ブックマーク";
  $("fold").hidden = !!q;
  $("fold").disabled = !current.children.some(
    (n) => n.children && prefs.expanded[n.id],
  );
  selectActive();
  tree.replaceChildren();
  if (q) draw(index.get(prefs.root), tree, q);
  else draw(current, tree);
  if (!tree.childElementCount)
    tree.append(
      el("p", "", q ? "一致する項目はありません" : "フォルダは空です"),
    );
  const saved = new Set();
  function collect(folder) {
    for (const n of folder.children) {
      if (n.children) collect(n);
      else if (n.url) saved.add(n.url);
    }
  }
  if (prefs.hideBookmarks) collect(current);
  if (prefs.hidePinned)
    for (const id of pins()) {
      const url = pinNode(id)?.url;
      if (url) saved.add(url);
    }
  const services = new Set(
    [...saved].map((url) => service(url)).filter(Boolean),
  );
  const visible = tabs.filter(
    (t) =>
      !saved.has(t.url) &&
      !saved.has(originOf(t)) &&
      !services.has(service(t.url, t)) &&
      norm(title(t) + " " + t.url).includes(q),
  );
  $("tabs").replaceChildren(
    ...visible.map((t) => {
      const row = el("div", "item" + (t.active ? " active" : ""));
      const b = button(
        title(t),
        null,
        () => chrome.tabs.update(t.id, { active: true }),
        "name",
      );
      b.append(logo(t), el("span", "", title(t)));
      row.append(b);
      draggableTab(row, t);
      if (!t.pinned)
        row.append(
          button("タブを閉じる", "done", () => chrome.tabs.remove(t.id)),
        );
      return row;
    }),
  );
}
for (const id of [
  "settings",
  "glass",
  "fold",
  "add",
  "done",
  "library",
  "newTab",
]) {
  $(id).append(icon(id === "newTab" ? "add" : id));
}
$("settings").onclick = () => $("options").showModal();
$("newTab").onclick = $("add").onclick = () =>
  chrome.tabs.create({ windowId: win });
$("library").onclick = (e) =>
  openLink({ url: "chrome://bookmarks/?id=" + current.id }, e);
$("fold").onclick = () => {
  function collapse(folder) {
    for (const n of folder.children) {
      if (!n.children) continue;
      delete prefs.expanded[n.id];
      collapse(n);
    }
  }
  collapse(current);
  save();
  render();
};
function closeSpaces() {
  $("choices").hidden = true;
  $("space").setAttribute("aria-expanded", "false");
}
$("space").append(icon("arrow"));
$("space").onclick = () => {
  if (!$("choices").hidden) return closeSpaces();
  $("space").setAttribute("aria-expanded", "true");
  $("choices").replaceChildren(
    ...spaces.map((s) => {
      const b = button(title(s), null, () => {
        switchTo(s);
        $("space").focus();
      });
      b.style.setProperty("--dot", color(s));
      b.append(
        el("span", "", title(s)),
        el("small", "", s === current ? "✓" : ""),
      );
      return b;
    }),
  );
  $("choices").hidden = false;
};
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#choices,#space")) closeSpaces();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("choices").hidden) {
    closeSpaces();
    $("space").focus();
  }
});
document.addEventListener("focusin", (e) => {
  if (!e.target.closest("#choices,#space")) closeSpaces();
});

$("root").onchange = (e) => {
  prefs.root = e.target.value;
  loadSpaces(index.get("0"));
  switchTo(current);
};
function resetSearch() {
  $("query").value = "";
  $("searchBar").hidden = !prefs.alwaysSearch;
}
resetSearch();
$("query").oninput = render;
$("query").onblur = () => {
  if (!prefs.alwaysSearch && !$("query").value) $("searchBar").hidden = true;
};

document.onkeydown = (e) => {
  if ($("rename").open) return;
  if (e.isComposing || $("options").open || e.metaKey || e.ctrlKey || e.altKey)
    return;
  if (e.key === "/" && e.target !== $("query")) {
    e.preventDefault();
    $("searchBar").hidden = false;
    $("query").focus();
    return;
  }
  if (
    e.key === "Escape" &&
    !$("searchBar").hidden &&
    !$("choices").contains(e.target) &&
    e.target !== $("space")
  ) {
    e.preventDefault();
    resetSearch();
    render();
    $("space").focus();
    return;
  }
  if (e.target === $("query") && e.key === "Enter")
    document.querySelector("#tree .name,#tabs .name")?.click();
};
for (const k of [
  "mode",
  "density",
  "size",
  "cols",
  "labels",
  "alwaysSearch",
  "hidePinned",
  "hideBookmarks",
  "reuse",
]) {
  const prop = typeof prefs[k] === "boolean" ? "checked" : "value";
  $(k)[prop] = prefs[k];
  $(k).oninput = () => {
    prefs[k] = $(k)[prop];
    if (k === "alwaysSearch") {
      resetSearch();
      render();
    }
    if (k === "hidePinned" || k === "hideBookmarks") render();
    appearance();
    save();
  };
}
window.onunhandledrejection = () => {
  $("status").textContent =
    "操作できませんでした。タブやアクセス権を確認してください。";
};
async function refresh() {
  const request = ++serial;
  const result = await chrome.tabs.query({ windowId: win });
  const updated = await chrome.storage.session.get(
    result.map((t) => sourceKey(t.id)),
  );
  if (request === serial) {
    sources = updated;
    tabs = result;
    render();
  }
}
async function reload() {
  const [tree] = await chrome.bookmarks.getTree();
  loadSpaces(tree);
  prefs.pins[current.id] ??= [];
  prefs.space = current.id;
  save();
  render();
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (
    area === "session" &&
    Object.keys(changes).some((k) => k.startsWith("source:"))
  )
    refresh();
});
connectPanel();
await reload();
await refresh();
for (const k of [
  "onCreated",
  "onRemoved",
  "onChanged",
  "onMoved",
  "onChildrenReordered",
  "onImportEnded",
])
  chrome.bookmarks[k].addListener(reload);
let timer;
for (const k of [
  "onActivated",
  "onCreated",
  "onRemoved",
  "onUpdated",
  "onMoved",
  "onAttached",
  "onDetached",
])
  chrome.tabs[k].addListener(() => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 100);
  });
$("cancelName").onclick = () => $("rename").close();
