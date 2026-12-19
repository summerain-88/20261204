import { MAX_FOLDERS, DEFAULT_FOLDER_ICON, getFolderIcon, getFolderIconId, folderDescendants } from './core.js?v=folder-icon-order-20261214';

const STORAGE_PREFIX = 'shiye-mock-v2-';
const MOCK_USER = { uid: 'demo-user-01', displayName: '示範使用者', email: 'demo@local.test', avatar: '拾' };
const DAY = 86400000;

function makeId(prefix) {
  return `${prefix}-${crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

function makeSeed() {
  const now = Date.now();
  const folders = [
    { id: 'folder-work', name: '工作', parentId: null, sortOrder: 0, createdAt: now - 180 * DAY, updatedAt: now },
    { id: 'folder-design', name: '設計', parentId: 'folder-work', sortOrder: 0, createdAt: now - 150 * DAY, updatedAt: now },
    { id: 'folder-learning', name: '學習', parentId: null, sortOrder: 1, createdAt: now - 160 * DAY, updatedAt: now },
    { id: 'folder-reading', name: '閱讀', parentId: 'folder-learning', sortOrder: 0, createdAt: now - 120 * DAY, updatedAt: now },
    { id: 'folder-life', name: '生活', parentId: null, sortOrder: 2, createdAt: now - 130 * DAY, updatedAt: now },
  ];
  const seed = [
    ['p-figma', '產品設計系統與元件庫', 'https://www.figma.com/', 'folder-design', ['設計', 'UI Kit'], '品牌色票、按鈕規範與新版元件整理。', true, 7, 1],
    ['p-notion', '拾頁產品需求與會議紀錄', 'https://www.notion.so/', 'folder-work', ['產品規劃', '筆記'], '整理需求決策、開發討論與每週進度。', true, 3, 2],
    ['p-linear', '拾頁 MVP 開發看板', 'https://linear.app/', 'folder-work', ['開發', '工具'], '目前版本的功能、問題與開發排序。', true, 1, 3],
    ['p-readwise', '精讀筆記：產品與設計研究', 'https://readwise.io/', 'folder-reading', ['閱讀', '研究'], '把讀到的好觀點整理成可回顧的筆記。', true, 5, 4],
    ['p-mdn', 'CSS container queries 使用指南', 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries', 'folder-learning', ['前端', '文件'], '響應式版面調整時可參考的文件。', false, 2, null],
    ['p-unsplash', '城市散步的攝影靈感', 'https://unsplash.com/', 'folder-life', ['攝影', '靈感'], '收藏喜歡的光線、構圖與街道色彩。', false, 1, null],
    ['p-are', '用視覺線索整理靈感', 'https://www.are.na/', 'folder-design', ['靈感', '視覺研究'], '蒐集介面、色彩與編輯設計參考。', false, 0, null],
    ['p-calendar', '每週工作與生活行程', 'https://calendar.google.com/', 'folder-work', ['規劃', '行程'], '安排會議與每週留給自己的時間。', false, 4, null],
  ];
  const bookmarks = seed.map(([id, title, url, folderId, tags, notes, isFavorite, daysAgo, favoriteOrder]) => ({
    id, url, normalizedUrl: url, title, folderId, tags, notes, isFavorite, favoriteOrder,
    source: 'manual', createdAt: now - (28 + daysAgo * 3) * DAY, updatedAt: now - daysAgo * DAY,
    lastOpenedAt: daysAgo ? now - daysAgo * DAY : null, openCount: Math.max(1, 18 - daysAgo * 3), deletedAt: null, deleteExpiresAt: null,
  }));
  bookmarks.push({
    id: 'p-trash-demo', url: 'https://example.com/old-reference', normalizedUrl: 'https://example.com/old-reference', title: '舊版介面參考', folderId: 'folder-design', tags: ['參考'], notes: '可還原或永久刪除的示範收藏。', isFavorite: false, favoriteOrder: null,
    source: 'manual', createdAt: now - 90 * DAY, updatedAt: now - 20 * DAY, lastOpenedAt: null, openCount: 0,
    deletedAt: now - 2 * DAY, deleteExpiresAt: now + 28 * DAY,
  });
  return { folders, bookmarks };
}

function read(uid) {
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!saved) return makeSeed();
    const parsed = JSON.parse(saved);
    if (parsed?.schemaVersion !== 2 || !Array.isArray(parsed.folders) || !Array.isArray(parsed.bookmarks)) return makeSeed();
    return { folders: parsed.folders, bookmarks: parsed.bookmarks };
  } catch {
    return makeSeed();
  }
}

let activeUser = null;
let data = { folders: [], bookmarks: [] };

function folderDepth(folderId) {
  let depth = 0;
  let current = data.folders.find(folder => folder.id === folderId);
  while (current) {
    depth += 1;
    current = current.parentId ? data.folders.find(folder => folder.id === current.parentId) : null;
  }
  return depth;
}

function persist() {
  if (!activeUser) throw new Error('請先登入模擬帳號。');
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${activeUser.uid}`, JSON.stringify({ schemaVersion: 2, folders: data.folders, bookmarks: data.bookmarks }));
  } catch (error) {
    throw new Error(error?.name === 'QuotaExceededError' ? '本機儲存空間不足，請釋出空間後重試。' : '無法儲存模擬資料，請確認瀏覽器允許本機儲存後重試。');
  }
}

