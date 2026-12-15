const $ = selector => document.querySelector(selector);
const MAX_SHARE_LINK_LENGTH = 1_800_000;

function readBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function decodeSnapshot() {
  if (location.hash.length > MAX_SHARE_LINK_LENGTH) throw new Error('這條分享連結太長，瀏覽器無法安全讀取。');
  const match = location.hash.match(/^#s1([jg])\.([A-Za-z0-9_-]+)$/);
  if (!match) throw new Error('連結中找不到分享資料，請確認整條網址都已複製。');
  const [, marker, encoded] = match;
  const bytes = readBase64Url(encoded);
  let json;
  if (marker === 'g') {
    if (!('DecompressionStream' in window)) throw new Error('此瀏覽器不支援解壓縮分享內容，請改用較新的 Chrome、Safari 或 Edge。');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    json = await new Response(stream).text();
  } else {
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  return JSON.parse(json);
}

function validateSnapshot(snapshot) {
  if (!snapshot || snapshot.version !== 1 || !Array.isArray(snapshot.folders) || !Array.isArray(snapshot.bookmarks)) {
    throw new Error('分享資料格式不完整或版本不相容。');
  }
  if (snapshot.folders.length > 10000 || snapshot.bookmarks.length > 50000) throw new Error('分享資料超出此頁可顯示的數量上限。');
  const folders = new Map();
  for (const folder of snapshot.folders) {
    if (!folder || typeof folder.id !== 'string' || !folder.id || folder.id.length > 128 || typeof folder.name !== 'string' || !folder.name || folder.name.length > 100 || folders.has(folder.id)) {
      throw new Error('分享資料含有無效的資料夾項目。');
    }
    folders.set(folder.id, { ...folder, parentId: folder.parentId || null });
  }
  const root = folders.get(snapshot.rootId);
  if (!root || root.parentId !== null) throw new Error('分享資料夾的根目錄不完整。');
  for (const folder of folders.values()) {
    if (folder.id !== root.id && (!folder.parentId || !folders.has(folder.parentId))) throw new Error('分享資料夾的層級資料不完整。');
  }
  const bookmarks = snapshot.bookmarks.map(item => {
    if (!item || typeof item.folderId !== 'string' || !folders.has(item.folderId) || typeof item.url !== 'string' || item.url.length > 2048) {
      throw new Error('分享資料含有無效的網頁項目。');
    }
    let url;
    try { url = new URL(item.url); } catch { throw new Error('分享資料含有無效的網址。'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('分享資料只允許 HTTP 或 HTTPS 網址。');
    return {
      folderId: item.folderId,
      title: typeof item.title === 'string' ? item.title.slice(0, 2000) : url.href,
      url: url.href,
      tags: Array.isArray(item.tags) ? item.tags.filter(tag => typeof tag === 'string').slice(0, 20) : [],
      notes: typeof item.notes === 'string' ? item.notes.slice(0, 5000) : '',
    };
  });
  return { root, folders, bookmarks };
}

function makeBookmark(item) {
  const card = document.createElement('article');
  card.className = 'share-bookmark';
  const link = document.createElement('a');
  link.href = item.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = item.title || item.url;
  card.append(link);
  const host = document.createElement('small');
  host.className = 'share-host';
  try { host.textContent = new URL(item.url).hostname; } catch { host.textContent = item.url; }
  card.append(host);
  if (item.tags.length) {
    const tags = document.createElement('div');
    tags.className = 'share-tags';
    for (const tag of item.tags) {
      const chip = document.createElement('span');
      chip.textContent = tag;
      tags.append(chip);
    }
    card.append(tags);
  }
  if (item.notes) {
    const notes = document.createElement('p');
    notes.className = 'share-notes';
    notes.textContent = item.notes;
    card.append(notes);
  }
  return card;
}

function makeFolder(id, data, ancestry = new Set()) {
  if (ancestry.has(id) || ancestry.size > 20) throw new Error('分享資料的資料夾層級有誤。');
  const folder = data.folders.get(id);
  if (!folder) throw new Error('找不到分享資料夾。');
  const nextAncestry = new Set(ancestry);
  nextAncestry.add(id);
  const section = document.createElement('section');
  section.className = ancestry.size ? 'share-folder share-folder-nested' : 'share-folder';
  const heading = document.createElement('h2');
  const icon = document.createElement('span');
  icon.className = 'share-folder-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = typeof folder.icon === 'string' ? folder.icon : '▰';
  heading.append(icon, document.createTextNode(folder.name));
  section.append(heading);

  const bookmarks = data.bookmarks.filter(item => item.folderId === id);
  const children = [...data.folders.values()].filter(item => item.parentId === id).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name, 'zh-Hant'));
  if (!bookmarks.length && !children.length) {
    const empty = document.createElement('p');
    empty.className = 'share-empty';
    empty.textContent = '這個資料夾目前沒有網頁。';
    section.append(empty);
  }
  for (const bookmark of bookmarks) section.append(makeBookmark(bookmark));
  for (const child of children) section.append(makeFolder(child.id, data, nextAncestry));
  return section;
}

function showError(error) {
  $('#shareTitle').textContent = '分享連結無法開啟';
  $('#shareSummary').textContent = '';
  $('#shareFolders').replaceChildren();
  $('#shareErrorMessage').textContent = error?.message || '請確認連結完整，並使用較新的瀏覽器開啟。';
  $('#shareError').classList.remove('hidden');
}

try {
  const snapshot = await decodeSnapshot();
  const data = validateSnapshot(snapshot);
  const heading = $('#shareTitle');
  heading.textContent = `${data.root.icon || '▰'} ${data.root.name}`;
  $('#shareSummary').textContent = `包含 ${data.folders.size} 個資料夾與 ${data.bookmarks.length} 個網頁`;
  $('#shareFolders').replaceChildren(makeFolder(data.root.id, data));
} catch (error) {
  showError(error);
}
