chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
// Track visible panels synchronously so open() runs within the shortcut gesture.
const panels = new Map();
chrome.runtime.onConnect.addListener((port) => {
  if (!/^panel:\d+$/.test(port.name)) return;
  const id = Number(port.name.split(":")[1]);
  panels.set(id, port);
  port.onDisconnect.addListener(() => {
    if (panels.get(id) === port) panels.delete(id);
  });
});
chrome.commands.onCommand.addListener((name, tab) => {
  if (name !== "open-panel" || !tab) return;
  const windowId = tab.windowId;
  if (panels.has(windowId) && chrome.sidePanel.close)
    chrome.sidePanel.close({ windowId });
  else chrome.sidePanel.open({ windowId });
});

// Serialize writes: a slow hash must not put back a tab after it closes.
let queue = Promise.resolve();
function enqueue(job) {
  const next = queue.then(job);
  queue = next.catch(() =>
    console.warn("Sidebar: タブの紐付けを更新できませんでした"),
  );
  return next;
}
const session = chrome.storage.session,
  local = chrome.storage.local;
const key = (id) => "source:" + id;
const eligible = (t) => !t.incognito && /^https?:\/\//i.test(t.url);
async function hash(value) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
async function lookup(id) {
  if (id.startsWith("local-"))
    return (await local.get("prefs")).prefs?.localPins?.[id]?.url;
  try {
    return (await chrome.bookmarks.get(id))[0]?.url;
  } catch {
    return null;
  }
}
async function record(id, source, original) {
  const { links = {} } = await local.get("links");
  delete links[id];
  const tab = await chrome.tabs.get(id).catch(() => null);
  if (tab && eligible(tab) && original)
    links[id] = { source, original, last: await hash(tab.url) };
  await local.set({ links });
}
async function forget(id) {
  await session.remove(key(id));
  const { links = {} } = await local.get("links");
  if (links[id]) {
    delete links[id];
    await local.set({ links });
  }
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    msg.type !== "bind" ||
    sender.url !== chrome.runtime.getURL("sidepanel.html")
  )
    return;
  enqueue(async () => {
    const { id, source, url } = msg;
    if (!url || !(await chrome.tabs.get(id))) return;
    await session.set({ [key(id)]: source });
    await record(id, source, await hash(url));
  }).then(
    () => reply(true),
    () => reply(false),
  );
  return true;
});
chrome.tabs.onUpdated.addListener((id, change) => {
  if (!change.url) return;
  enqueue(async () => {
    const source = (await session.get(key(id)))[key(id)];
    if (!source) return;
    const prior = (await local.get("links")).links?.[id];
    if (prior?.source === source) await record(id, source, prior.original);
  });
});
chrome.tabs.onRemoved.addListener((id, info) => {
  // Window teardown may be a browser quit. Keep the final snapshot for startup.
  enqueue(() => (info.isWindowClosing ? session.remove(key(id)) : forget(id)));
});
chrome.bookmarks.onChanged.addListener((id, change) => {
  if (change.url) invalidate(id);
});
chrome.bookmarks.onRemoved.addListener(invalidate);
function invalidate(id) {
  enqueue(async () => {
    const state = await session.get(null);
    for (const [k, v] of Object.entries(state))
      if (k.startsWith("source:") && v === id) await forget(Number(k.slice(7)));
  });
}
function unique(items, field) {
  const map = new Map();
  for (const item of items)
    map.set(item[field], map.has(item[field]) ? null : item);
  return map;
}
async function restore() {
  const { links = {} } = await local.get("links");
  const records = Object.values(links);
  if (!records.length) return;
  const candidates = (await chrome.tabs.query({})).filter(eligible);
  const live = await Promise.all(
    candidates.map(async (t) => ({ id: t.id, last: await hash(t.url) })),
  );
  const byLast = unique(live, "last"),
    bySource = unique(records, "source");
  const known = await session.get(null);
  const next = {},
    bindings = {};
  for (const r of unique(records, "last").values()) {
    if (!r || !bySource.get(r.source)) continue;
    // A separate tab at the bookmark URL also competes for the same link.
    if (r.last !== r.original && byLast.has(r.original)) continue;
    const match = byLast.get(r.last);
    if (
      !match ||
      known[key(match.id)] ||
      Object.values(known).includes(r.source)
    )
      continue;
    const url = await lookup(r.source);
    if (!url || (await hash(url)) !== r.original) continue;
    const t = await chrome.tabs.get(match.id).catch(() => null);
    if (!t || !eligible(t) || t.pendingUrl || (await hash(t.url)) !== r.last)
      continue;
    bindings[key(t.id)] = r.source;
    next[t.id] = r;
  }
  // Consume unmatched records now, never attach to a tab opened later.
  for (const [id, r] of Object.entries(links))
    if (known[key(id)] === r.source) next[id] = r;
  await local.set({ links: next });
  if (Object.keys(bindings).length) await session.set(bindings);
}
let restoring;
function startup() {
  clearTimeout(restoring);
  restoring = setTimeout(() => enqueue(restore), 1800);
}
chrome.runtime.onStartup.addListener(startup);
chrome.runtime.onInstalled.addListener(startup);