function snapshot() {
  return structuredClone({ user: activeUser, folders: data.folders, bookmarks: data.bookmarks });
}

export const mockAuth = {
  async signIn() {
    await Promise.resolve();
    activeUser = { ...MOCK_USER };
    data = read(activeUser.uid);
    // A client side demonstration can only simulate expiry cleanup while it is open.
    const now = Date.now();
    const before = data.bookmarks.length;
    data.bookmarks = data.bookmarks.filter(item => !item.deletedAt || !item.deleteExpiresAt || item.deleteExpiresAt > now);
    if (before !== data.bookmarks.length) persist();
    return snapshot();
  },
  async signOut() {
    await Promise.resolve();
    activeUser = null;
    data = { folders: [], bookmarks: [] };
  },
};

export const mockStore = {
  async load() {
    if (!activeUser) throw new Error('模擬帳號尚未登入。');
    return snapshot();
  },
  async addBookmark(input) {
    const now = Date.now();
    const bookmark = { ...input, id: makeId('bookmark'), createdAt: now, updatedAt: now, lastOpenedAt: null, openCount: 0, deletedAt: null, deleteExpiresAt: null, source: input.source || 'manual' };
    data.bookmarks.unshift(bookmark);
    persist();
    return structuredClone(bookmark);
  },
  async updateBookmark(id, changes) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id);
    if (!item) throw new Error('找不到這筆收藏，請重新整理後再試。');
    Object.assign(item, changes, { updatedAt: Date.now() });
    persist();
    return structuredClone(item);
  },
  async openBookmark(id) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt);
    if (!item) throw new Error('這筆收藏已不存在或已移至回收桶。');
    item.openCount = Number(item.openCount || 0) + 1;
    item.lastOpenedAt = Date.now();
    item.updatedAt = Date.now();
    persist();
    return item.url;
  },
  async moveToTrash(id) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt);
    if (!item) throw new Error('找不到這筆收藏。');
    const now = Date.now();
    Object.assign(item, { isFavorite: false, favoriteOrder: null, deletedAt: now, deleteExpiresAt: now + 30 * DAY, updatedAt: now });
    persist();
  },
  async moveBookmarks(ids, folderId = null) {
    const uniqueIds = [...new Set(ids)];
    const items = uniqueIds.map(id => data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt));
    if (!items.length || items.some(item => !item)) throw new Error('部分網頁已不存在，請重新整理後再試。');
    if (folderId && !data.folders.some(folder => folder.id === folderId)) throw new Error('找不到移動目的地資料夾。');
    const now = Date.now();
    items.forEach(item => { item.folderId = folderId || null; item.updatedAt = now; });
    persist();
  },
  async moveBookmarksToTrash(ids) {
    const uniqueIds = [...new Set(ids)];
    const items = uniqueIds.map(id => data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt));
    if (!items.length || items.some(item => !item)) throw new Error('部分網頁已不存在，請重新整理後再試。');
    const now = Date.now();
    items.forEach(item => Object.assign(item, { isFavorite: false, favoriteOrder: null, deletedAt: now, deleteExpiresAt: now + 30 * DAY, updatedAt: now }));
    persist();
  },
  async restoreBookmark(id, folderId) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id && bookmark.deletedAt);
    if (!item) throw new Error('找不到這筆回收桶項目。');
    Object.assign(item, { folderId, deletedAt: null, deleteExpiresAt: null, updatedAt: Date.now() });
    persist();
  },
  async permanentlyDelete(id) {
    const index = data.bookmarks.findIndex(bookmark => bookmark.id === id && bookmark.deletedAt);
    if (index < 0) throw new Error('找不到這筆回收桶項目。');
    data.bookmarks.splice(index, 1);
    persist();
  },
  async toggleFavorite(id) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt);
    if (!item) throw new Error('找不到這筆收藏。');
    const active = data.bookmarks.filter(bookmark => !bookmark.deletedAt && bookmark.isFavorite);
    if (!item.isFavorite && active.length >= 10) throw new Error('常用清單最多 10 筆，請先移除一筆再加入。');
    if (item.isFavorite) {
      item.isFavorite = false;
      item.favoriteOrder = null;
      data.bookmarks.filter(bookmark => !bookmark.deletedAt && bookmark.isFavorite).forEach((bookmark, index) => { bookmark.favoriteOrder = index; });
    } else {
      item.isFavorite = true;
      item.favoriteOrder = active.length;
    }
    item.updatedAt = Date.now();
    persist();
  },
  async reorderFavorites(orderedIds) {
    orderedIds.forEach((id, index) => {
      const item = data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt && bookmark.isFavorite);
      if (item) { item.favoriteOrder = index; item.updatedAt = Date.now(); }
    });
    persist();
  },
  async saveFolder({ id, name, parentId, iconId }) {
    const normalizedName = String(name || '').trim();
    if (!normalizedName || normalizedName.length > 100) throw new Error('資料夾名稱須為 1 至 100 個字元。');
    const folder = id ? data.folders.find(item => item.id === id) : null;
    if (id && !folder) throw new Error('找不到這個資料夾。');
    const nextParentId = parentId || null;
    if (nextParentId && !data.folders.some(item => item.id === nextParentId)) throw new Error('找不到資料夾位置。');
    const subtree = folder ? folderDescendants(id, data.folders) : new Set();
    if (nextParentId && subtree.has(nextParentId)) throw new Error('不能將資料夾移入自己或子資料夾。');
    const currentDepth = folder ? folderDepth(id) : 0;
    const maxRelativeDepth = folder ? Math.max(...[...subtree].map(folderId => folderDepth(folderId) - currentDepth)) : 0;
    if ((nextParentId ? folderDepth(nextParentId) : 0) + 1 + maxRelativeDepth > MAX_FOLDERS) throw new Error(`資料夾最多只能有 ${MAX_FOLDERS} 層；這個位置會超過限制。`);
    const sibling = data.folders.find(item => item.parentId === nextParentId && item.id !== id && item.name.toLocaleLowerCase() === normalizedName.toLocaleLowerCase());
    if (sibling) throw new Error('同一層已有同名資料夾。');
    let savedFolderId = folder?.id || null;
    const targetIconId = folder ? getFolderIcon(iconId || getFolderIconId(folder)).id : null;
    const nextId = folder && targetIconId !== getFolderIconId(folder) ? `${folder.id.replace(/--icon-[a-z]+$/, '')}--icon-${targetIconId}` : folder?.id;
    if (nextId && nextId !== folder.id && data.folders.some(item => item.id === nextId)) throw new Error('這個資料夾圖示更新失敗，請重新整理後再試。');
    if (id) {
      const now = Date.now();
      if (folder.parentId !== nextParentId) {
        const previousParentId = folder.parentId || null;
        const previousSiblings = data.folders.filter(item => item.parentId === previousParentId && item.id !== id).sort((a, b) => a.sortOrder - b.sortOrder);
        previousSiblings.forEach((item, index) => { if (item.sortOrder !== index) { item.sortOrder = index; item.updatedAt = now; } });
        const nextSiblings = data.folders.filter(item => item.parentId === nextParentId && item.id !== id);
        folder.parentId = nextParentId;
        folder.sortOrder = nextSiblings.length;
      }
      if (targetIconId !== getFolderIconId(folder)) {
        for (const child of data.folders) if (child.parentId === id) { child.parentId = nextId; child.updatedAt = now; }
        for (const bookmark of data.bookmarks) if (bookmark.folderId === id) { bookmark.folderId = nextId; bookmark.updatedAt = now; }
        folder.id = nextId;
        savedFolderId = nextId;
      }
      folder.name = normalizedName;
      folder.updatedAt = now;
    } else {
      const siblings = data.folders.filter(folder => folder.parentId === nextParentId);
      savedFolderId = `${makeId('folder')}--icon-${getFolderIcon(iconId || DEFAULT_FOLDER_ICON).id}`;
      data.folders.push({ id: savedFolderId, name: normalizedName, parentId: nextParentId, sortOrder: siblings.length, createdAt: Date.now(), updatedAt: Date.now() });
    }
    await persist();
    return savedFolderId;
  },
  async reorderFolders(orderedIds) {
    const folders = orderedIds.map(id => data.folders.find(folder => folder.id === id));
    if (!folders.length || folders.some(folder => !folder) || folders.some(folder => folder.parentId !== folders[0].parentId)) throw new Error('只能在相同層級內調整資料夾順序。');
    folders.forEach((folder, index) => { folder.sortOrder = index; folder.updatedAt = Date.now(); });
    persist();
  },
  async moveFolders(ids, parentId = null) {
    const uniqueIds = [...new Set(ids)];
    const folders = uniqueIds.map(id => data.folders.find(folder => folder.id === id));
    if (!folders.length || folders.some(folder => !folder)) throw new Error('部分資料夾已不存在，請重新整理後再試。');
    if (folders.some(folder => folder.parentId !== folders[0].parentId)) throw new Error('請在相同層級選取資料夾。');
    if (parentId && !data.folders.some(folder => folder.id === parentId)) throw new Error('找不到移動目的地資料夾。');
    const selectedIds = new Set(uniqueIds);
    const descendants = new Set(uniqueIds.flatMap(folderId => [...folderDescendants(folderId, data.folders)]));
    if (parentId && descendants.has(parentId)) throw new Error('不能移動至已選資料夾或其子資料夾。');
    if (folders.every(folder => folder.parentId === (parentId || null))) return;
    const targetDepth = parentId ? folderDepth(parentId) : 0;
    for (const folder of folders) {
      const subtree = folderDescendants(folder.id, data.folders);
      const maxRelativeDepth = Math.max(...[...subtree].map(folderId => folderDepth(folderId) - folderDepth(folder.id)));
      if (targetDepth + 1 + maxRelativeDepth > MAX_FOLDERS) throw new Error('移動後會超過兩層資料夾限制。');
    }
    const duplicate = data.folders.find(candidate => candidate.parentId === (parentId || null) && !selectedIds.has(candidate.id) && folders.some(folder => folder.name.toLocaleLowerCase() === candidate.name.toLocaleLowerCase()));
    if (duplicate) throw new Error('目的地已有同名資料夾，請先重新命名其中一個。');
    const siblings = data.folders.filter(folder => folder.parentId === (parentId || null) && !selectedIds.has(folder.id));
    const now = Date.now();
    folders.forEach((folder, index) => { folder.parentId = parentId || null; folder.sortOrder = siblings.length + index; folder.updatedAt = now; });
    persist();
  },
  async deleteFolder(id, destinationId) { return this.deleteFolders([id], destinationId); },
  async deleteFolders(ids, destinationId = null) {
    const uniqueIds = [...new Set(ids)];
    const folders = uniqueIds.map(id => data.folders.find(folder => folder.id === id));
    if (!folders.length || folders.some(folder => !folder)) throw new Error('部分資料夾已不存在，請重新整理後再試。');
    if (folders.some(folder => folder.parentId !== folders[0].parentId)) throw new Error('請在相同層級選取資料夾。');
    const selectedIds = new Set(uniqueIds);
    const descendants = new Set(uniqueIds.flatMap(folderId => [...folderDescendants(folderId, data.folders)]));
    if (destinationId && descendants.has(destinationId)) throw new Error('不能移轉至即將刪除的資料夾或其子資料夾。');
    const directChildren = data.folders.filter(child => selectedIds.has(child.parentId));
    const targetDepth = destinationId ? folderDepth(destinationId) : 0;
    if (directChildren.length && targetDepth >= MAX_FOLDERS) throw new Error('移轉後會超過兩層資料夾限制，請選擇較上層的位置。');
    const childNames = directChildren.map(child => child.name.toLocaleLowerCase());
    if (new Set(childNames).size !== childNames.length) throw new Error('子資料夾之間有同名項目，請先重新命名再刪除。');
    const duplicate = data.folders.find(candidate => candidate.parentId === (destinationId || null) && !selectedIds.has(candidate.id) && directChildren.some(child => child.name.toLocaleLowerCase() === candidate.name.toLocaleLowerCase()));
    if (duplicate) throw new Error('移轉位置已有同名子資料夾，請選擇其他位置或先重新命名。');
    const now = Date.now();
    data.bookmarks.forEach(item => { if (item.folderId && descendants.has(item.folderId)) { item.folderId = destinationId || null; item.updatedAt = now; } });
    for (const child of directChildren) { child.parentId = destinationId || null; child.updatedAt = now; }
    data.folders = data.folders.filter(folder => !selectedIds.has(folder.id));
    persist();
  },
  async importBatch(records) {
    const now = Date.now();
    const known = new Set(data.bookmarks.map(item => item.normalizedUrl));
    let added = 0;
    let skipped = 0;
    let failed = 0;
    for (const record of records) {
      try {
        if (known.has(record.normalizedUrl)) { skipped += 1; continue; }
        let parentId = record.targetFolderId ?? record.unfiledFolderId ?? null;
        if (parentId && !data.folders.some(folder => folder.id === parentId)) throw new Error('找不到匯入位置。');
        let folderId = parentId;
        const availableLevels = Math.max(0, MAX_FOLDERS - (parentId ? folderDepth(parentId) : 0));
        const folderNames = Array.isArray(record.folderNames) ? record.folderNames : [];
        const importedTag = [folderNames.slice(availableLevels).join(' / '), record.deepTag || ''].filter(Boolean).join(' / ').slice(0, 50);
        for (const name of folderNames.slice(0, availableLevels)) {
          let folder = data.folders.find(item => item.parentId === parentId && item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
          if (!folder) {
            const siblings = data.folders.filter(item => item.parentId === parentId);
            folder = { id: makeId('folder'), name, parentId, sortOrder: siblings.length, createdAt: now, updatedAt: now };
            data.folders.push(folder);
          }
          parentId = folder.id;
          folderId = folder.id;
        }
        const tags = importedTag ? [importedTag] : [];
        data.bookmarks.unshift({ id: makeId('bookmark'), url: record.url, normalizedUrl: record.normalizedUrl, title: record.title.slice(0, 200), folderId, tags, notes: '', isFavorite: false, favoriteOrder: null, source: 'browser-import', createdAt: now, updatedAt: now, lastOpenedAt: null, openCount: 0, deletedAt: null, deleteExpiresAt: null });
        known.add(record.normalizedUrl);
        added += 1;
      } catch {
        failed += 1;
      }
    }
    persist();
    return { added, skipped, failed };
  },
};
