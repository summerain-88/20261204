import { collection, doc, getDocs, writeBatch } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { db } from './firebase.js?v=folder-tags-favorites-20261214';
import { MAX_FOLDERS, MAX_FAVORITES, DEFAULT_FOLDER_ICON, getFolderIcon, getFolderIconId, folderDescendants, normalizeUrlInput } from './core.js?v=folder-icon-order-20261214';

const DAY = 86400000;
const MAX_FAVORITE_FOLDERS = 5;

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

function favoriteFolders() {
  return data.folders.filter(folder => folder.isFavorite === true)
    .sort((a, b) => (a.favoriteOrder ?? 999) - (b.favoriteOrder ?? 999));
}

function compactFavoriteFolderOrder() {
  const now = Date.now();
  favoriteFolders().forEach((folder, index) => {
    if (folder.favoriteOrder !== index) { folder.favoriteOrder = index; folder.updatedAt = now; }
  });
}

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
        operations.push({ kind: 'set', collection: name, isNew: !oldItems.has(id), ref: doc(collectionRef(uid, name), id), item });
      }
    }
    for (const id of oldItems.keys()) {
      if (!newItems.has(id)) operations.push({ kind: 'delete', ref: doc(collectionRef(uid, name), id) });
    }
  }
  operations.sort((a, b) => {
    const priority = operation => operation.kind === 'delete' ? 2 : operation.collection === 'folders' && operation.isNew ? 0 : 1;
    return priority(a) - priority(b);
  });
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
    return now;
  },
  async moveBookmarks(ids, folderId = null) {
    const uniqueIds = [...new Set(ids)];
    const items = uniqueIds.map(id => data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt));
    if (!items.length || items.some(item => !item)) throw new Error('部分網頁已不存在，請重新整理後再試。');
    if (folderId && !data.folders.some(folder => folder.id === folderId)) throw new Error('找不到移動目的地資料夾。');
    const now = Date.now();
    items.forEach(item => { item.folderId = folderId || null; item.updatedAt = now; });
    await persist();
  },
  async undoBookmarkMoves(positions, expectedFolderId) {
    const items = positions.map(position => ({ position, item: data.bookmarks.find(bookmark => bookmark.id === position.id && !bookmark.deletedAt) }));
    if (!items.length || items.some(({ item }) => !item)) throw new Error('部分網頁已不存在，無法復原移動。');
    if (items.some(({ item }) => (item.folderId || null) !== (expectedFolderId || null))) throw new Error('部分網頁的位置已變更，無法復原這次移動。');
    if (positions.some(position => position.folderId && !data.folders.some(folder => folder.id === position.folderId))) throw new Error('原資料夾已不存在，無法復原移動。');
    const now = Date.now();
    items.forEach(({ position, item }) => { item.folderId = position.folderId || null; item.updatedAt = now; });
    await persist();
  },
  async moveBookmarksToTrash(ids) {
    const uniqueIds = [...new Set(ids)];
    const items = uniqueIds.map(id => data.bookmarks.find(bookmark => bookmark.id === id && !bookmark.deletedAt));
    if (!items.length || items.some(item => !item)) throw new Error('部分網頁已不存在，請重新整理後再試。');
    const now = Date.now();
    items.forEach(item => Object.assign(item, { isFavorite: false, favoriteOrder: null, deletedAt: now, deleteExpiresAt: now + 30 * DAY, updatedAt: now }));
    await persist();
    return now;
  },
  async undoBookmarksToTrash(previousItems, expectedDeletedAt) {
    const items = previousItems.map(previous => ({ previous, item: data.bookmarks.find(bookmark => bookmark.id === previous.id) }));
    if (!items.length || items.some(({ item }) => !item || Number(item.deletedAt) !== Number(expectedDeletedAt))) throw new Error('部分網頁已變更，無法復原這次刪除。');
    if (previousItems.some(previous => previous.folderId && !data.folders.some(folder => folder.id === previous.folderId))) throw new Error('原資料夾已不存在，無法復原網頁。');
    const now = Date.now();
    items.forEach(({ previous, item }) => Object.assign(item, {
      folderId: previous.folderId || null,
      isFavorite: Boolean(previous.isFavorite),
      favoriteOrder: previous.favoriteOrder ?? null,
      deletedAt: null,
      deleteExpiresAt: null,
      updatedAt: now,
    }));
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
  async toggleFavoriteFolder(id) {
    const folder = data.folders.find(item => item.id === id);
    if (!folder) throw new Error('找不到這個資料夾。');
    const favorites = favoriteFolders();
    if (folder.isFavorite === true) {
      folder.isFavorite = false;
      folder.favoriteOrder = null;
      compactFavoriteFolderOrder();
    } else {
      if (favorites.length >= MAX_FAVORITE_FOLDERS) throw new Error(`常用資料夾最多 ${MAX_FAVORITE_FOLDERS} 個，請先移除一個再加入。`);
      folder.isFavorite = true;
      folder.favoriteOrder = favorites.length;
    }
    folder.updatedAt = Date.now();
    await persist();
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
      data.folders.push({ id: savedFolderId, name: normalizedName, parentId: nextParentId, sortOrder: siblings.length, isFavorite: false, favoriteOrder: null, createdAt: Date.now(), updatedAt: Date.now() });
    }
    await persist();
    return savedFolderId;
  },
  async reorderFolders(orderedIds) {
    const folders = orderedIds.map(id => data.folders.find(folder => folder.id === id));
    if (!folders.length || folders.some(folder => !folder) || folders.some(folder => folder.parentId !== folders[0].parentId)) throw new Error('只能在相同層級內調整資料夾順序。');
    folders.forEach((folder, index) => { folder.sortOrder = index; folder.updatedAt = Date.now(); });
    await persist();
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
    await persist();
  },
  async undoFolderMoves(positions, expectedParentId) {
    const folders = positions.map(position => ({ position, folder: data.folders.find(item => item.id === position.id) }));
    if (!folders.length || folders.some(({ folder }) => !folder)) throw new Error('部分資料夾已不存在，無法復原移動。');
    if (folders.some(({ folder }) => (folder.parentId || null) !== (expectedParentId || null))) throw new Error('部分資料夾的位置已變更，無法復原這次移動。');
    const targetParentIds = new Set(positions.map(position => position.parentId || null));
    if (targetParentIds.size !== 1) throw new Error('原資料夾位置不一致，無法復原這次移動。');
    const targetParentId = positions[0].parentId || null;
    if (targetParentId && !data.folders.some(folder => folder.id === targetParentId)) throw new Error('原資料夾位置已不存在，無法復原移動。');
    const selectedIds = new Set(positions.map(position => position.id));
    const descendants = new Set(positions.flatMap(position => [...folderDescendants(position.id, data.folders)]));
    if (targetParentId && descendants.has(targetParentId)) throw new Error('原資料夾位置目前不適用，無法復原移動。');
    const selectedFolders = folders.map(({ folder }) => folder);
    const targetDepth = targetParentId ? folderDepth(targetParentId) : 0;
    for (const folder of selectedFolders) {
      const subtree = folderDescendants(folder.id, data.folders);
      const maxRelativeDepth = Math.max(...[...subtree].map(folderId => folderDepth(folderId) - folderDepth(folder.id)));
      if (targetDepth + 1 + maxRelativeDepth > MAX_FOLDERS) throw new Error('原資料夾位置目前會超過層級限制，無法復原移動。');
    }
    const duplicate = data.folders.find(candidate => candidate.parentId === targetParentId && !selectedIds.has(candidate.id) && selectedFolders.some(folder => folder.name.toLocaleLowerCase() === candidate.name.toLocaleLowerCase()));
    if (duplicate) throw new Error('原資料夾位置已有同名資料夾，無法復原移動。');
    const now = Date.now();
    folders.forEach(({ position, folder }) => {
      folder.parentId = targetParentId;
      folder.sortOrder = position.sortOrder;
      folder.updatedAt = now;
    });
    await persist();
  },
  async deleteFolder(id, destinationId) { return this.deleteFolders([id], destinationId); },
  async deleteFolderAndContents(id) { return this.deleteFoldersAndContents([id]); },
  async deleteFoldersAndContents(ids) {
    const uniqueIds = [...new Set(ids)];
    const folders = uniqueIds.map(id => data.folders.find(folder => folder.id === id));
    if (!folders.length || folders.some(folder => !folder)) throw new Error('部分資料夾已不存在，請重新整理後再試。');
    if (folders.some(folder => folder.parentId !== folders[0].parentId)) throw new Error('請在相同層級刪除資料夾。');
    const folderIds = new Set(uniqueIds.flatMap(id => [...folderDescendants(id, data.folders)]));
    data.bookmarks = data.bookmarks.filter(item => !item.folderId || !folderIds.has(item.folderId));
    data.folders = data.folders.filter(folder => !folderIds.has(folder.id));
    compactFavoriteFolderOrder();
    await persist();
  },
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
    compactFavoriteFolderOrder();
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
            folder = { id: makeId('folder'), name, parentId, sortOrder: siblings.length, isFavorite: false, favoriteOrder: null, createdAt: now, updatedAt: now };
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
    await persist();
    return { added, skipped, failed };
  },
  async importFolderTransfer({ targetFolderId = null, folders = [], bookmarks = [] }) {
    if (targetFolderId && !data.folders.some(folder => folder.id === targetFolderId)) throw new Error('找不到匯入位置，請重新整理後再試。');
    const nextFolders = clone(data.folders);
    const nextBookmarks = clone(data.bookmarks);
    const folderIds = new Map();
    const folderDepthById = new Map(nextFolders.map(folder => [folder.id, folderDepth(folder.id)]));
    const seenFolderKeys = new Set();
    const now = Date.now();
    let foldersAdded = 0;
    let nextFavoriteOrder = nextFolders.filter(folder => folder.isFavorite === true).length;

    for (const record of folders) {
      const key = String(record?.key || '');
      const name = String(record?.name || '').trim();
      if (!key || seenFolderKeys.has(key) || !name || name.length > 100) throw new Error('搬移檔中的資料夾資料無效。');
      seenFolderKeys.add(key);
      const sourceParentKey = record.parentKey ? String(record.parentKey) : '';
      if (sourceParentKey && !folderIds.has(sourceParentKey)) throw new Error('搬移檔中的資料夾層級不完整。');
      const parentId = sourceParentKey ? folderIds.get(sourceParentKey) : targetFolderId;
      if (parentId && !nextFolders.some(folder => folder.id === parentId)) throw new Error('搬移檔中的資料夾位置無效。');
      const parentDepth = parentId ? folderDepthById.get(parentId) || 0 : 0;
      if (parentDepth + 1 > MAX_FOLDERS) throw new Error(`匯入後會超過 ${MAX_FOLDERS} 層資料夾限制，請改選較上層的位置或減少匯入層級。`);
      let folder = nextFolders.find(item => item.parentId === (parentId || null) && item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
      if (!folder) {
        const iconId = getFolderIcon(record.iconId || DEFAULT_FOLDER_ICON).id;
        const siblings = nextFolders.filter(item => item.parentId === (parentId || null));
        const isFavorite = record.isFavorite === true && nextFavoriteOrder < MAX_FAVORITE_FOLDERS;
        folder = { id: `${makeId('folder')}--icon-${iconId}`, name, parentId: parentId || null, sortOrder: siblings.length, isFavorite, favoriteOrder: isFavorite ? nextFavoriteOrder++ : null, createdAt: now, updatedAt: now };
        nextFolders.push(folder);
        folderDepthById.set(folder.id, parentDepth + 1);
        foldersAdded += 1;
      }
      folderIds.set(key, folder.id);
    }

    const knownUrls = new Set(nextBookmarks.map(item => item.normalizedUrl).filter(Boolean));
    let favoriteCount = nextBookmarks.filter(item => !item.deletedAt && item.isFavorite).length;
    let added = 0;
    let skipped = 0;
    let failed = 0;
    const orderedBookmarks = bookmarks.map((record, index) => ({ record, index })).sort((a, b) => {
      const aFavorite = Boolean(a.record?.isFavorite);
      const bFavorite = Boolean(b.record?.isFavorite);
      if (aFavorite !== bFavorite) return Number(bFavorite) - Number(aFavorite);
      if (aFavorite && bFavorite) return (Number(a.record.favoriteOrder) || 0) - (Number(b.record.favoriteOrder) || 0) || a.index - b.index;
      return a.index - b.index;
    });
    for (const { record } of orderedBookmarks) {
      const parsed = normalizeUrlInput(record?.url);
      if (!parsed) { failed += 1; continue; }
      if (knownUrls.has(parsed.normalizedUrl)) { skipped += 1; continue; }
      const sourceFolderKey = record.folderKey ? String(record.folderKey) : '';
      if (sourceFolderKey && !folderIds.has(sourceFolderKey)) { failed += 1; continue; }
      const tags = [...new Set((Array.isArray(record.tags) ? record.tags : []).map(tag => String(tag || '').trim()).filter(Boolean))].slice(0, 20).map(tag => tag.slice(0, 50));
      const folderId = sourceFolderKey ? folderIds.get(sourceFolderKey) : (targetFolderId || null);
      const importedDeletedAt = Number(record.deletedAt);
      const importedDeleteExpiresAt = Number(record.deleteExpiresAt);
      const isTrashed = Number.isSafeInteger(importedDeletedAt) && importedDeletedAt > 0
        && Number.isSafeInteger(importedDeleteExpiresAt) && importedDeleteExpiresAt === importedDeletedAt + 30 * DAY;
      if (record.deletedAt != null && !isTrashed) { failed += 1; continue; }
      const deletedAt = isTrashed ? importedDeletedAt : null;
      const deleteExpiresAt = isTrashed ? importedDeleteExpiresAt : null;
      const source = ['manual', 'browser-import'].includes(record.source) ? record.source : 'browser-import';
      const preserveHistory = record.preserveHistory === true;
      const archivedCreatedAt = Number(record.createdAt);
      const createdAt = preserveHistory && record.createdAt != null && Number.isSafeInteger(archivedCreatedAt) && archivedCreatedAt >= 0 && archivedCreatedAt <= now + 300000 ? archivedCreatedAt : now;
      const archivedLastOpenedAt = Number(record.lastOpenedAt);
      const lastOpenedAt = preserveHistory && record.lastOpenedAt != null && Number.isSafeInteger(archivedLastOpenedAt) && archivedLastOpenedAt >= 0 && archivedLastOpenedAt <= now + 300000 ? archivedLastOpenedAt : null;
      const isFavorite = !isTrashed && Boolean(record.isFavorite) && favoriteCount < MAX_FAVORITES;
      const favoriteOrder = isFavorite ? favoriteCount++ : null;
      const archivedOpenCount = Number(record.openCount);
      nextBookmarks.unshift({
        id: makeId('bookmark'),
        url: parsed.url,
        normalizedUrl: parsed.normalizedUrl,
        title: String(record.title || parsed.hostname).trim().slice(0, 200) || parsed.hostname,
        folderId,
        tags,
        notes: String(record.notes || '').slice(0, 5000),
        isFavorite,
        favoriteOrder,
        source,
        createdAt,
        updatedAt: now,
        lastOpenedAt,
        openCount: preserveHistory && Number.isSafeInteger(archivedOpenCount) && archivedOpenCount >= 0 ? Math.min(archivedOpenCount, 10000000) : 0,
        deletedAt,
        deleteExpiresAt,
      });
      knownUrls.add(parsed.normalizedUrl);
      added += 1;
    }

    if (foldersAdded || added) {
      data = { folders: nextFolders, bookmarks: nextBookmarks };
      await persist();
    }
    return { added, skipped, failed, foldersAdded };
  },
};
