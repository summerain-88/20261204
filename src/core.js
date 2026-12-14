export const TRASH_DAYS = 30;
export const MAX_FAVORITES = 10;
export const MAX_FOLDERS = 2;
export const DEFAULT_FOLDER_ICON = 'folder';
export const FOLDER_ICONS = [
  { id: 'folder', emoji: '▰', label: '預設' },
  { id: 'work', emoji: '💼', label: '工作' },
  { id: 'study', emoji: '📚', label: '學習' },
  { id: 'ideas', emoji: '💡', label: '靈感' },
  { id: 'home', emoji: '🏠', label: '居家' },
  { id: 'travel', emoji: '✈️', label: '旅行' },
  { id: 'creative', emoji: '🎨', label: '創作' },
  { id: 'favorite', emoji: '❤️', label: '收藏' },
  { id: 'music', emoji: '🎵', label: '音樂' },
  { id: 'animals', emoji: '🐾', label: '動物' },
  { id: 'photography', emoji: '📷', label: '攝影' },
  { id: 'food', emoji: '🍽️', label: '美食' },
];

export function getFolderIcon(iconId) {
  return FOLDER_ICONS.find(icon => icon.id === iconId) || FOLDER_ICONS[0];
}

export function getFolderIconId(folder) {
  if (FOLDER_ICONS.some(icon => icon.id === folder?.iconId)) return folder.iconId;
  const encodedIconId = String(folder?.id || '').match(/--icon-([a-z]+)$/)?.[1];
  return getFolderIcon(encodedIconId).id;
}

export function normalizeUrlInput(value) {
  let raw = String(value ?? '').trim();
  if (raw && !/^[a-z][a-z\d+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.hostname = url.hostname.toLowerCase();
    if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) url.port = '';
    return { url: url.href, normalizedUrl: url.href, hostname: url.hostname.replace(/^www\./, '') };
  } catch {
    return null;
  }
}

export function folderPath(folderId, folders) {
  const parts = [];
  let current = folders.find(folder => folder.id === folderId);
  while (current) {
    parts.unshift(current.name);
    current = current.parentId ? folders.find(folder => folder.id === current.parentId) : null;
  }
  return parts.join(' / ');
}

export function folderDepth(folderId, folders) {
  if (!folderId) return 0;
  let depth = 0;
  let current = folders.find(folder => folder.id === folderId);
  while (current) {
    depth += 1;
    current = current.parentId ? folders.find(folder => folder.id === current.parentId) : null;
  }
  return depth;
}

export function folderDescendants(folderId, folders) {
  const result = new Set([folderId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const folder of folders) {
      if (folder.parentId && result.has(folder.parentId) && !result.has(folder.id)) {
        result.add(folder.id);
        changed = true;
      }
    }
  }
  return result;
}

export function searchScore(bookmark, query, folders) {
  const q = String(query || '').trim().toLocaleLowerCase();
  if (!q) return 0;
  const title = String(bookmark.title || '').toLocaleLowerCase();
  const url = String(bookmark.url || '').toLocaleLowerCase();
  const host = normalizeUrlInput(url)?.hostname.toLocaleLowerCase() || '';
  const folder = folderPath(bookmark.folderId, folders).toLocaleLowerCase();
  const tags = (bookmark.tags || []).join(' ').toLocaleLowerCase();
  const notes = String(bookmark.notes || '').toLocaleLowerCase();
  let score = 0;
  if (title.includes(q)) score += title.startsWith(q) ? 100 : 80;
  if (url.includes(q)) score += url.startsWith(q) ? 95 : 75;
  if (host.includes(q)) score += 70;
  if (folder.includes(q)) score += 40;
  if (tags.includes(q)) score += 30;
  if (notes.includes(q)) score += 20;
  return score;
}

export function parseBookmarkHtml(markup) {
  const doc = new DOMParser().parseFromString(String(markup || ''), 'text/html');
  const records = [];
  const visit = (node, path = []) => {
    for (const child of [...node.children]) {
      if (child.tagName === 'DT') {
        const heading = [...child.children].find(el => el.tagName === 'H3');
        const anchor = [...child.children].find(el => el.tagName === 'A');
        const nested = [...child.children].find(el => el.tagName === 'DL');
        if (anchor) records.push({ title: anchor.textContent.trim(), rawUrl: anchor.getAttribute('href') || '', path: [...path] });
        if (nested) {
          const name = heading?.textContent.trim();
          visit(nested, name ? [...path, name] : path);
        }
      } else if (child.tagName !== 'A' && child.tagName !== 'H3') {
        visit(child, path);
      }
    }
  };
  visit(doc.body);
  if (!records.length) {
    doc.querySelectorAll('a[href]').forEach(anchor => records.push({ title: anchor.textContent.trim(), rawUrl: anchor.getAttribute('href') || '', path: [] }));
  }

  const valid = [];
  let invalid = 0;
  for (const record of records) {
    const normalized = normalizeUrlInput(record.rawUrl);
    if (!normalized) { invalid += 1; continue; }
    const path = record.path.map(part => part.trim()).filter(Boolean);
    valid.push({ title: record.title.trim() || normalized.hostname, url: normalized.url, normalizedUrl: normalized.normalizedUrl, path });
  }
  return { records: valid, invalid };
}

export function splitImportedPath(path) {
  return { folderNames: (path || []).slice(0, MAX_FOLDERS), deepTag: (path || []).slice(MAX_FOLDERS).join(' / ') };
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

export function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value));
}

export function shortDate(value) {
  const date = new Date(value);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const then = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.floor((today - then) / 86400000);
  if (days <= 0) return '今天';
  if (days === 1) return '昨天';
  if (days < 7) return `${days} 天前`;
  return formatDate(value);
}
