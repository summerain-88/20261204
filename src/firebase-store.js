import { collection, doc, getDocs, writeBatch } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { db } from './firebase.js?v=folder-tags-favorites-20261214';
import { MAX_FOLDERS } from './core.js';

const DAY = 86400000;

function makeId(prefix) {
  return `${prefix}-${crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

let activeUser = null;
let data = { folders: [], bookmarks: [] };
let persistedData = { folders: [], bookmarks: [] };
let sessionVersion = 0;

function folderDepth(folderId) {
  let depth = 0;
  let current = data.folders.find(folder => folder.id === folderId);
  while (current) {
    depth += 1;
    current = current.parentId ? data.folders.find(folder => folder.id === current.parentId) : null;
  }
  return depth;
}

function clone(value) { return structuredClone(value); }

function collectionRef(uid, name) {
  return collection(db, 'users', uid, name);
}

async function persist() {
  if (!activeUser) throw new Error('請先使用 Google 帳號登入。');
  const uid = activeUser.uid;
  const version = sessionVersion;
  const targetData = clone(data);
  const previousData = clone(persistedData);
  const operations = [];
  for (const name of ['folders', 'bookmarks']) {
    const oldItems = new Map(persistedData[name].map(item => [item.id, item]));
    const newItems = new Map(targetData[name].map(item => [item.id, item]));
    for (const [id, item] of newItems) {
      if (JSON.stringify(oldItems.get(id)) !== JSON.stringify(item)) {
        operations.push({ kind: 'set', ref: doc(collectionRef(uid, name), id), item });
      }
    }
    for (const id of oldItems.keys()) {
      if (!newItems.has(id)) operations.push({ kind: 'delete', ref: doc(collectionRef(uid, name), id) });
    }
  }
  try {
    // Security Rules allow at most 20 document-access calls in a batched write.
    for (let offset = 0; offset < operations.length; offset += 20) {
      const batch = writeBatch(db);
      for (const operation of operations.slice(offset, offset + 20)) {
        if (operation.kind === 'set') batch.set(operation.ref, operation.item);
        else batch.delete(operation.ref);
      }
      await batch.commit();
    }
    if (version === sessionVersion && activeUser?.uid === uid) persistedData = targetData;
  } catch (error) {
    if (version === sessionVersion && activeUser?.uid === uid) {
      try {
        const [foldersSnapshot, bookmarksSnapshot] = await Promise.all([
          getDocs(collectionRef(uid, 'folders')),
          getDocs(collectionRef(uid, 'bookmarks')),
        ]);
        data = {
          folders: foldersSnapshot.docs.map(item => ({ ...item.data(), id: item.id })),
          bookmarks: bookmarksSnapshot.docs.map(item => ({ ...item.data(), id: item.id })),
        };
        persistedData = clone(data);
      } catch {
        data = previousData;
        persistedData = clone(previousData);
      }
    }
    throw error;
  }
}

function snapshot() {
  const user = activeUser ? {
    uid: activeUser.uid,
    displayName: activeUser.displayName || '',
    email: activeUser.email || '',
    photoURL: activeUser.photoURL || '',
  } : null;
  return structuredClone({ user, folders: data.folders, bookmarks: data.bookmarks });
}

export const firebaseStore = {
  async setUser(user) {
    const version = ++sessionVersion;
    activeUser = user;
    if (!user) {
      data = { folders: [], bookmarks: [] };
      persistedData = clone(data);
      return null;
    }
    const [foldersSnapshot, bookmarksSnapshot] = await Promise.all([
      getDocs(collectionRef(user.uid, 'folders')),
      getDocs(collectionRef(user.uid, 'bookmarks')),
    ]);
    if (version !== sessionVersion || activeUser?.uid !== user.uid) return null;
    data = {
      folders: foldersSnapshot.docs.map(item => ({ ...item.data(), id: item.id })),
      bookmarks: bookmarksSnapshot.docs.map(item => ({ ...item.data(), id: item.id })),
    };
    persistedData = clone(data);
    const now = Date.now();
    const before = data.bookmarks.length;
    data.bookmarks = data.bookmarks.filter(item => !item.deletedAt || !item.deleteExpiresAt || item.deleteExpiresAt > now);
    if (before !== data.bookmarks.length) await persist();
    return snapshot();
  },
  async load() {
    if (!activeUser) throw new Error('請先使用 Google 帳號登入。');
    return snapshot();
  },
  async addBookmark(input) {
    const now = Date.now();
    const bookmark = { ...input, id: makeId('bookmark'), createdAt: now, updatedAt: now, lastOpenedAt: null, openCount: 0, deletedAt: null, deleteExpiresAt: null, source: input.source || 'manual' };
    data.bookmarks.unshift(bookmark);
    await persist();
    return structuredClone(bookmark);
  },
  async updateBookmark(id, changes) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id);
    if (!item) throw new Error('找不到這筆收藏，請重新整理後再試。');
    Object.assign(item, changes, { updatedAt: Date.now() });
    await persist();
    return structuredClone(item);
  },
  async openBookmark(id) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt);
    if (!item) throw new Error('這筆收藏已不存在或已移至回收桶。');
    item.openCount = Number(item.openCount || 0) + 1;
    item.lastOpenedAt = Date.now();
    item.updatedAt = Date.now();
    await persist();
    return item.url;
  },
  async moveToTrash(id) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt);
    if (!item) throw new Error('找不到這筆收藏。');
    const now = Date.now();
    Object.assign(item, { isFavorite: false, favoriteOrder: null, deletedAt: now, deleteExpiresAt: now + 30 * DAY, updatedAt: now });
    await persist();
  },
  async restoreBookmark(id, folderId) {
    const item = data.bookmarks.find(bookmark => bookmark.id === id && bookmark.deletedAt);
    if (!item) throw new Error('找不到這筆回收桶項目。');
    Object.assign(item, { folderId, deletedAt: null, deleteExpiresAt: null, updatedAt: Date.now() });
    await persist();
  },
  async permanentlyDelete(id) {
    const index = data.bookmarks.findIndex(bookmark => bookmark.id === id && bookmark.deletedAt);
    if (index < 0) throw new Error('找不到這筆回收桶項目。');
    data.bookmarks.splice(index, 1);
    await persist();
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
    await persist();
  },
  async reorderFavorites(orderedIds) {
    orderedIds.forEach((id, index) => {
      const item = data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt && bookmark.isFavorite);
      if (item) { item.favoriteOrder = index; item.updatedAt = Date.now(); }
    });
    await persist();
  },
  async saveFolder({ id, name, parentId }) {
    const normalizedName = String(name || '').trim();
    if (!normalizedName || normalizedName.length > 100) throw new Error('資料夾名稱須為 1 至 100 個字元。');
    const sibling = data.folders.find(folder => folder.parentId === (parentId || null) && folder.id !== id && folder.name.toLocaleLowerCase() === normalizedName.toLocaleLowerCase());
    if (sibling) throw new Error('同一層已有同名資料夾。');
    if (id) {
      const folder = data.folders.find(item => item.id === id);
      if (!folder) throw new Error('找不到這個資料夾。');
      folder.name = normalizedName;
      folder.updatedAt = Date.now();
    } else {
      if (parentId && !data.folders.some(folder => folder.id === parentId)) throw new Error('找不到上層資料夾。');
      if (parentId && folderDepth(parentId) >= MAX_FOLDERS) throw new Error(`資料夾最多只能建立 ${MAX_FOLDERS} 層。`);
      const siblings = data.folders.filter(folder => folder.parentId === (parentId || null));
      data.folders.push({ id: makeId('folder'), name: normalizedName, parentId: parentId || null, sortOrder: siblings.length, createdAt: Date.now(), updatedAt: Date.now() });
    }
    await persist();
  },
  async reorderFolder(id, direction) {
    const folder = data.folders.find(item => item.id === id);
    if (!folder) throw new Error('找不到這個資料夾。');
    const siblings = data.folders.filter(item => item.parentId === folder.parentId).sort((a, b) => a.sortOrder - b.sortOrder);
    const index = siblings.findIndex(item => item.id === id);
    const other = siblings[index + direction];
    if (!other) return;
    [folder.sortOrder, other.sortOrder] = [other.sortOrder, folder.sortOrder];
    folder.updatedAt = other.updatedAt = Date.now();
    await persist();
  },
  async reorderFolders(orderedIds) {
    const folders = orderedIds.map(id => data.folders.find(folder => folder.id === id));
    if (!folders.length || folders.some(folder => !folder) || folders.some(folder => folder.parentId !== folders[0].parentId)) throw new Error('只能在相同層級內調整資料夾順序。');
    folders.forEach((folder, index) => { folder.sortOrder = index; folder.updatedAt = Date.now(); });
    await persist();
  },
  async deleteFolder(id, destinationId) {
    const folder = data.folders.find(item => item.id === id);
    if (!folder) throw new Error('找不到這個資料夾。');
    const descendants = new Set([id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const child of data.folders) if (child.parentId && descendants.has(child.parentId) && !descendants.has(child.id)) { descendants.add(child.id); changed = true; }
    }
    if (destinationId && descendants.has(destinationId)) throw new Error('不能移轉至即將刪除的資料夾或其子資料夾。');
    const targetDepth = destinationId ? data.folders.find(item => item.id === destinationId)?.parentId ? 2 : 1 : 0;
    if (data.folders.some(child => child.parentId === id) && targetDepth >= 2) throw new Error('移轉後會超過兩層資料夾限制，請選擇較上層的位置。');
    data.bookmarks.forEach(item => { if (item.folderId && descendants.has(item.folderId)) item.folderId = destinationId || null; });
    for (const child of data.folders) if (child.parentId === id) child.parentId = destinationId || null;
    data.folders = data.folders.filter(item => item.id !== id);
    await persist();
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
        let parentId = null;
        let folderId = record.unfiledFolderId || null;
        for (const name of record.folderNames) {
          let folder = data.folders.find(item => item.parentId === parentId && item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
          if (!folder) {
            const siblings = data.folders.filter(item => item.parentId === parentId);
            folder = { id: makeId('folder'), name, parentId, sortOrder: siblings.length, createdAt: now, updatedAt: now };
            data.folders.push(folder);
          }
          parentId = folder.id;
          folderId = folder.id;
        }
        const tags = record.deepTag ? [record.deepTag] : [];
        data.bookmarks.unshift({ id: makeId('bookmark'), url: record.url, normalizedUrl: record.normalizedUrl, title: record.title.slice(0, 200), folderId, tags, notes: '', isFavorite: false, favoriteOrder: null, source: 'browser-import', createdAt: now, updatedAt: now, lastOpenedAt: null, openCount: 0, deletedAt: null, deleteExpiresAt: null });
        known.add(record.normalizedUrl);
        added += 1;
      } catch {
        failed += 1;
      }
    }
    await persist();
    return { added, skipped, failed };
  },
};
