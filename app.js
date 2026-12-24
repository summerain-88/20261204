import { escapeHtml as esc, formatDate, folderDepth, folderDescendants, folderPath, getFolderIcon, getFolderIconId, FOLDER_ICONS, DEFAULT_FOLDER_ICON, normalizeUrlInput, parseBookmarkHtml, shortDate, splitImportedPath, TRASH_DAYS, MAX_FAVORITES, MAX_FOLDERS } from './src/core.js?v=folder-icon-order-20261214';
import { auth, googleProvider, onAuthStateChanged, signInWithPopup, signOut } from './src/firebase.js?v=folder-tags-favorites-20261214';
import { firebaseStore } from './src/firebase-store.js?v=favorite-folders-cloud-20261219';

const $ = selector => document.querySelector(selector);
function setMobileMenuOpen(open) {
  $('#sidebar').classList.toggle('open', open);
  $('#mobileMenu').textContent = open ? '×' : '☰';
  $('#mobileMenu').setAttribute('aria-expanded', String(open));
  $('#mobileMenu').setAttribute('aria-label', open ? '關閉導覽選單' : '開啟導覽選單');
  $('#mobileMenuBackdrop')?.classList.toggle('hidden', !open);
}
const state = { user: null, folders: [], bookmarks: [], view: 'home', folderId: null, query: '', searchFields: { title: true, url: true, folder: true, subfolder: true, tag: true, notes: true }, sortBy: 'tag', folderSortBy: 'custom', reorderingFavorites: false, selectionMode: false, selectedBookmarkIds: new Set(), selectedFolderIds: new Set(), visibleBookmarkIds: [], visibleFolderIds: [], toastTimer: null, toastUndoAction: null, nestVisitToken: 0, nestSceneCacheKey: '', nestSceneBookmarkIds: [], nestSceneSlotIndexes: [], nest3dCleanup: null };
const DAY = 86400000;
const MAX_FAVORITE_FOLDERS = 5;
const WEATHER_LOCATION_KEY = 'shiye-weather-location-v1';
const WEATHER_CACHE_KEY = 'shiye-weather-cache-v1';
const WEATHER_CACHE_TTL = 3 * 60 * 60 * 1000;
const APP_HISTORY_KEY = 'shiyeAppNavigation';
const LOCAL_FOLDER_COVER_DB = 'shiye-local-folder-icons';
const LOCAL_FOLDER_COVER_STORE = 'icons';
const LOCAL_FOLDER_COVER_LIMIT = 5 * 1024 * 1024;
let localFolderCoverDbPromise = null;
let pendingFolderCoverCrop = null;
let pendingFolderCoverPreviewUrl = null;
let pendingFolderCoverRemoval = false;
let folderCoverEditorVersion = 0;
const folderCoverBlobs = new Map();
const folderCoverUrls = new Map();
const folderCoverSourceBlobs = new Map();
const folderCoverSourceIsOriginal = new Map();
const folderCoverCropSourceBlobs = new Map();
const folderCoverCropRects = new Map();
const DEFAULT_PREFERENCES = { theme: 'light', palette: 'lavender', density: 'comfortable', homeDisplayMode: 'card', displayMode: 'card', bookmarkColumns: 'auto', folderColumns: 'auto', fontSize: 'normal', reminderDays: 90, reminderMode: 'oldest', anniversaryYears: '5' };
let preferences = { ...DEFAULT_PREFERENCES };
let weatherSearchResults = [];
let pendingWeatherCity = null;
let weatherLoadingCityId = '';
let weatherFailedCityId = '';
let weatherRequestVersion = 0;
let siteTourStep = 0;
let siteTourOpenTimer = null;
let siteTourHighlightIndex = 0;
let siteTourHighlightTimer = null;
let siteTourReturnState = null;
const SITE_TOUR_SEEN_KEY = 'shiye-site-tour-seen-v1';
const SITE_TOUR_STEPS = [
  { icon: 'home', view: 'home', title: '首頁快速導覽', highlights: [
    { target: '.favorite-folder-subsection', label: '常用資料夾', point: '常用資料夾：從資料夾的「⋮」加入，最多 5 個，並會與帳號同步。' },
    { target: '.favorite-bookmark-subsection', label: '常用網頁', point: '常用網頁：可加入首頁並調整順序，最多 10 個。' },
    { target: '.recent-opened-section .section-heading', label: '最近開啟', point: '最近開啟：列出最近從拾頁開啟的網頁。' },
    { target: '.home-lower-grid > .recent-section:not(.recent-opened-section) .section-heading', label: '最近收藏', point: '最近收藏：可快速找回最近加入的網頁。' },
    { target: '.quick-categories .section-heading', label: '快速前往分類', point: '快速前往分類：列出最近建立的五個資料夾。', requiresFolders: true }
  ] },
  { icon: 'add', view: 'home', target: '#toolbar [data-action="add-unified"]', title: '收藏網頁或建立資料夾', points: ['按「新增網頁/資料夾」切換表單。', '網頁可填網址、名稱、資料夾、標籤和備註。'] },
  { icon: 'all', view: 'all', target: '#sidebar [data-view="all"]', mobileTarget: '#mobileBottomNav [data-view="all"]', title: '用資料夾與標籤整理', points: ['「所有網頁」可瀏覽資料夾和收藏；在資料夾內按「新增網頁/資料夾」可建立子資料夾，最多兩層。', '資料夾的「⋮」可編輯、刪除、匯出或加入首頁常用；標籤用來描述主題，不會建立子資料夾。'] },
  { icon: 'search', view: 'all', target: '.search-box', title: '搜尋和排序，快速找回收藏', points: ['可搜尋名稱、網址、資料夾、標籤或備註。', '也能篩選搜尋範圍，或調整網頁與資料夾排序。'] },
  { icon: 'memories', view: 'memories', target: '.memory-heading h2', title: '回憶曾經收藏的網頁', points: ['列出超過設定天數未開啟的收藏，最多 5 個；按「調整提醒」可選天數與挑選方式（依最久未開啟或隨機挑選）。', '也能回顧歷史上的今天；提醒只會出現在此頁。'] },
  { icon: 'trash', view: 'trash', target: '.trash-notice', title: '需要時從回收桶還原', points: ['刪除的網頁會保留 30 天。', '期限內可還原，也可立即永久刪除。'] },
  { icon: 'settings', view: 'settings', target: '.appearance-settings-card .settings-card-header', mobileTarget: '#sidebar [data-view="settings"]', mobileOpenSidebar: true, title: '依照習慣調整拾頁', points: ['手機可從右上角選單進入「偏好設定」，電腦可從側欄進入；這裡能調整主題、字體、排列方式和回憶提醒。', '也能管理資料夾及下載收藏備份。'] },
  { icon: 'faq', view: 'faq', target: '#faqSearchInput', mobileTarget: '#sidebar [data-view="faq"]', mobileOpenSidebar: true, title: '找不到操作方式時', points: ['常見問題依功能分類，也可搜尋關鍵字。', '手機可從右上角選單進入常見問題；網站導覽可從側欄再次開啟，桌面版也可從「使用小提醒」前往。'] }
];
let activeSiteTourSteps = SITE_TOUR_STEPS;
const PALETTE_THEME_COLORS = { ocean: '#1c5063', lavender: '#4d3d63', rose: '#70404f', amber: '#765333', forest: '#173f35', slate: '#494949', coral: '#70405f' };
const WEATHER_CITY_PRESETS = [
  ['tw-keelung', '基隆市', 25.1276, 121.7392], ['tw-taipei', '臺北市', 25.033, 121.5654],
  ['tw-new-taipei', '新北市', 25.0169, 121.4628], ['tw-taoyuan', '桃園市', 24.9937, 121.301],
  ['tw-hsinchu-city', '新竹市', 24.8138, 120.9675], ['tw-hsinchu-county', '新竹縣', 24.8392, 121.0177],
  ['tw-miaoli', '苗栗縣', 24.5602, 120.8214], ['tw-taichung', '臺中市', 24.1477, 120.6736],
  ['tw-changhua', '彰化縣', 24.0747, 120.5384], ['tw-nantou', '南投縣', 23.9609, 120.9719],
  ['tw-yunlin', '雲林縣', 23.7092, 120.4313], ['tw-chiayi-city', '嘉義市', 23.4801, 120.4491],
  ['tw-chiayi-county', '嘉義縣', 23.4594, 120.332], ['tw-tainan', '臺南市', 22.9999, 120.2269],
  ['tw-kaohsiung', '高雄市', 22.6273, 120.3014], ['tw-pingtung', '屏東縣', 22.5519, 120.5487],
  ['tw-yilan', '宜蘭縣', 24.7021, 121.7378], ['tw-hualien', '花蓮縣', 23.9871, 121.6015],
  ['tw-taitung', '臺東縣', 22.7972, 121.0714], ['tw-penghu', '澎湖縣', 23.5711, 119.5793],
  ['tw-kinmen', '金門縣', 24.4493, 118.3767], ['tw-lienchiang', '連江縣', 26.1605, 119.9517]
].map(([id, name, latitude, longitude]) => ({ id, name, latitude, longitude, country: '臺灣' }));

function siteTourSeenKey(uid = state.user?.uid) { return `${SITE_TOUR_SEEN_KEY}-${uid || 'unknown'}`; }
function hasSeenSiteTour(uid) {
  try { return localStorage.getItem(siteTourSeenKey(uid)) === '1'; }
  catch { return false; }
}
function markSiteTourSeen(uid = state.user?.uid) {
  try { localStorage.setItem(siteTourSeenKey(uid), '1'); }
  catch { }
}

function siteTourHighlights(step = activeSiteTourSteps[siteTourStep]) {
  return (step.highlights || []).filter(highlight => !highlight.requiresFolders || state.folders.length > 0);
}

function siteTourIconMarkup(step) {
  const sourceSelectors = {
    home: '#sidebar [data-view="home"] .nav-icon',
    add: '#toolbar .plus',
    all: '#sidebar [data-view="all"] .nav-icon',
    search: '.search-icon',
    memories: '#sidebar [data-view="memories"] .nav-icon',
    trash: '#sidebar [data-view="trash"] .nav-icon',
    settings: '#sidebar [data-view="settings"] .nav-icon',
    faq: '#sidebar [data-view="faq"] .nav-icon'
  };
  const source = document.querySelector(sourceSelectors[step.icon]);
  const svg = source?.querySelector('svg');
  return svg ? svg.outerHTML : `<span>${esc(source?.textContent.trim() || '')}</span>`;
}

function renderSiteTourStep() {
  const step = activeSiteTourSteps[siteTourStep];
  const highlights = siteTourHighlights(step);
  const points = highlights.length ? [highlights[siteTourHighlightIndex % highlights.length].point] : step.points;
  const isFirst = siteTourStep === 0;
  const isLast = siteTourStep === activeSiteTourSteps.length - 1;
  return `<div class="site-tour-topline"><span class="modal-kicker">FIRST VISIT GUIDE</span><button class="close-modal" data-action="tour-close" aria-label="關閉網站導覽">×</button></div>
    <div class="site-tour-progress" aria-label="第 ${siteTourStep + 1} 步，共 ${activeSiteTourSteps.length} 步"><span style="width:${((siteTourStep + 1) / activeSiteTourSteps.length) * 100}%"></span></div>
    <div class="site-tour-count">網站導覽　${String(siteTourStep + 1).padStart(2, '0')} / ${String(activeSiteTourSteps.length).padStart(2, '0')}</div>
    <div class="site-tour-content" aria-live="polite"><div class="site-tour-icon" aria-hidden="true">${siteTourIconMarkup(step)}</div><h2 id="modalTitle">${step.title}</h2>${highlights.length ? `<div class="site-tour-highlight-caption" id="siteTourHighlightCaption">正在框選：${highlights[siteTourHighlightIndex % highlights.length].label}</div>` : ''}<ul id="siteTourPoints">${points.map(point => `<li>${esc(point)}</li>`).join('')}</ul></div>
    <div class="site-tour-actions"><button class="secondary-button" data-action="tour-previous" ${isFirst ? 'disabled' : ''}>上一步</button><button class="text-link site-tour-skip" data-action="tour-close">略過導覽</button><button class="primary-button" data-action="tour-next" data-initial-focus>${isLast ? '完成導覽' : '下一步'}</button></div>`;
}

function setSiteTourPage() {
  const step = activeSiteTourSteps[siteTourStep];
  const wasModalLocked = document.body.classList.contains('modal-open');
  if (wasModalLocked) document.body.classList.remove('modal-open');
  state.view = step.view;
  state.folderId = null;
  state.query = '';
  state.selectionMode = false;
  state.reorderingFavorites = false;
  resetSearchFilters();
  $('#searchInput').value = '';
  setMobileMenuOpen(false);
  render();
  if (window.matchMedia('(max-width: 850px)').matches && step.mobileOpenSidebar) setMobileMenuOpen(true);
  window.scrollTo({ top: 0, behavior: 'instant' });
  scrollSiteTourTargetIntoView();
  if (wasModalLocked) document.body.classList.add('modal-open');
}

function siteTourTarget(step = activeSiteTourSteps[siteTourStep]) {
  const highlights = siteTourHighlights(step);
  const activeHighlight = highlights.length ? highlights[siteTourHighlightIndex % highlights.length] : null;
  const selector = window.matchMedia('(max-width: 850px)').matches && step.mobileTarget ? step.mobileTarget : activeHighlight?.target || step.target;
  return document.querySelector(selector) || document.querySelector('#pageTitle');
}

function scrollSiteTourTargetIntoView() {
  const wasModalLocked = document.body.classList.contains('modal-open');
  if (wasModalLocked) document.body.classList.remove('modal-open');
  const step = activeSiteTourSteps[siteTourStep];
  if ((window.matchMedia('(max-width: 850px)').matches && step.mobileTarget) || step.target === '.search-box' || step.target?.startsWith('#sidebar')) {
    if (wasModalLocked) document.body.classList.add('modal-open');
    return;
  }
  const target = siteTourTarget(step);
  const targetRect = target.getBoundingClientRect();
  const topbarBottom = $('.topbar').getBoundingClientRect().bottom;
  const mobile = window.matchMedia('(max-width: 650px)').matches;
  if (mobile) {
    const bottomLimit = $('#mobileBottomNav').getBoundingClientRect().top - 10;
    if (targetRect.top >= topbarBottom + 8 && targetRect.bottom <= bottomLimit) {
      if (wasModalLocked) document.body.classList.add('modal-open');
      return;
    }
    const safeSpace = Math.max(80, bottomLimit - topbarBottom - targetRect.height - 18);
    const desiredTop = topbarBottom + 10 + Math.max(0, Math.min(safeSpace / 2, window.innerHeight * 0.3));
    window.scrollBy({ top: targetRect.top - desiredTop, behavior: 'instant' });
  } else {
    const modal = $('#modal');
    const mainRect = $('.main-content').getBoundingClientRect();
    const modalRect = modal.classList.contains('site-tour-modal')
      ? modal.getBoundingClientRect()
      : { left: mainRect.left + 14, right: mainRect.left + 404, top: window.innerHeight - 264, bottom: window.innerHeight - 14 };
    const overlapsTourCardHorizontally = targetRect.right > modalRect.left && targetRect.left < modalRect.right;
    const viewportTop = topbarBottom + 8;
    const viewportBottom = window.innerHeight - 8;
    const maxTop = Math.max(viewportTop, viewportBottom - targetRect.height);
    let desiredTop = Math.min(Math.max(targetRect.top, viewportTop), maxTop);
    if (overlapsTourCardHorizontally && desiredTop + targetRect.height > modalRect.top - 12 && desiredTop < modalRect.bottom + 12) {
      const aboveCardTop = modalRect.top - targetRect.height - 12;
      const belowCardTop = modalRect.bottom + 12;
      if (aboveCardTop >= viewportTop && aboveCardTop <= maxTop) {
        desiredTop = aboveCardTop;
      } else if (belowCardTop >= viewportTop && belowCardTop <= maxTop) {
        desiredTop = belowCardTop;
      } else {
        const clearances = [viewportTop, maxTop].map(candidate => ({
          top: candidate,
          overlap: Math.max(0, Math.min(candidate + targetRect.height, modalRect.bottom + 12) - Math.max(candidate, modalRect.top - 12))
        }));
        desiredTop = clearances.sort((a, b) => a.overlap - b.overlap || Math.abs(targetRect.top - a.top) - Math.abs(targetRect.top - b.top))[0].top;
      }
    }
    const scrollDelta = targetRect.top - desiredTop;
    if (Math.abs(scrollDelta) > 1) window.scrollBy({ top: scrollDelta, behavior: 'instant' });
  }
  if (wasModalLocked) document.body.classList.add('modal-open');
}

function startSiteTourHighlightAnimation() {
  window.clearInterval(siteTourHighlightTimer);
  siteTourHighlightTimer = null;
  siteTourHighlightIndex = 0;
  const step = activeSiteTourSteps[siteTourStep];
  const highlights = siteTourHighlights(step);
  if (highlights.length < 2) return;
  siteTourHighlightTimer = window.setInterval(() => {
    if (document.hidden) return;
    siteTourHighlightIndex = (siteTourHighlightIndex + 1) % highlights.length;
    const highlight = highlights[siteTourHighlightIndex];
    const caption = $('#siteTourHighlightCaption');
    if (caption) caption.textContent = `正在框選：${highlight.label}`;
    const points = $('#siteTourPoints');
    if (points) points.innerHTML = `<li>${esc(highlight.point)}</li>`;
    scrollSiteTourTargetIntoView();
    window.requestAnimationFrame(() => {
      if ($('#modal').classList.contains('site-tour-modal')) positionSiteTour();
    });
  }, 2200);
}

function positionSiteTour() {
  const backdrop = $('#modalBackdrop');
  const modal = $('#modal');
  const target = siteTourTarget();
  backdrop.classList.add('tour-active');
  const targetRect = target.getBoundingClientRect();
  const padding = 8;
  const width = Math.min(targetRect.width + padding * 2, window.innerWidth - 8);
  const height = Math.min(targetRect.height + padding * 2, window.innerHeight - 8);
  const frame = {
    left: Math.max(4, Math.min(targetRect.left - padding, window.innerWidth - width - 4)),
    top: Math.max(4, Math.min(targetRect.top - padding, window.innerHeight - height - 4)),
    width,
    height
  };
  frame.right = frame.left + frame.width;
  frame.bottom = frame.top + frame.height;
  let spotlight = $('#siteTourSpotlight');
  if (!spotlight) {
    spotlight = document.createElement('div');
    spotlight.id = 'siteTourSpotlight';
    spotlight.className = 'site-tour-spotlight';
    spotlight.setAttribute('aria-hidden', 'true');
    backdrop.insertBefore(spotlight, modal);
  }
  const dimmerNames = ['top', 'bottom', 'left', 'right'];
  const dimmers = dimmerNames.map(name => {
    let element = $(`#siteTourDimmer-${name}`);
    if (!element) {
      element = document.createElement('div');
      element.id = `siteTourDimmer-${name}`;
      element.className = 'site-tour-dimmer';
      element.setAttribute('aria-hidden', 'true');
      backdrop.insertBefore(element, spotlight);
    }
    return element;
  });
  Object.assign(spotlight.style, {
    left: `${frame.left}px`,
    top: `${frame.top}px`,
    width: `${frame.width}px`,
    height: `${frame.height}px`
  });
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const rectangles = [
    { left: 0, top: 0, width: viewportWidth, height: frame.top },
    { left: 0, top: frame.bottom, width: viewportWidth, height: Math.max(0, viewportHeight - frame.bottom) },
    { left: 0, top: frame.top, width: frame.left, height: frame.height },
    { left: frame.right, top: frame.top, width: Math.max(0, viewportWidth - frame.right), height: frame.height }
  ];
  dimmers.forEach((element, index) => Object.assign(element.style, {
    left: `${rectangles[index].left}px`,
    top: `${rectangles[index].top}px`,
    width: `${rectangles[index].width}px`,
    height: `${rectangles[index].height}px`
  }));

  const panelRect = modal.getBoundingClientRect();
  const margin = 14;
  const clampLeft = value => Math.max(margin, Math.min(value, viewportWidth - panelRect.width - margin));
  const clampTop = value => Math.max(margin, Math.min(value, viewportHeight - panelRect.height - margin));
  const mobile = window.matchMedia('(max-width: 650px)').matches;
  if (!mobile) {
    const mainRect = $('.main-content').getBoundingClientRect();
    modal.style.left = `${clampLeft(mainRect.left + 14)}px`;
    modal.style.top = `${clampTop(viewportHeight - panelRect.height - margin)}px`;
    return;
  }
  const gap = 16;
  const candidates = [[margin, frame.top - panelRect.height - gap], [margin, frame.bottom + gap]];
  const placed = candidates.map(([x, y]) => {
    const left = clampLeft(x);
    const top = clampTop(y);
    const overlapWidth = Math.max(0, Math.min(left + panelRect.width, frame.right) - Math.max(left, frame.left));
    const overlapHeight = Math.max(0, Math.min(top + panelRect.height, frame.bottom) - Math.max(top, frame.top));
    const overlap = overlapWidth * overlapHeight;
    const dx = Math.max(frame.left - (left + panelRect.width), left - frame.right, 0);
    const dy = Math.max(frame.top - (top + panelRect.height), top - frame.bottom, 0);
    return { left, top, score: overlap * 1000 + dx + dy };
  }).sort((a, b) => a.score - b.score)[0];
  modal.style.left = `${placed.left}px`;
  modal.style.top = `${placed.top}px`;
}

function restoreSiteTourPage() {
  if (!siteTourReturnState) return null;
  state.view = siteTourReturnState.view;
  state.folderId = siteTourReturnState.folderId;
  state.query = siteTourReturnState.query;
  state.searchFields = { ...siteTourReturnState.searchFields };
  state.selectionMode = siteTourReturnState.selectionMode;
  state.selectedBookmarkIds = new Set(siteTourReturnState.selectedBookmarkIds);
  state.selectedFolderIds = new Set(siteTourReturnState.selectedFolderIds);
  state.reorderingFavorites = siteTourReturnState.reorderingFavorites;
  const scrollY = siteTourReturnState.scrollY;
  $('#searchInput').value = state.query;
  siteTourReturnState = null;
  render();
  return scrollY;
}

function showSiteTour() {
  siteTourReturnState = {
    view: state.view,
    folderId: state.folderId,
    query: state.query,
    searchFields: { ...state.searchFields },
    selectionMode: state.selectionMode,
    selectedBookmarkIds: new Set(state.selectedBookmarkIds),
    selectedFolderIds: new Set(state.selectedFolderIds),
    reorderingFavorites: state.reorderingFavorites,
    scrollY: window.scrollY
  };
  siteTourStep = 0;
  siteTourHighlightIndex = 0;
  activeSiteTourSteps = SITE_TOUR_STEPS.filter(step => !step.requiresFolders || state.folders.length > 0);
  markSiteTourSeen();
  if (!$('#modalBackdrop').classList.contains('hidden') && !$('#modal').classList.contains('site-tour-modal')) closeModal();
  document.body.classList.add('site-tour-open');
  setSiteTourPage();
  showModal(renderSiteTourStep());
  $('#modal').classList.add('site-tour-modal');
  startSiteTourHighlightAnimation();
  positionSiteTour();
  scrollSiteTourTargetIntoView();
  positionSiteTour();
  $('#modal').querySelector('[data-action="tour-next"]')?.focus();
}

function updateSiteTour() {
  siteTourHighlightIndex = 0;
  setSiteTourPage();
  const modal = $('#modal');
  modal.innerHTML = renderSiteTourStep();
  modal.classList.add('site-tour-modal');
  modal.style.left = '';
  modal.style.top = '';
  startSiteTourHighlightAnimation();
  positionSiteTour();
  scrollSiteTourTargetIntoView();
  positionSiteTour();
  modal.querySelector('[data-action="tour-next"]')?.focus();
}

function closeSiteTour() {
  markSiteTourSeen();
  window.clearInterval(siteTourHighlightTimer);
  siteTourHighlightTimer = null;
  const scrollY = restoreSiteTourPage();
  setMobileMenuOpen(false);
  closeModal();
  if (scrollY !== null) window.scrollTo({ top: scrollY, behavior: 'instant' });
}

function loadPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(`shiye-preferences-v1-${state.user?.uid || 'demo-user-01'}`) || '{}');
    preferences = { ...DEFAULT_PREFERENCES, ...saved };
    if (preferences.palette === 'sage') preferences.palette = 'lavender';
    delete preferences.seasonalAtmosphere;
  } catch { preferences = { ...DEFAULT_PREFERENCES }; }
  applyPreferences();
}

function savePreferences() {
  localStorage.setItem(`shiye-preferences-v1-${state.user?.uid || 'demo-user-01'}`, JSON.stringify(preferences));
  applyPreferences();
}

function folderSortStorageKey() { return `shiye-folder-sort-v1-${state.user?.uid || 'demo-user-01'}`; }
function loadFolderSort() {
  try {
    const saved = localStorage.getItem(folderSortStorageKey());
    return ['name', 'newest', 'oldest'].includes(saved) ? saved : 'custom';
  } catch { return 'custom'; }
}

function compareFolderOrder(a, b) {
  if (state.folderSortBy === 'name') return a.name.localeCompare(b.name, 'zh-Hant') || a.sortOrder - b.sortOrder;
  if (state.folderSortBy === 'newest') return (b.createdAt || 0) - (a.createdAt || 0) || a.sortOrder - b.sortOrder;
  if (state.folderSortBy === 'oldest') return (a.createdAt || 0) - (b.createdAt || 0) || a.sortOrder - b.sortOrder;
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'zh-Hant');
}

function applyPreferences() {
  document.documentElement.dataset.theme = preferences.theme;
  document.documentElement.dataset.palette = preferences.palette;
  document.documentElement.dataset.density = preferences.density;
  document.documentElement.dataset.displayMode = preferences.displayMode;
  document.documentElement.dataset.bookmarkColumns = ['2', '3', '4', '5'].includes(String(preferences.bookmarkColumns)) ? String(preferences.bookmarkColumns) : 'auto';
  document.documentElement.dataset.folderColumns = ['2', '3', '4', '5'].includes(String(preferences.folderColumns)) ? String(preferences.folderColumns) : 'auto';
  const themeToggle = $('#themeToggle');
  if (themeToggle) {
    const nextThemeLabel = preferences.theme === 'dark' ? '淺色' : '深色';
    themeToggle.setAttribute('aria-label', `切換至${nextThemeLabel}模式`);
    themeToggle.title = `切換至${nextThemeLabel}模式`;
    themeToggle.innerHTML = preferences.theme === 'dark'
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2m10-10h-2M4 12H2m17.07-7.07-1.41 1.41M6.34 17.66l-1.41 1.41m14.14 0-1.41-1.41M6.34 6.34 4.93 4.93"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.2A8.5 8.5 0 0 1 8.8 3.8a8.5 8.5 0 1 0 11.4 11.4Z"/></svg>';
  }
  const palette = Object.prototype.hasOwnProperty.call(PALETTE_THEME_COLORS, preferences.palette) ? preferences.palette : 'lavender';
  document.querySelectorAll('.sidebar-brand-icon').forEach(brandIcon => {
    brandIcon.src = `./assets/brand/${palette}-full.png`;
  });
  const manifest = $('#appManifest');
  if (manifest) manifest.href = `./manifest-${palette}.webmanifest`;
  const appleTouchIcon = $('#appleTouchIcon');
  if (appleTouchIcon) appleTouchIcon.href = `./assets/brand/${palette}-apple-180.png`;
  const themeColor = $('#pageThemeColor');
  if (themeColor) themeColor.content = PALETTE_THEME_COLORS[palette];
  const fontScales = { small: '0.9', normal: '1', large: '1.15' };
  document.documentElement.style.setProperty('--font-scale', fontScales[preferences.fontSize] || '1');
}

function reminderItems() {
  const cutoff = Date.now() - Number(preferences.reminderDays) * DAY;
  const candidates = activeBookmarks().filter(item => (item.lastOpenedAt || item.createdAt || Date.now()) <= cutoff);
  if (preferences.reminderMode === 'random') {
    for (let index = candidates.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
    }
    return candidates.slice(0, 5);
  }
  return candidates.sort((a, b) => (a.lastOpenedAt || a.createdAt) - (b.lastOpenedAt || b.createdAt)).slice(0, 5);
}

function toast(message, kind = 'success', undoAction = null) {
  const element = $('#toast');
  const messageElement = $('#toastMessage');
  const undoButton = $('#toastUndo');
  if (messageElement) messageElement.textContent = message;
  else element.textContent = message;
  element.dataset.kind = kind;
  element.classList.add('show');
  state.toastUndoAction = undoAction;
  if (undoButton) {
    undoButton.classList.toggle('hidden', !undoAction);
    undoButton.disabled = false;
    undoButton.textContent = '復原';
    undoButton.onclick = undoAction ? async () => {
      if (state.toastUndoAction !== undoAction) return;
      clearTimeout(state.toastTimer);
      undoButton.disabled = true;
      undoButton.textContent = '復原中…';
      try {
        await undoAction();
        toastSynced('已復原');
      } catch (error) {
        toast(error.message || '復原失敗，請重新整理後再試。', 'error');
      }
    } : null;
  }
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    element.classList.remove('show');
    state.toastUndoAction = null;
    if (undoButton) {
      undoButton.classList.add('hidden');
      undoButton.onclick = null;
    }
  }, undoAction ? 8000 : 3200);
}

function toastSynced(message, kind = 'success') {
  toast(`${message} · 已同步至 Firebase`, kind);
}

function toastSyncedWithUndo(message, undoAction) {
  toast(`${message} · 已同步至 Firebase`, 'success', undoAction);
}

function bookmarkTrashSnapshot(item) {
  return {
    id: item.id,
    folderId: item.folderId || null,
    isFavorite: Boolean(item.isFavorite),
    favoriteOrder: item.favoriteOrder ?? null,
  };
}

async function copyBookmarkLink(id) {
  const item = getBookmark(id);
  if (!item) return;
  let copied = false;
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(item.url);
      copied = true;
    }
  } catch { /* Fall back to the legacy copy method below. */ }
  if (!copied) {
    const field = document.createElement('textarea');
    field.value = item.url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.top = '0';
    field.style.left = '-9999px';
    document.body.append(field);
    field.select();
    try { copied = document.execCommand('copy'); } catch { copied = false; }
    field.remove();
  }
  if (copied) {
    toast('網頁連結已複製。');
    return;
  }
  showModal(`${modalHeader('COPY LINK', '複製網頁連結', '請長按下方網址並選擇「複製」。')}<div class="form-field"><label for="copyLinkFallback">網頁網址</label><input id="copyLinkFallback" type="text" readonly value="${esc(item.url)}"></div>`, false);
  const fallback = $('#copyLinkFallback');
  fallback?.focus();
  fallback?.select();
}

function setBusy(button, busy, busyText = '處理中…') {
  if (!button) return;
  if (busy) {
    button.dataset.originalText = button.textContent;
    button.textContent = busyText;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

const embeddedBrowser = /Line\//i.test(navigator.userAgent)
  ? 'LINE'
  : /FBAN|FBAV|Instagram|MicroMessenger|TikTok|Twitter|LinkedInApp|Pinterest|Snapchat|;\s*wv\)/i.test(navigator.userAgent)
    ? '其他 App'
    : '';

function showAuthBrowserNotice(source = embeddedBrowser) {
  const notice = $('#authBrowserNotice');
  if (!notice) return;
  const title = $('#authBrowserNoticeTitle');
  const text = $('#authBrowserNoticeText');
  if (title) title.textContent = '請改用 Safari 或 Chrome 登入';
  if (text) text.textContent = source === 'LINE'
    ? 'LINE 內建瀏覽器可能會阻擋 Google 登入。點右上角「⋯」，選「在瀏覽器開啟」後再登入。'
    : '目前的 App 內建瀏覽器可能會阻擋 Google 登入。請從右上角選擇「在瀏覽器開啟」，再用 Safari 或 Chrome 登入。';
  notice.classList.remove('hidden');
}

if (embeddedBrowser) showAuthBrowserNotice(embeddedBrowser);

function activeBookmarks() { return state.bookmarks.filter(item => !item.deletedAt); }
function trashedBookmarks() { return state.bookmarks.filter(item => item.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt); }
function favoriteBookmarks() { return activeBookmarks().filter(item => item.isFavorite).sort((a, b) => (a.favoriteOrder ?? 999) - (b.favoriteOrder ?? 999)); }
function favoriteFolders() { return state.folders.filter(folder => folder.isFavorite).sort((a, b) => (a.favoriteOrder ?? 999) - (b.favoriteOrder ?? 999)); }
function getBookmark(id) { return state.bookmarks.find(item => item.id === id); }
function getFolder(id) { return state.folders.find(folder => folder.id === id); }
function folderIconEmoji(folder) { return getFolderIcon(getFolderIconId(folder)).emoji; }
const DEFAULT_FOLDER_SVG = '<svg class="folder-icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2.5 2.5h6A2.5 2.5 0 0 1 21 10v8.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5z"/></svg>';
function folderIconMarkup(iconId) { return iconId === DEFAULT_FOLDER_ICON ? DEFAULT_FOLDER_SVG : getFolderIcon(iconId).emoji; }
function folderIconClass(iconId) { return iconId === DEFAULT_FOLDER_ICON ? ' folder-icon-default' : ''; }
function folderIconForFolder(folder) { return folderIconMarkup(getFolderIconId(folder)); }
function openLocalFolderCoverDb() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('這個瀏覽器不支援本機圖片儲存。'));
  if (!localFolderCoverDbPromise) localFolderCoverDbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(LOCAL_FOLDER_COVER_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(LOCAL_FOLDER_COVER_STORE, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('無法開啟本機圖片儲存空間。'));
  });
  return localFolderCoverDbPromise;
}
function indexedDbRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('本機圖片讀取失敗。'));
  });
}
function indexedDbTransactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('本機圖片儲存失敗。'));
    transaction.onabort = () => reject(transaction.error || new Error('本機圖片儲存已取消。'));
  });
}
async function loadLocalFolderCovers(uid) {
  try {
    const db = await openLocalFolderCoverDb();
    const readTransaction = db.transaction(LOCAL_FOLDER_COVER_STORE, 'readonly');
    const rows = await indexedDbRequest(readTransaction.objectStore(LOCAL_FOLDER_COVER_STORE).getAll());
    const validFolderIds = new Set(state.folders.map(folder => folder.id));
    const userRows = rows.filter(row => row.uid === uid);
    const staleKeys = userRows.filter(row => !validFolderIds.has(row.folderId)).map(row => row.key);
    for (const url of folderCoverUrls.values()) URL.revokeObjectURL(url);
    folderCoverUrls.clear();
    folderCoverBlobs.clear();
    folderCoverSourceBlobs.clear();
    folderCoverSourceIsOriginal.clear();
    folderCoverCropSourceBlobs.clear();
    folderCoverCropRects.clear();
    for (const row of userRows) {
      if (!validFolderIds.has(row.folderId) || !(row.blob instanceof Blob)) continue;
      folderCoverBlobs.set(row.folderId, row.blob);
      folderCoverUrls.set(row.folderId, URL.createObjectURL(row.blob));
      if (row.sourceBlob instanceof Blob) folderCoverSourceBlobs.set(row.folderId, row.sourceBlob);
      if (row.sourceIsOriginal === true) folderCoverSourceIsOriginal.set(row.folderId, true);
      if (row.cropSourceBlob instanceof Blob) folderCoverCropSourceBlobs.set(row.folderId, row.cropSourceBlob);
      if (isValidFolderCoverCropRect(row.cropRect)) folderCoverCropRects.set(row.folderId, row.cropRect);
    }
    if (staleKeys.length) {
      const cleanup = db.transaction(LOCAL_FOLDER_COVER_STORE, 'readwrite');
      const done = indexedDbTransactionDone(cleanup);
      const store = cleanup.objectStore(LOCAL_FOLDER_COVER_STORE);
      staleKeys.forEach(key => store.delete(key));
      await done;
    }
  } catch {
    // Local folder images are optional; keep the cloud-backed folder list usable.
  }
}
async function saveLocalFolderCover(folderId, blob, sourceBlob = null, sourceIsOriginal = false, cropSourceBlob = null, cropRect = null) {
  const uid = state.user?.uid;
  if (!uid || !folderId || !blob) throw new Error('無法辨識目前帳號或資料夾。');
  const db = await openLocalFolderCoverDb();
  const key = `${uid}:${folderId}`;
  const transaction = db.transaction(LOCAL_FOLDER_COVER_STORE, 'readwrite');
  const done = indexedDbTransactionDone(transaction);
  const row = { key, uid, folderId, blob };
  if (sourceBlob instanceof Blob) Object.assign(row, { sourceBlob, sourceIsOriginal: Boolean(sourceIsOriginal) });
  if (cropSourceBlob instanceof Blob && cropSourceBlob !== sourceBlob) row.cropSourceBlob = cropSourceBlob;
  if (isValidFolderCoverCropRect(cropRect)) row.cropRect = cropRect;
  transaction.objectStore(LOCAL_FOLDER_COVER_STORE).put(row);
  await done;
  const previousUrl = folderCoverUrls.get(folderId);
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  folderCoverBlobs.set(folderId, blob);
  folderCoverUrls.set(folderId, URL.createObjectURL(blob));
  if (sourceBlob instanceof Blob) folderCoverSourceBlobs.set(folderId, sourceBlob);
  else folderCoverSourceBlobs.delete(folderId);
  if (sourceBlob instanceof Blob && sourceIsOriginal) folderCoverSourceIsOriginal.set(folderId, true);
  else folderCoverSourceIsOriginal.delete(folderId);
  if (cropSourceBlob instanceof Blob && cropSourceBlob !== sourceBlob) folderCoverCropSourceBlobs.set(folderId, cropSourceBlob);
  else folderCoverCropSourceBlobs.delete(folderId);
  if (isValidFolderCoverCropRect(cropRect)) folderCoverCropRects.set(folderId, cropRect);
  else folderCoverCropRects.delete(folderId);
}
async function removeLocalFolderCover(folderId) {
  const uid = state.user?.uid;
  if (!uid || !folderId) return;
  const db = await openLocalFolderCoverDb();
  const transaction = db.transaction(LOCAL_FOLDER_COVER_STORE, 'readwrite');
  const done = indexedDbTransactionDone(transaction);
  transaction.objectStore(LOCAL_FOLDER_COVER_STORE).delete(`${uid}:${folderId}`);
  await done;
  const previousUrl = folderCoverUrls.get(folderId);
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  folderCoverUrls.delete(folderId);
  folderCoverBlobs.delete(folderId);
  folderCoverSourceBlobs.delete(folderId);
  folderCoverSourceIsOriginal.delete(folderId);
  folderCoverCropSourceBlobs.delete(folderId);
  folderCoverCropRects.delete(folderId);
}
function clearPendingFolderCover() {
  folderCoverEditorVersion += 1;
  pendingFolderCoverCrop = null;
  pendingFolderCoverRemoval = false;
  if (pendingFolderCoverPreviewUrl) URL.revokeObjectURL(pendingFolderCoverPreviewUrl);
  pendingFolderCoverPreviewUrl = null;
}
function folderCoverFrameRatio() {
  const width = $('#pageIntro')?.clientWidth || window.innerWidth - 300;
  const height = window.matchMedia('(max-width: 650px)').matches ? 88 : 132;
  return Math.max(1, width / height);
}
function isValidFolderCoverCropRect(rect) {
  return Boolean(rect && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(Number(rect[key]))) && Number(rect.x) >= 0 && Number(rect.y) >= 0 && Number(rect.width) > 0 && Number(rect.height) > 0);
}
function folderCoverCropSize(crop) {
  const frameWidth = crop.ratio;
  const frameHeight = 1;
  const scale = Math.max(frameWidth / crop.width, frameHeight / crop.height) * crop.zoom;
  return { frameWidth, frameHeight, scale, width: crop.width * scale, height: crop.height * scale };
}
function clampFolderCoverCrop(crop) {
  const size = folderCoverCropSize(crop);
  crop.offsetX = Math.max(size.frameWidth - size.width, Math.min(0, crop.offsetX));
  crop.offsetY = Math.max(size.frameHeight - size.height, Math.min(0, crop.offsetY));
  return size;
}
function setFolderCoverCropFromRect(crop, rect) {
  let { x, y, width, height } = rect;
  const targetRatio = crop.ratio;
  if (width / height > targetRatio) {
    const nextWidth = height * targetRatio;
    x += (width - nextWidth) / 2;
    width = nextWidth;
  } else if (width / height < targetRatio) {
    const nextHeight = width / targetRatio;
    y += (height - nextHeight) / 2;
    height = nextHeight;
  }
  const baseScale = Math.max(crop.ratio / crop.width, 1 / crop.height);
  const scale = crop.ratio / width;
  crop.zoom = scale / baseScale;
  const size = folderCoverCropSize(crop);
  crop.offsetX = -x * size.scale;
  crop.offsetY = -y * size.scale;
  clampFolderCoverCrop(crop);
}
function centerFolderCoverCrop(crop) {
  crop.zoom = 1;
  const size = folderCoverCropSize(crop);
  crop.offsetX = (size.frameWidth - size.width) / 2;
  crop.offsetY = (size.frameHeight - size.height) / 2;
}
function getFolderCoverCropRect(crop) {
  const size = folderCoverCropSize(crop);
  const width = size.frameWidth / size.scale;
  const height = size.frameHeight / size.scale;
  return {
    x: Math.max(0, Math.min(crop.width - width, -crop.offsetX / size.scale)),
    y: Math.max(0, Math.min(crop.height - height, -crop.offsetY / size.scale)),
    width,
    height
  };
}
function positionFolderCoverCropPreview(form) {
  const crop = pendingFolderCoverCrop;
  const preview = form.querySelector('#folderCoverEditorPreview');
  const image = preview.querySelector('img');
  if (!crop || !image) return;
  const size = clampFolderCoverCrop(crop);
  image.style.width = `${size.width / size.frameWidth * 100}%`;
  image.style.height = `${size.height / size.frameHeight * 100}%`;
  image.style.left = `${crop.offsetX / size.frameWidth * 100}%`;
  image.style.top = `${crop.offsetY / size.frameHeight * 100}%`;
}
async function decodeFolderCoverImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('無法讀取這張圖片。'));
      element.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('這張圖片沒有有效的尺寸。');
    return { image, url };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
async function prepareFolderCoverImage(file) {
  if (!file || file.size > LOCAL_FOLDER_COVER_LIMIT) throw new Error('封面圖片需小於 5 MB。');
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'].includes(file.type)) throw new Error('請選擇 PNG、JPG、WebP、GIF 或 AVIF 圖片。');
  return decodeFolderCoverImage(file);
}
async function renderFolderCoverCrop(crop) {
  const size = folderCoverCropSize(crop);
  const sourceWidth = size.frameWidth / size.scale;
  const sourceHeight = size.frameHeight / size.scale;
  const sourceX = Math.max(0, Math.min(crop.width - sourceWidth, -crop.offsetX / size.scale));
  const sourceY = Math.max(0, Math.min(crop.height - sourceHeight, -crop.offsetY / size.scale));
  const outputWidth = Math.max(1, Math.min(1200, Math.round(sourceWidth)));
  const outputHeight = Math.max(1, Math.round(outputWidth / crop.ratio));
  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('目前瀏覽器無法處理圖片。');
  context.drawImage(crop.image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, outputWidth, outputHeight);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.84));
  if (!blob) throw new Error('無法處理這張封面圖片，請改選其他檔案。');
  return { blob, cropRect: getFolderCoverCropRect(crop) };
}
async function folderCoverSaveSelection(existingFolderId = null) {
  const existingBlob = existingFolderId ? folderCoverBlobs.get(existingFolderId) : null;
  const rendered = pendingFolderCoverCrop?.dirty
    ? await renderFolderCoverCrop(pendingFolderCoverCrop)
    : null;
  const blob = rendered?.blob || (!pendingFolderCoverRemoval ? (existingBlob || null) : null);
  const sourceBlob = pendingFolderCoverRemoval
    ? null
    : (pendingFolderCoverCrop?.sourceBlob || (existingFolderId ? folderCoverSourceBlobs.get(existingFolderId) : null));
  const sourceIsOriginal = pendingFolderCoverRemoval
    ? false
    : (pendingFolderCoverCrop?.sourceIsOriginal || (existingFolderId ? folderCoverSourceIsOriginal.get(existingFolderId) === true : false));
  const cropSourceBlob = pendingFolderCoverRemoval
    ? null
    : (pendingFolderCoverCrop?.cropSourceBlob || (existingFolderId ? folderCoverCropSourceBlobs.get(existingFolderId) : null));
  const cropRect = pendingFolderCoverRemoval
    ? null
    : (rendered?.cropRect || (existingFolderId ? folderCoverCropRects.get(existingFolderId) : null));
  return { blob, sourceBlob, sourceIsOriginal, cropSourceBlob, cropRect, remove: pendingFolderCoverRemoval || Boolean(existingBlob && !blob) };
}
async function tryFolderCoverSaveSelection(existingFolderId = null) {
  try { return await folderCoverSaveSelection(existingFolderId); }
  catch (error) { toast(error.message || '封面圖片處理失敗，請重試。', 'error'); return null; }
}
async function applyLocalFolderCover(folderId, selection) {
  if (!selection.blob) return true;
  try {
    await saveLocalFolderCover(folderId, selection.blob, selection.sourceBlob, selection.sourceIsOriginal, selection.cropSourceBlob, selection.cropRect);
    render();
    return true;
  } catch {
    return false;
  }
}
async function finishFolderSave(folderId, selection, message, previousFolderId = null) {
  let imageSaved = true;
  if (selection.blob) imageSaved = await applyLocalFolderCover(folderId, selection);
  else if (selection.remove && previousFolderId) {
    try {
      await removeLocalFolderCover(previousFolderId);
      if (folderId !== previousFolderId) await removeLocalFolderCover(folderId);
      render();
    } catch { imageSaved = false; }
  }
  if (imageSaved) toastSynced(message);
  else toast(`${message}，但封面圖片未能在此瀏覽器更新，請重新整理後再試。`, 'error');
}
function folderNameKey(name) { return String(name || '').normalize('NFKC').trim().toLocaleLowerCase('zh-Hant'); }
function bookmarkTitleKey(title) { return String(title || '').normalize('NFKC').trim().toLocaleLowerCase('zh-Hant'); }
function resolveFolderName(name, parentId, excludeId = null) {
  const key = folderNameKey(name);
  const siblings = state.folders.filter(folder => folder.id !== excludeId && (folder.parentId || null) === (parentId || null));
  if (!siblings.some(folder => folderNameKey(folder.name) === key)) return name;
  const names = new Set(siblings.map(folder => folderNameKey(folder.name)));
  let number = 1;
  let suggestion = '';
  do {
    const suffix = ` (${number++})`;
    suggestion = `${[...name].slice(0, 100 - suffix.length).join('').trimEnd()}${suffix}`;
  } while (names.has(folderNameKey(suggestion)));
  const accepted = window.confirm(`同一層已有「${name}」。要以「${suggestion}」建立嗎？按「取消」即可返回。`);
  return accepted ? suggestion : null;
}
function siteMarkTone(url) {
  const domain = (normalizeUrlInput(url)?.hostname || String(url || '')).replace(/^www\./i, '').toLocaleLowerCase('en');
  let hash = 2166136261;
  for (const character of domain) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `site-tone-${(hash >>> 0) % 4}`;
}
function folderIconPicker(selectedId = DEFAULT_FOLDER_ICON) {
  return `<fieldset class="form-field folder-icon-field"><legend>選擇圖示</legend><div class="folder-icon-picker" role="radiogroup" aria-label="資料夾圖示">${FOLDER_ICONS.map(icon => `<label class="folder-icon-option" title="${esc(icon.label)}"><input type="radio" name="iconId" value="${esc(icon.id)}" ${icon.id === selectedId ? 'checked' : ''}><span class="folder-icon-preview${folderIconClass(icon.id)}" aria-hidden="true">${folderIconMarkup(icon.id)}</span><small>${esc(icon.label)}</small></label>`).join('')}</div></fieldset>`;
}
function folderCoverPicker(folderId = null) {
  clearPendingFolderCover();
  const existingImage = folderId ? folderCoverUrls.get(folderId) : null;
  const preview = existingImage ? `<img src="${esc(existingImage)}" alt="">` : '<span>封面預覽</span>';
  return `<fieldset class="form-field folder-cover-field"><legend>資料夾封面</legend><div class="folder-cover-editor-preview" id="folderCoverEditorPreview" aria-hidden="true">${preview}</div><div class="folder-cover-crop-tools hidden" id="folderCoverCropTools"><label for="folderCoverZoom">縮放</label><input id="folderCoverZoom" type="range" min="1" max="3" step="0.05" value="1" aria-label="調整封面圖片縮放"><small>拖曳圖片可調整位置</small><button type="button" class="small-button" id="resetFolderCoverCrop">重設取景</button><button type="button" class="small-button hidden" id="useFullOriginalCover">從原圖重新裁切</button></div><div class="folder-cover-upload-row"><label class="small-button folder-cover-upload-button" for="folderCoverUpload">上傳圖片<input id="folderCoverUpload" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"></label><button type="button" class="small-button" id="removeFolderCover">移除封面</button><small id="folderCoverUploadStatus" aria-live="polite">${existingImage ? '使用此瀏覽器儲存的封面。' : '原圖與封面都只存在目前瀏覽器。'}</small></div><small class="field-hint">拖曳圖片調整裁切範圍；預覽會套用與資料夾橫幅相同的比例和淡化效果。上傳上限 5 MB；原圖會保留，另存裁切後的封面。</small></fieldset>`;
}
function updateFolderCoverPreview(form, imageUrl = null) {
  const preview = form.querySelector('#folderCoverEditorPreview');
  preview.replaceChildren();
  preview.style.aspectRatio = String(folderCoverFrameRatio());
  preview.classList.toggle('is-cropping', Boolean(pendingFolderCoverCrop));
  if (pendingFolderCoverCrop) {
    const crop = pendingFolderCoverCrop;
    const image = document.createElement('img');
    image.src = imageUrl || pendingFolderCoverPreviewUrl;
    image.alt = '';
    image.draggable = false;
    preview.append(image);
    positionFolderCoverCropPreview(form);
  } else if (imageUrl) {
    const image = document.createElement('img');
    image.src = imageUrl;
    image.alt = '';
    preview.append(image);
  } else {
    const placeholder = document.createElement('span');
    placeholder.textContent = '封面預覽';
    preview.append(placeholder);
  }
}
async function loadExistingFolderCoverIntoCropper(form, blob, sourceBlob, sourceIsOriginal, savedCropRect, storedCropSourceBlob, status) {
  const version = ++folderCoverEditorVersion;
  status.textContent = sourceIsOriginal ? '正在載入已保留的原圖…' : '正在載入目前封面…';
  try {
    const hasSavedCropRect = isValidFolderCoverCropRect(savedCropRect);
    const cropSourceBlob = hasSavedCropRect
      ? (storedCropSourceBlob || sourceBlob || blob)
      : (storedCropSourceBlob || blob);
    const prepared = await decodeFolderCoverImage(cropSourceBlob);
    if (version !== folderCoverEditorVersion || !form.isConnected) {
      URL.revokeObjectURL(prepared.url);
      return;
    }
    clearPendingFolderCover();
    pendingFolderCoverPreviewUrl = prepared.url;
    const ratio = folderCoverFrameRatio();
    pendingFolderCoverCrop = { image: prepared.image, width: prepared.image.naturalWidth, height: prepared.image.naturalHeight, ratio, zoom: 1, offsetX: 0, offsetY: 0, dirty: false, sourceBlob: sourceBlob || null, sourceIsOriginal: Boolean(sourceIsOriginal), cropSourceBlob, cropRect: hasSavedCropRect ? savedCropRect : null };
    if (hasSavedCropRect) setFolderCoverCropFromRect(pendingFolderCoverCrop, savedCropRect);
    else centerFolderCoverCrop(pendingFolderCoverCrop);
    const zoomInput = form.querySelector('#folderCoverZoom');
    zoomInput.max = String(Math.max(3, pendingFolderCoverCrop.zoom));
    zoomInput.value = String(pendingFolderCoverCrop.zoom);
    form.querySelector('#folderCoverCropTools').classList.remove('hidden');
    const useOriginalButton = form.querySelector('#useFullOriginalCover');
    useOriginalButton.classList.toggle('hidden', !(sourceIsOriginal && sourceBlob && sourceBlob !== cropSourceBlob));
    updateFolderCoverPreview(form);
    status.textContent = sourceIsOriginal
      ? (sourceBlob !== cropSourceBlob ? '預覽已還原目前封面；原圖也有保留，可選「從原圖重新裁切」。' : '已還原目前封面與上次取景；原圖可重新裁切。')
      : '已還原目前封面與上次取景；這張舊封面沒有保留原圖。';
  } catch (error) {
    if (version === folderCoverEditorVersion && form.isConnected) status.textContent = error.message || '無法載入目前封面。';
  }
}
function bindFolderCoverPicker(form, existingFolderId = null) {
  const input = form.querySelector('#folderCoverUpload');
  const status = form.querySelector('#folderCoverUploadStatus');
  const preview = form.querySelector('#folderCoverEditorPreview');
  const cropTools = form.querySelector('#folderCoverCropTools');
  const zoomInput = form.querySelector('#folderCoverZoom');
  const useOriginalButton = form.querySelector('#useFullOriginalCover');
  preview.style.aspectRatio = String(folderCoverFrameRatio());
  if (pendingFolderCoverCrop) cropTools.classList.remove('hidden');
  let dragStart = null;
  preview.addEventListener('pointerdown', event => {
    if (!pendingFolderCoverCrop) return;
    event.preventDefault();
    const crop = pendingFolderCoverCrop;
    dragStart = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, offsetX: crop.offsetX, offsetY: crop.offsetY };
    preview.setPointerCapture(event.pointerId);
  });
  preview.addEventListener('pointermove', event => {
    if (!dragStart || dragStart.pointerId !== event.pointerId || !pendingFolderCoverCrop) return;
    const rect = preview.getBoundingClientRect();
    const crop = pendingFolderCoverCrop;
    const size = folderCoverCropSize(crop);
    crop.offsetX = dragStart.offsetX + (event.clientX - dragStart.x) / rect.width * size.frameWidth;
    crop.offsetY = dragStart.offsetY + (event.clientY - dragStart.y) / rect.height * size.frameHeight;
    crop.dirty = true;
    clampFolderCoverCrop(crop);
    positionFolderCoverCropPreview(form);
  });
  const finishDrag = event => {
    if (dragStart?.pointerId === event.pointerId) dragStart = null;
  };
  preview.addEventListener('pointerup', finishDrag);
  preview.addEventListener('pointercancel', finishDrag);
  zoomInput.addEventListener('input', () => {
    if (!pendingFolderCoverCrop) return;
    const crop = pendingFolderCoverCrop;
    const oldSize = folderCoverCropSize(crop);
    const centerX = (oldSize.frameWidth / 2 - crop.offsetX) / oldSize.width;
    const centerY = (oldSize.frameHeight / 2 - crop.offsetY) / oldSize.height;
    crop.zoom = Number(zoomInput.value);
    crop.dirty = true;
    const newSize = folderCoverCropSize(crop);
    crop.offsetX = newSize.frameWidth / 2 - centerX * newSize.width;
    crop.offsetY = newSize.frameHeight / 2 - centerY * newSize.height;
    clampFolderCoverCrop(crop);
    positionFolderCoverCropPreview(form);
  });
  form.querySelector('#resetFolderCoverCrop').addEventListener('click', () => {
    if (!pendingFolderCoverCrop) return;
    const crop = pendingFolderCoverCrop;
    centerFolderCoverCrop(crop);
    crop.dirty = true;
    zoomInput.max = '3';
    zoomInput.value = '1';
    positionFolderCoverCropPreview(form);
  });
  useOriginalButton.addEventListener('click', async () => {
    const originalBlob = pendingFolderCoverCrop?.sourceBlob;
    if (!pendingFolderCoverCrop?.sourceIsOriginal || !(originalBlob instanceof Blob)) return;
    const version = ++folderCoverEditorVersion;
    status.textContent = '正在載入完整原圖…';
    useOriginalButton.disabled = true;
    try {
      const prepared = await decodeFolderCoverImage(originalBlob);
      if (version !== folderCoverEditorVersion || !form.isConnected) {
        URL.revokeObjectURL(prepared.url);
        return;
      }
      clearPendingFolderCover();
      pendingFolderCoverPreviewUrl = prepared.url;
      pendingFolderCoverCrop = { image: prepared.image, width: prepared.image.naturalWidth, height: prepared.image.naturalHeight, ratio: folderCoverFrameRatio(), zoom: 1, offsetX: 0, offsetY: 0, dirty: true, sourceBlob: originalBlob, sourceIsOriginal: true, cropSourceBlob: originalBlob, cropRect: null };
      centerFolderCoverCrop(pendingFolderCoverCrop);
      zoomInput.max = '3';
      zoomInput.value = '1';
      cropTools.classList.remove('hidden');
      useOriginalButton.classList.add('hidden');
      updateFolderCoverPreview(form);
      status.textContent = '完整原圖已載入；調整取景後儲存即可更新封面。';
    } catch (error) {
      status.textContent = error.message || '無法載入完整原圖。';
    } finally {
      useOriginalButton.disabled = false;
    }
  });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    input.disabled = true;
    const submitButtons = [...form.querySelectorAll('[type="submit"]')];
    submitButtons.forEach(button => { button.disabled = true; });
    status.textContent = '正在處理封面圖片…';
    const version = ++folderCoverEditorVersion;
    try {
      const prepared = await prepareFolderCoverImage(file);
      if (version !== folderCoverEditorVersion || !form.isConnected) {
        URL.revokeObjectURL(prepared.url);
        return;
      }
      clearPendingFolderCover();
      pendingFolderCoverPreviewUrl = prepared.url;
      const ratio = folderCoverFrameRatio();
      pendingFolderCoverCrop = { image: prepared.image, width: prepared.image.naturalWidth, height: prepared.image.naturalHeight, ratio, zoom: 1, offsetX: 0, offsetY: 0, dirty: true, sourceBlob: file, sourceIsOriginal: true, cropSourceBlob: file, cropRect: null };
      centerFolderCoverCrop(pendingFolderCoverCrop);
      zoomInput.max = '3';
      zoomInput.value = '1';
      cropTools.classList.remove('hidden');
      useOriginalButton.classList.add('hidden');
      updateFolderCoverPreview(form);
      status.textContent = '拖曳圖片調整位置，也可使用縮放；原圖與封面都會只保存在此瀏覽器。';
    } catch (error) {
      status.textContent = error.message || '封面圖片處理失敗，請改選其他圖片。';
      toast(error.message || '圖片處理失敗，請改選其他圖片。', 'error');
    } finally {
      input.disabled = false;
      submitButtons.forEach(button => { button.disabled = false; });
      input.value = '';
    }
  });
  form.querySelector('#removeFolderCover').addEventListener('click', () => {
    clearPendingFolderCover();
    pendingFolderCoverRemoval = Boolean(existingFolderId && folderCoverBlobs.has(existingFolderId));
    cropTools.classList.add('hidden');
    useOriginalButton.classList.add('hidden');
    updateFolderCoverPreview(form, null);
    status.textContent = pendingFolderCoverRemoval ? '儲存後會移除此資料夾封面。' : '尚未設定封面圖片。';
  });
  const existingBlob = existingFolderId ? folderCoverBlobs.get(existingFolderId) : null;
  if (existingBlob) void loadExistingFolderCoverIntoCropper(form, existingBlob, folderCoverSourceBlobs.get(existingFolderId), folderCoverSourceIsOriginal.get(existingFolderId) === true, folderCoverCropRects.get(existingFolderId), folderCoverCropSourceBlobs.get(existingFolderId), status);
}
function countInFolder(folderId) { return activeBookmarks().filter(item => item.folderId === folderId).length; }
function countFolderContents(folderId) {
  const descendants = folderDescendants(folderId, state.folders);
  return activeBookmarks().filter(item => item.folderId && descendants.has(item.folderId)).length;
}
function refresh(snapshot) { state.user = snapshot.user; state.folders = snapshot.folders; state.bookmarks = snapshot.bookmarks; }
async function reload() { refresh(await firebaseStore.load()); await loadLocalFolderCovers(state.user?.uid); render(); }
function clearSelection(exitMode = false) {
  state.selectedBookmarkIds.clear();
  state.selectedFolderIds.clear();
  if (exitMode) state.selectionMode = false;
}

function topFolders() { return state.folders.filter(folder => !folder.parentId).sort(compareFolderOrder); }
function childFolders(parentId) { return state.folders.filter(folder => folder.parentId === parentId).sort(compareFolderOrder); }

function localDayKey(timestamp) {
  const date = new Date(Number(timestamp));
  if (!Number.isFinite(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function renderSidebarMoment(now = new Date()) {
  const target = $('#sidebarMoment');
  if (!target) return;
  const nowMs = now.getTime();
  const todayKey = localDayKey(nowMs);
  const seedText = `${state.user?.uid || 'demo-user-01'}:${todayKey}`;
  let seed = 2166136261;
  for (const character of seedText) {
    seed ^= character.charCodeAt(0);
    seed = Math.imul(seed, 16777619);
  }
  const pick = (items, salt = 0) => items[((seed ^ salt) >>> 0) % items.length];
  const bookmarks = activeBookmarks();
  const moments = [];
  const staleCutoff = nowMs - Number(preferences.reminderDays) * DAY;
  const staleBookmarks = bookmarks
    .filter(item => Number(item.lastOpenedAt || item.createdAt || nowMs) <= staleCutoff)
    .sort((a, b) => String(a.title || a.url).localeCompare(String(b.title || b.url), 'zh-Hant'));
  if (staleBookmarks.length) {
    const item = pick(staleBookmarks, 31);
    const title = item.title || item.url;
    moments.push(pick([
      `「${title}」好一陣子沒被打開，正在窗邊喝茶。`,
      `「${title}」好久沒見到你，都默默追了好幾部劇。`
    ], 211));
  }

  const weekCutoff = nowMs - 7 * DAY;
  const openedByDay = new Map();
  bookmarks.forEach(item => {
    const openedAt = Number(item.lastOpenedAt);
    if (!Number.isFinite(openedAt) || openedAt < weekCutoff || openedAt > nowMs) return;
    const dayKey = localDayKey(openedAt);
    if (!openedByDay.has(dayKey)) openedByDay.set(dayKey, []);
    openedByDay.get(dayKey).push(item);
  });
  const sharedDays = [...openedByDay.entries()]
    .filter(([, items]) => items.length > 1)
    .sort(([a], [b]) => a.localeCompare(b));
  if (sharedDays.length) {
    const [dayKey, items] = pick(sharedDays, 53);
    items.sort((a, b) => String(a.title || a.url).localeCompare(String(b.title || b.url), 'zh-Hant'));
    const firstIndex = ((seed >>> 4) % items.length);
    const step = 1 + ((seed >>> 12) % (items.length - 1));
    const first = items[firstIndex];
    const second = items[(firstIndex + step) % items.length];
    const dayLabel = dayKey === todayKey ? '今天' : new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric' }).format(new Date(first.lastOpenedAt));
    const firstTitle = first.title || first.url;
    const secondTitle = second.title || second.url;
    moments.push(pick([
      `「${firstTitle}」和「${secondTitle}」${dayLabel}一起出門逛了。`,
      `「${firstTitle}」和「${secondTitle}」${dayLabel}碰面，聊起各自的新發現。`
    ], 223));
  }

  const newcomers = [
    ...bookmarks.filter(item => localDayKey(item.createdAt) === todayKey).map(item => ({ label: `網頁「${item.title || item.url}」` })),
    ...state.folders.filter(folder => localDayKey(folder.createdAt) === todayKey).map(folder => ({ label: `資料夾「${folder.name}」` }))
  ].sort((a, b) => a.label.localeCompare(b.label, 'zh-Hant'));
  if (newcomers.length) {
    const newcomer = pick(newcomers, 71).label;
    moments.push(pick([
      `今天的新住戶是${newcomer}，已經登記入住。`,
      `歡迎${newcomer}今天搬進拾頁，讓小窩又多了一份新風景。`
    ], 227));
  }

  if (!bookmarks.length && state.folders.length) {
    const folder = pick([...state.folders].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')), 109);
    moments.push(pick([
      `資料夾「${folder.name}」今天很安靜，等網頁來串門子。`,
      `資料夾「${folder.name}」正整理書架，期待第一個網頁入住。`
    ], 229));
  }

  const emptyFolders = bookmarks.length ? state.folders.filter(folder => countFolderContents(folder.id) === 0).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')) : [];
  if (emptyFolders.length) {
    const folder = pick(emptyFolders, 89);
    moments.push(pick([
      `資料夾「${folder.name}」正在泡茶，等新網頁來串門子。`,
      `資料夾「${folder.name}」空著書架，期待下一個網頁住進來。`
    ], 233));
  }

  if (moments.length) {
    target.textContent = pick(moments, 127);
    return;
  }
  bookmarks.sort((a, b) => String(a.title || a.url).localeCompare(String(b.title || b.url), 'zh-Hant'));
  if (bookmarks.length) {
    const item = pick(bookmarks, 149);
    const title = item.title || item.url;
    target.textContent = pick([
      `「${title}」今天在小窩裡曬太陽，等你下次回來。`,
      `「${title}」正安靜地躺在收藏架上，隨時等你再訪。`
    ], 239);
  } else if (state.folders.length) {
    const folder = pick([...state.folders].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')), 173);
    target.textContent = pick([
      `資料夾「${folder.name}」今天很安靜，等網頁來串門子。`,
      `資料夾「${folder.name}」正替第一個網頁住戶留著書架。`
    ], 241);
  } else {
    target.textContent = pick([
      '今天的小窩很安靜，等下一位新住戶來報到。',
      '拾頁的小房間還空著，期待第一個網頁入住。'
    ], 251);
  }
}

function renderNavCounts() {
  $('#allCount').textContent = activeBookmarks().length;
  $('#trashCount').textContent = trashedBookmarks().length;
  $('#memoryCount').textContent = reminderItems().length;
  const now = new Date();
  $('#sidebarToday').textContent = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'long' }).format(now);
  $('#sidebarFolderCount').textContent = state.folders.length;
  $('#sidebarBookmarkCount').textContent = activeBookmarks().length;
  const messages = [
    '慢慢整理，也是在照顧未來的自己。',
    '先收好一個好連結，就很不錯。',
    '把重要的留下，靈感就不容易走丟。',
    '今天也替值得一看的內容留個位置。',
    '每次整理一點點，之後就更容易找回來。',
    '讓好奇心帶路，喜歡的網頁記得收好。',
    '已經整理得很好了，繼續照自己的步調。',
  ];
  const dayKey = now.getFullYear() * 372 + now.getMonth() * 31 + now.getDate();
  $('#sidebarEncouragement').textContent = messages[dayKey % messages.length];
  renderSidebarMoment(now);
  renderSidebarWeather();
}

function readWeatherLocation() {
  try {
    const location = JSON.parse(localStorage.getItem(WEATHER_LOCATION_KEY) || 'null');
    if (!location || !location.name || !Number.isFinite(Number(location.latitude)) || !Number.isFinite(Number(location.longitude))) return null;
    return { ...location, id: String(location.id), latitude: Number(location.latitude), longitude: Number(location.longitude) };
  } catch { return null; }
}

function readWeatherCache(cityId) {
  try {
    const cache = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
    if (cache?.cityId !== cityId || !Number.isFinite(Number(cache.fetchedAt)) || !cache.data?.current || !cache.data?.daily) return null;
    return cache;
  } catch { return null; }
}

function weatherDescription(code) {
  const descriptions = {
    0: '晴朗', 1: '大致晴朗', 2: '局部多雲', 3: '陰天', 45: '有霧', 48: '霧凇',
    51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨', 56: '凍毛毛雨', 57: '凍毛毛雨',
    61: '小雨', 63: '中雨', 65: '大雨', 66: '凍雨', 67: '凍雨',
    71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒',
    80: '短暫陣雨', 81: '陣雨', 82: '強陣雨', 85: '陣雪', 86: '強陣雪',
    95: '雷雨', 96: '雷雨伴隨冰雹', 99: '雷雨伴隨冰雹'
  };
  return descriptions[Number(code)] || '天氣資訊';
}

function paintSidebarWeather(title, detail) {
  const titleNode = $('#sidebarWeatherTitle');
  const detailNode = $('#sidebarWeatherDetail');
  if (titleNode) { titleNode.textContent = title; titleNode.title = title; }
  if (detailNode) { detailNode.textContent = detail; detailNode.title = detail; }
}

function showCachedWeather(city, data) {
  const current = Number(data.current.temperature_2m);
  const high = Number(data.daily.temperature_2m_max?.[0]);
  const low = Number(data.daily.temperature_2m_min?.[0]);
  if (![current, high, low].every(Number.isFinite)) return false;
  paintSidebarWeather(`${city.name} ${Math.round(current)}°`, `${weatherDescription(data.current.weather_code)} · 高${Math.round(high)}° 低${Math.round(low)}°`);
  return true;
}

function renderSidebarWeather(force = false) {
  const city = readWeatherLocation();
  if (!city) {
    weatherRequestVersion += 1;
    weatherLoadingCityId = '';
    weatherFailedCityId = '';
    paintSidebarWeather('設定天氣', '選擇城市');
    return;
  }

  const cache = readWeatherCache(city.id);
  const cacheFresh = cache && Date.now() - Number(cache.fetchedAt) < WEATHER_CACHE_TTL;
  if (cache) showCachedWeather(city, cache.data);
  if (cacheFresh && !force) return;
  if (!force && (weatherLoadingCityId === city.id || weatherFailedCityId === city.id)) return;

  const version = ++weatherRequestVersion;
  weatherLoadingCityId = city.id;
  weatherFailedCityId = '';
  if (!cache) paintSidebarWeather(`${city.name} · 載入中`, '查詢今日天氣…');

  const query = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    current: 'temperature_2m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '1'
  });
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10000);
  fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: controller.signal })
    .then(response => {
      if (!response.ok) throw new Error('Weather request failed');
      return response.json();
    })
    .then(data => {
      if (version !== weatherRequestVersion || readWeatherLocation()?.id !== city.id) return;
      if (!data?.current || !data?.daily || !showCachedWeather(city, data)) throw new Error('Weather data unavailable');
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ cityId: city.id, fetchedAt: Date.now(), data }));
    })
    .catch(() => {
      if (version !== weatherRequestVersion || readWeatherLocation()?.id !== city.id) return;
      weatherFailedCityId = city.id;
      paintSidebarWeather(`${city.name} · 暫無天氣`, '點選重試或更換城市');
    })
    .finally(() => {
      window.clearTimeout(timeout);
      if (version === weatherRequestVersion) weatherLoadingCityId = '';
    });
}

function openWeatherLocationDialog() {
  const selected = readWeatherLocation();
  pendingWeatherCity = selected;
  weatherSearchResults = [];
  const presetOptions = WEATHER_CITY_PRESETS.map(city => `<option value="${esc(city.id)}" ${selected?.id === city.id ? 'selected' : ''}>${esc(city.name)}</option>`).join('');
  showModal(`${modalHeader('TODAY WEATHER', '選擇天氣地點', '搜尋城市，選取後顯示今日天氣與最高、最低溫。')}
    <div class="weather-preset-picker"><select id="weatherPresetCity" aria-label="選擇台灣縣市"><option value="">選擇台灣縣市…</option>${presetOptions}</select></div>
    <div class="weather-search-divider">或搜尋其他城市</div>
    <div class="weather-city-search"><input id="weatherCitySearch" type="search" placeholder="輸入英文城市名，例如：Tokyo" autocomplete="off" aria-label="搜尋其他城市"><button class="secondary-button" type="button" id="weatherCitySearchButton" data-action="weather-search">搜尋</button></div>
    <p class="weather-location-note">其他城市搜尋字詞會送至 Open-Meteo。選定地點只存在目前瀏覽器，不會同步到 Firebase。天氣資料來源：<a class="weather-source-link" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>。</p>
    <div class="weather-city-results" id="weatherCityResults" aria-live="polite"></div>
    <div class="modal-actions">${selected ? '<button class="text-link" type="button" data-action="weather-remove-location">移除天氣地點</button>' : ''}<button class="primary-button" id="weatherCompleteButton" type="button" data-action="weather-complete" ${selected ? '' : 'disabled'}>完成</button></div>`);
  $('#weatherPresetCity').addEventListener('change', stageWeatherPresetCity);
  $('#weatherCitySearch').addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); void searchWeatherCities(); }
  });
}

async function searchWeatherCities() {
  const input = $('#weatherCitySearch');
  const results = $('#weatherCityResults');
  const button = $('#weatherCitySearchButton');
  if (!input || !results || !button) return;
  const name = input.value.trim();
  if (name.length < 2) { results.textContent = '請輸入至少兩個字的城市名稱。'; return; }
  results.textContent = '正在搜尋城市…';
  button.disabled = true;
  button.textContent = '搜尋中…';
  try {
    const query = new URLSearchParams({ name, count: '8', language: 'zh', format: 'json' });
    const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${query}`);
    if (!response.ok) throw new Error('City search failed');
    const payload = await response.json();
    weatherSearchResults = (payload.results || []).filter(city => Number.isFinite(Number(city.latitude)) && Number.isFinite(Number(city.longitude)));
    if (!weatherSearchResults.length) {
      results.textContent = '找不到這個城市，試試附近城市或英文名稱。';
      return;
    }
    results.innerHTML = weatherSearchResults.map((city, index) => {
      const context = [city.admin2, city.admin1, city.country].filter(Boolean).filter((value, i, values) => values.indexOf(value) === i).join(' · ');
      const isSelected = weatherCityMatchesPending(city);
      return `<button class="weather-city-option${isSelected ? ' selected' : ''}" type="button" aria-pressed="${isSelected}" data-action="weather-select-city" data-id="${index}"><strong>${esc(city.name)}</strong><small>${esc(context)}</small></button>`;
    }).join('');
  } catch {
    weatherSearchResults = [];
    results.textContent = '目前無法搜尋城市，請稍後再試。';
  } finally {
    if ($('#weatherCitySearchButton')) {
      $('#weatherCitySearchButton').disabled = false;
      $('#weatherCitySearchButton').textContent = '搜尋';
    }
  }
}

function selectWeatherCity(index) {
  const result = weatherSearchResults[Number(index)];
  if (!result) return;
  pendingWeatherCity = {
    id: String(result.id || `${result.name}-${result.latitude}-${result.longitude}`),
    name: String(result.name),
    admin1: String(result.admin1 || ''),
    country: String(result.country || ''),
    latitude: Number(result.latitude),
    longitude: Number(result.longitude)
  };
  updateWeatherSelectionUi();
}

function stageWeatherPresetCity() {
  const city = WEATHER_CITY_PRESETS.find(candidate => candidate.id === $('#weatherPresetCity')?.value);
  if (!city) return;
  pendingWeatherCity = city;
  updateWeatherSelectionUi();
}

function weatherCityMatchesPending(city) {
  return Boolean(pendingWeatherCity && Number(city.latitude) === Number(pendingWeatherCity.latitude) && Number(city.longitude) === Number(pendingWeatherCity.longitude));
}

function updateWeatherSelectionUi() {
  document.querySelectorAll('.weather-city-option').forEach((option, index) => {
    const isSelected = weatherCityMatchesPending(weatherSearchResults[index] || {});
    option.classList.toggle('selected', isSelected);
    option.setAttribute('aria-pressed', String(isSelected));
  });
  const completeButton = $('#weatherCompleteButton');
  if (completeButton) completeButton.disabled = !pendingWeatherCity;
}

function completeWeatherLocation() {
  if (pendingWeatherCity) saveWeatherCity(pendingWeatherCity);
  else closeModal();
}

function saveWeatherCity(city) {
  try { localStorage.setItem(WEATHER_LOCATION_KEY, JSON.stringify(city)); }
  catch { toast('無法在此瀏覽器儲存天氣地點。', 'error'); return; }
  closeModal();
  weatherFailedCityId = '';
  renderSidebarWeather(true);
}

function removeWeatherCity() {
  try { localStorage.removeItem(WEATHER_LOCATION_KEY); } catch { }
  weatherRequestVersion += 1;
  weatherLoadingCityId = '';
  weatherFailedCityId = '';
  closeModal();
  renderSidebarWeather();
}

function titleForView() {
  if (state.query) return ['搜尋結果', '以下是符合關鍵字的收藏。'];
  if (state.view === 'home') return ['首頁', '常用收藏與最近整理的網頁都在這裡。'];
  if (state.view === 'trash') return ['回收桶', `保留 ${TRASH_DAYS} 天，可還原或永久刪除。`];
  if (state.view === 'memories') return ['回憶網頁', '依上次開啟時間與收藏日期，重新想起曾經收好的網頁。'];
  if (state.view === 'journey') return ['收藏小窩', '看看你的網頁收藏家人，回到各自熟悉的小房間。'];
  if (state.view === 'faq') return ['常見問題', '快速查看收藏、資料夾與整理方式的說明。'];
  if (state.view === 'settings') return ['偏好設定', '管理分類、外觀與資料夾，設定回憶提醒或下載資料備份；偏好設定會儲存在目前瀏覽器。'];
  if (state.folderId && getFolder(state.folderId)) {
    const folder = getFolder(state.folderId);
    return [folder.name, `資料夾 · ${folderPath(folder.id, state.folders)} · 建立於 ${formatDate(folder.createdAt)}`];
  }
  return ['所有網頁', '依資料夾、標籤或關鍵字，快速找回已收藏的內容。'];
}

function setPageHeader() {
  const [title, description] = titleForView();
  const eyebrow = state.query ? 'SEARCH RESULTS' : state.view === 'all' && state.folderId && getFolder(state.folderId) ? 'FOLDER' : ({ home: 'PERSONAL WEB LIBRARY', all: 'ALL PAGES', trash: 'RECYCLE BIN', memories: 'MEMORIES', journey: 'MY WEB HOME', faq: 'FAQ', settings: 'PREFERENCES' }[state.view] || 'PERSONAL WEB LIBRARY');
  $('#pageEyebrow').textContent = eyebrow;
  $('#pageIntro').classList.toggle('compact-intro', ['trash', 'memories', 'journey', 'faq', 'settings'].includes(state.view));
  $('#breadcrumbCurrent').textContent = title;
  if (state.query) {
    $('#pageTitle').innerHTML = `搜尋結果，<em>都在這裡。</em>`;
    $('#pageDescription').textContent = `搜尋「${state.query}」 · 依所選欄位顯示結果${activeSearchFilterCount() ? ` · 已套用 ${activeSearchFilterCount()} 項篩選` : ''}。`;
  } else if (state.view === 'home') {
    $('#pageTitle').innerHTML = `好連結，<em>值得被好好收藏。</em>`;
    $('#pageDescription').textContent = description;
  } else {
    $('#pageTitle').textContent = title;
    $('#pageDescription').textContent = description;
  }
  const folder = state.view === 'all' && !state.query ? getFolder(state.folderId) : null;
  const coverUrl = folder ? folderCoverUrls.get(folder.id) : null;
  const coverSection = $('#folderCover');
  const coverImage = $('#folderCoverImage');
  coverSection.classList.toggle('hidden', !coverUrl);
  if (coverUrl) coverImage.src = coverUrl;
  else coverImage.removeAttribute('src');
  $('#welcomeBanner').classList.toggle('hidden', state.view !== 'home' || Boolean(state.query));
  $('#toolbar').classList.toggle('hidden', ['trash', 'settings', 'memories', 'journey', 'faq'].includes(state.view));
  $('#folderBack').classList.toggle('hidden', !state.folderId || state.view !== 'all' || Boolean(state.query));
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === state.view && !state.query));
  document.querySelectorAll('.mobile-nav-item[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === state.view && !state.query));
  $('#clearSearch').classList.toggle('hidden', !state.query);
  const searchFilterButton = $('#searchFilterButton');
  searchFilterButton.classList.toggle('hidden', !state.query);
  searchFilterButton.textContent = `篩選${activeSearchFilterCount() ? ` ${activeSearchFilterCount()}` : ''}`;
  renderNavCounts();
}

function recentOpenedTime(value) {
  const elapsed = Math.max(0, Date.now() - Number(value));
  if (elapsed < 60000) return '剛才';
  if (elapsed < 3600000) return `${Math.floor(elapsed / 60000)} 分鐘前`;
  if (elapsed < DAY) return `${Math.floor(elapsed / 3600000)} 小時前`;
  if (elapsed < 7 * DAY) return `${Math.floor(elapsed / DAY)} 天前`;
  return formatDate(value);
}

function bookmarkCard(item, options = {}) {
  const host = normalizeUrlInput(item.url)?.hostname || item.url;
  const folder = getFolder(item.folderId);
  const letter = host.replace(/^www\./, '').charAt(0).toUpperCase();
  const favoriteControls = options.favoriteControls ? `<span class="favorite-order"><button class="tiny-icon" data-action="favorite-up" data-id="${esc(item.id)}" aria-label="常用網頁上移" title="上移">↑</button><button class="tiny-icon" data-action="favorite-down" data-id="${esc(item.id)}" aria-label="常用網頁下移" title="下移">↓</button></span>` : '';
  const draggable = options.favoriteControls ? `draggable="true" data-favorite-drag="${esc(item.id)}"` : '';
  const selectionAttrs = options.selectionMode ? `data-select-bookmark="${esc(item.id)}" tabindex="0" role="checkbox" aria-checked="${Boolean(options.selected)}" aria-label="選取 ${esc(item.title)}"` : `data-open="${esc(item.id)}" tabindex="0" role="link" aria-label="開啟 ${esc(item.title)}"`;
  const selectionMark = options.selectionMode ? `<span class="multi-select-mark ${options.selected ? 'selected' : ''}" aria-hidden="true">${options.selected ? '✓' : ''}</span>` : '';
  const copyLinkButton = options.selectionMode || options.favoriteControls ? '' : `<button class="icon-button bookmark-copy-link" data-action="copy-link" data-id="${esc(item.id)}" aria-label="複製網頁連結" title="複製網頁連結"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg></button>`;
  const cardActions = options.selectionMode ? '' : `<div class="card-actions"><button class="icon-button ${item.isFavorite ? 'is-favorite' : ''}" data-action="favorite" data-id="${esc(item.id)}" aria-label="${item.isFavorite ? '移出常用' : '加入常用'}" title="${item.isFavorite ? '移出常用' : '加入常用'}">${item.isFavorite ? '★' : '☆'}</button><button class="icon-button" data-action="edit" data-id="${esc(item.id)}" aria-label="編輯收藏" title="編輯">✎</button><button class="icon-button danger-icon" data-action="trash" data-id="${esc(item.id)}" aria-label="移至回收桶" title="移至回收桶">×</button></div>`;
  const bookmarkDates = `<div class="bookmark-date-info"><span>收藏於 ${esc(formatDate(item.createdAt))}</span><span>${item.lastOpenedAt ? `最近開啟 ${esc(recentOpenedTime(item.lastOpenedAt))}` : '尚未開啟'}</span></div>`;
  return `<article class="bookmark-card ${options.favoriteControls ? 'favorite-sort-card' : ''} ${options.selectionMode ? `selectable-card ${options.selected ? 'is-selected' : ''}` : ''}" ${draggable} ${selectionAttrs}>
    <div class="bookmark-card-top">${selectionMark}<span class="site-mark ${siteMarkTone(item.url)}">${esc(letter || '網')}</span><div class="bookmark-site"><span class="bookmark-domain">${esc(host)}</span><span class="bookmark-folder">${esc(folder ? folderPath(folder.id, state.folders) : '未分類')}</span></div>${cardActions}</div>
    <h3>${esc(item.title)}</h3><p class="bookmark-note ${item.notes ? '' : 'bookmark-note-empty'}">${item.notes ? esc(item.notes) : '&nbsp;'}</p><div class="bookmark-tag-slot">${item.tags?.length ? `<div class="tag-list">${item.tags.map(tag => `<span class="tag-chip">${esc(tag)}</span>`).join('')}</div>` : ''}</div>
    <div class="bookmark-card-footer">${bookmarkDates}${copyLinkButton}${favoriteControls}<span class="open-count">已開啟 ${Number(item.openCount) || 0} 次　↗</span></div>
  </article>`;
}

function emptyState(title, message, button = true) {
  return `<div class="empty-state"><span class="empty-symbol">✳</span><h2>${esc(title)}</h2><p>${esc(message)}</p>${button ? '<button class="primary-button" data-action="add">＋ 新增網頁</button>' : ''}</div>`;
}

function activeSearchFilterCount() {
  const narrowedSearch = Object.values(state.searchFields).some(enabled => !enabled);
  return Number(narrowedSearch);
}

function resetSearchFilters() {
  state.searchFields = { title: true, url: true, folder: true, subfolder: true, tag: true, notes: true };
}

function searchValuesForBookmark(item) {
  const host = normalizeUrlInput(item.url)?.hostname || '';
  const folderParts = folderPath(item.folderId, state.folders).split(' / ');
  return {
    title: String(item.title || ''),
    url: `${item.url || ''} ${host}`,
    folder: folderParts[0] || '',
    subfolder: folderParts.slice(1).join(' / '),
    tag: (item.tags || []).join(' '),
    notes: String(item.notes || '')
  };
}

function searchScoreForFields(item, query) {
  const normalizedQuery = query.toLocaleLowerCase('zh-Hant');
  const values = searchValuesForBookmark(item);
  let score = 0;
  if (state.searchFields.title && values.title.toLocaleLowerCase('zh-Hant').includes(normalizedQuery)) score += values.title.toLocaleLowerCase('zh-Hant').startsWith(normalizedQuery) ? 100 : 80;
  if (state.searchFields.url && values.url.toLocaleLowerCase('zh-Hant').includes(normalizedQuery)) score += values.url.toLocaleLowerCase('zh-Hant').startsWith(normalizedQuery) ? 95 : 75;

  if (state.searchFields.folder && values.folder.toLocaleLowerCase('zh-Hant').includes(normalizedQuery)) score += 40;
  if (state.searchFields.subfolder && values.subfolder.toLocaleLowerCase('zh-Hant').includes(normalizedQuery)) score += 35;
  if (state.searchFields.tag && values.tag.toLocaleLowerCase('zh-Hant').includes(normalizedQuery)) score += 30;
  if (state.searchFields.notes && values.notes.toLocaleLowerCase('zh-Hant').includes(normalizedQuery)) score += 20;
  return score;
}

function matchesBookmarkSearchFields(item, query) {
  const normalizedQuery = query.toLocaleLowerCase('zh-Hant');
  const values = searchValuesForBookmark(item);
  // A folder-name match should show the folder itself, not every bookmark inside it.
  return ['title', 'url', 'tag', 'notes'].some(field => state.searchFields[field] && values[field].toLocaleLowerCase('zh-Hant').includes(normalizedQuery));
}

function resultsForQuery() {
  const query = state.query.toLocaleLowerCase('zh-Hant');
  const matchingFolderItems = (state.searchFields.folder || state.searchFields.subfolder) ? foldersForQuery() : [];
  const folderOnlyMatches = new Set(matchingFolderItems.flatMap(folder => [...folderDescendants(folder.id, state.folders)]));
  return activeBookmarks().map(item => {
    const score = searchScoreForFields(item, state.query);
    if (item.folderId && folderOnlyMatches.has(item.folderId) && !matchesBookmarkSearchFields(item, query)) return null;
    return { item, score };
  }).filter(result => result && result.score > 0).sort((a, b) => b.score - a.score || b.item.updatedAt - a.item.updatedAt).map(result => result.item);
}

function foldersForQuery() {
  const query = state.query.toLocaleLowerCase('zh-Hant');
  const pathQuery = query.includes('/') || query.includes('／');
  const searchFullPath = pathQuery && state.searchFields.folder && state.searchFields.subfolder;
  const allowed = state.folderId ? folderDescendants(state.folderId, state.folders) : null;
  return state.folders.map(folder => {
    if (allowed && !allowed.has(folder.id)) return null;
    const fieldEnabled = folder.parentId ? state.searchFields.subfolder : state.searchFields.folder;
    const name = folder.name.toLocaleLowerCase('zh-Hant');
    const path = folderPath(folder.id, state.folders).toLocaleLowerCase('zh-Hant');
    const score = fieldEnabled && name === query ? 100 : fieldEnabled && name.startsWith(query) ? 90 : fieldEnabled && name.includes(query) ? 80 : searchFullPath && path.includes(query) ? 60 : 0;
    return score ? { folder, score } : null;
  }).filter(Boolean).sort((a, b) => b.score - a.score || compareFolderOrder(a.folder, b.folder)).map(result => result.folder);
}

const NEST_DECOR_STORAGE_KEY = 'shiye-nest-decor-v1';
const NEST_EXPANSION_STORAGE_KEY = 'shiye-nest-expansions-v1';
const NEST_EXPANSIONS = [
  { id: 'garden', threshold: 5, label: '花園', icon: '🌷', description: '在庭院開一小片花圃。' },
  { id: 'patio', threshold: 15, label: '戶外餐區', icon: '🍽️', description: '加上一座露天桌椅平台。' },
  { id: 'pool', threshold: 30, label: '游泳池', icon: '🏊', description: '在庭院後方擴建泳池。' },
  { id: 'second-floor', threshold: 50, label: '二樓', icon: '🏠', description: '為小窩加上一層新空間。' }
];
const NEST_DECORATIONS = [
  { id: 'potted-plant', threshold: 1, label: '窗邊小盆栽', icon: '🪴', kind: 'furniture', room: 'living', x: 78, y: 50 },
  { id: 'reading-lamp', openThreshold: 10, label: '閱讀燈', icon: '🪔', kind: 'furniture', room: 'study', x: 22, y: 48 },
  { id: 'book-shelf', threshold: 10, label: '迷你書架', icon: '📚', kind: 'furniture', room: 'study', x: 80, y: 48 },
  { id: 'soft-rug', openThreshold: 50, label: '柔軟地毯', icon: '🧶', kind: 'furniture', room: 'living', x: 49, y: 77 },
  { id: 'lavender-wallpaper', threshold: 25, label: '薰衣草壁紙', icon: '🪻', kind: 'wallpaper' },
  { id: 'sunny-wallpaper', openThreshold: 100, label: '晴日壁紙', icon: '☀️', kind: 'wallpaper' },
  { id: 'wall-clock', openThreshold: 8, label: '木質掛鐘', icon: '🕰️', kind: 'furniture', room: 'living', x: 48, y: 19 },
  { id: 'sofa-cushions', threshold: 8, label: '沙發抱枕', icon: '🛋️', kind: 'furniture', room: 'living', x: 48, y: 68 },
  { id: 'coffee-table-books', openThreshold: 18, label: '咖啡桌讀物', icon: '📕', kind: 'furniture', room: 'living', x: 47, y: 78 },
  { id: 'floor-lamp', threshold: 15, label: '落地燈', icon: '💡', kind: 'furniture', room: 'living', x: 18, y: 56 },
  { id: 'tea-set', openThreshold: 30, label: '午後茶具', icon: '🫖', kind: 'furniture', room: 'living', x: 63, y: 78 },
  { id: 'kitchen-herbs', threshold: 12, label: '廚房香草盆', icon: '🌿', kind: 'furniture', room: 'kitchen', x: 26, y: 40 },
  { id: 'hanging-pan', openThreshold: 35, label: '牆上的小鍋', icon: '🍳', kind: 'furniture', room: 'kitchen', x: 78, y: 22 },
  { id: 'fruit-bowl', threshold: 18, label: '餐桌水果碗', icon: '🍎', kind: 'furniture', room: 'dining', x: 64, y: 50 },
  { id: 'bedside-lamp', openThreshold: 40, label: '床頭小燈', icon: '🛏️', kind: 'furniture', room: 'bedroom', x: 22, y: 67 },
  { id: 'bed-plush', threshold: 15, label: '柔軟玩偶', icon: '🧸', kind: 'furniture', room: 'bedroom', x: 75, y: 52 },
  { id: 'bedroom-rug', openThreshold: 60, label: '臥室地毯', icon: '🟫', kind: 'furniture', room: 'bedroom', x: 49, y: 78 },
  { id: 'study-globe', threshold: 20, label: '書桌地球儀', icon: '🌍', kind: 'furniture', room: 'study', x: 68, y: 56 },
  { id: 'desk-plant', openThreshold: 80, label: '書房綠意', icon: '🪴', kind: 'furniture', room: 'study', x: 24, y: 58 },
  { id: 'dining-vase', threshold: 25, label: '餐桌鮮花', icon: '💐', kind: 'furniture', room: 'dining', x: 36, y: 50 }
];
const NEST_PERSON_SLOTS = [{ room: 'living', x: 53, y: 58 }, { room: 'kitchen', x: 51, y: 58 }, { room: 'bedroom', x: 52, y: 59 }, { room: 'study', x: 53, y: 59 }, { room: 'dining', x: 52, y: 59 }];
const NEST_ROOMS = [
  { id: 'living', label: '客廳', prop: 'sofa' },
  { id: 'kitchen', label: '廚房', prop: 'kitchen' },
  { id: 'bedroom', label: '臥室', prop: 'bed' },
  { id: 'study', label: '書房', prop: 'desk' },
  { id: 'dining', label: '餐廳', prop: 'table' }
];
const NEST_ROOM_WORLD_POSITIONS = {
  living: { x: -4.25, z: 2.15 },
  kitchen: { x: 4.2, z: 2.15 },
  bedroom: { x: -4.2, z: -2.1 },
  study: { x: 4.2, z: -2.1 },
  dining: { x: 0, z: 0 }
};
const NEST_ROOM_WALK_PATHS = {
  living: [{ x: -4.35, z: 2.25 }, { x: -3.65, z: 2.25 }, { x: -3.65, z: -4.35 }, { x: -6.35, z: -4.35 }, { x: -6.35, z: -0.35 }, { x: -6.35, z: 2.25 }, { x: -4.35, z: 3.36, y: 0.48, activity: 'sit', facing: Math.PI }],
  kitchen: [{ x: 4.05, z: 2.6 }, { x: 2.35, z: 2.6 }, { x: 2.35, z: 0.35 }, { x: 5.0, z: 0.35 }, { x: 6.82, z: 0.35 }, { x: 6.82, z: 2.9 }, { x: 4.05, z: 3.08, y: 0.06, activity: 'cook', facing: 0 }],
  bedroom: [{ x: -4.1, z: -0.92 }, { x: -4.1, z: -2.2, y: 1.04, activity: 'sleep', facing: Math.PI / 2 }, { x: -4.1, z: -0.92 }, { x: -1.95, z: -0.55 }, { x: -1.85, z: -4.35 }, { x: -6.55, z: -4.3 }, { x: -6.55, z: -0.55 }],
  study: [{ x: 4.25, z: -1.15 }, { x: 6.6, z: -1.15 }, { x: 6.6, z: -4.55 }, { x: 2.05, z: -4.55 }, { x: 2.0, z: -2.15 }, { x: 4.25, z: -2.3, y: 0.43, activity: 'read', facing: Math.PI }],
  dining: [{ x: -2.65, z: -2.15 }, { x: 2.65, z: -2.15 }, { x: 2.65, z: 2.15 }, { x: -2.65, z: 2.15 }, { x: -2.65, z: -0.95 }, { x: -0.88, z: -0.98, y: 0.74, activity: 'eat', facing: 0 }],
  garden: [{ x: -10.9, z: 5.9 }, { x: -10.9, z: 9.2 }, { x: 0, z: 9.2 }, { x: 10.9, z: 9.2 }, { x: 10.9, z: 5.9 }, { x: 10.62, z: 7.6, y: -0.035, activity: 'garden', facing: -Math.PI / 2 }, { x: 10.9, z: 9.2 }, { x: 0, z: 9.2 }, { x: -10.9, z: 9.2 }, { x: -10.9, z: 5.9 }, { x: -10.62, z: 7.6, y: -0.035, activity: 'garden', facing: Math.PI / 2 }],
  patio: [{ x: 11.9, z: 0 }, { x: 11.9, z: 1.6 }, { x: 8.0, z: 1.6 }, { x: 8.0, z: -1.6 }, { x: 11.9, z: -1.6 }, { x: 10.7, z: 0, y: 0.1, activity: 'eat', facing: -Math.PI / 2 }],
  pool: [{ x: 0, z: -4.1, y: 0.06 }, { x: 0, z: -5.9, y: -0.34 }, { x: -2.4, z: -7.3, y: -0.34 }, { x: 2.4, z: -7.3, y: -0.34 }, { x: 0, z: -8.8, y: -0.12, activity: 'swim' }, { x: 0, z: -9.4, y: -0.34 }],
  upstairs: [{ x: -6.2, z: -1.2, y: 3.685 }, { x: -6.2, z: -4.6, y: 3.685 }, { x: -2.2, z: -4.6, y: 3.685 }, { x: 3.9, z: -4.6, y: 3.685 }, { x: 6.4, z: -1.15, y: 3.685 }, { x: 3.9, z: -2.75, y: 3.81, activity: 'read', facing: Math.PI }, { x: 6.4, z: -1.15, y: 3.685 }, { x: 6.4, z: 0.8, y: 3.685 }, { x: -2.0, z: -1.2, y: 3.685 }, { x: -6.2, z: -1.2, y: 3.685 }, { x: -4.0, z: -2.6, y: 4.62, activity: 'sleep', facing: Math.PI / 2 }, { x: -6.2, z: -1.2, y: 3.685 }]
};

const NEST_ACTIVITY_SPOTS = [
  { id: 'living-sofa', label: '沙發 · 坐下休息', icon: '🛋️', activity: 'sit', facing: Math.PI, position: { x: -4.35, y: 0.48, z: 3.36 } },
  { id: 'kitchen-stove', label: '廚房 · 料理', icon: '🍳', activity: 'cook', facing: 0, position: { x: 4.05, y: 0.06, z: 3.08 } },
  { id: 'bedroom-bed', label: '臥室 · 睡覺', icon: '🛏️', activity: 'sleep', facing: Math.PI / 2, position: { x: -4.1, y: 1.04, z: -2.2 } },
  { id: 'study-chair', label: '書房 · 坐下閱讀', icon: '📖', activity: 'read', facing: Math.PI, position: { x: 4.25, y: 0.43, z: -2.3 } },
  { id: 'dining-table', label: '餐桌 · 用餐', icon: '🍽️', activity: 'eat', facing: 0, position: { x: -0.88, y: 0.74, z: -0.98 } },
  { id: 'garden-left', label: '花園 · 澆水', icon: '🌱', activity: 'garden', facing: Math.PI / 2, expansion: 'garden', position: { x: -10.62, y: -0.035, z: 7.6 } },
  { id: 'garden-right', label: '花園 · 澆水', icon: '🌱', activity: 'garden', facing: -Math.PI / 2, expansion: 'garden', position: { x: 10.62, y: -0.035, z: 7.6 } },
  { id: 'patio-table', label: '戶外餐桌 · 用餐', icon: '🥣', activity: 'eat', facing: -Math.PI / 2, expansion: 'patio', position: { x: 10.7, y: 0.1, z: 0 } },
  { id: 'pool-water', label: '游泳池 · 游泳', icon: '🏊', activity: 'swim', facing: 0, expansion: 'pool', position: { x: 0, y: -0.12, z: -8.8 } },
  { id: 'upstairs-study', label: '二樓 · 閱讀', icon: '📚', activity: 'read', facing: Math.PI, expansion: 'second-floor', position: { x: 3.9, y: 3.81, z: -2.75 } },
  { id: 'upstairs-bed', label: '二樓 · 睡覺', icon: '🛏️', activity: 'sleep', facing: Math.PI / 2, expansion: 'second-floor', position: { x: -4.0, y: 4.62, z: -2.6 } }
];

const NEST_EXPANSION_VISITOR_SLOTS = {
  garden: [
    { room: 'garden', x: -8.65, y: 6.8 },
    { room: 'garden', x: 8.65, y: 6.8 }
  ],
  patio: [
    { room: 'patio', x: 9.45, y: 0.65 },
    { room: 'patio', x: 10.7, y: 1.3 }
  ],
  pool: [
    { room: 'pool', x: -1.1, y: -8.5 },
    { room: 'pool', x: 1.1, y: -9.2 }
  ],
  'second-floor': [
    { room: 'upstairs', x: -4.0, y: -2.6, floorY: 3.685 },
    { room: 'upstairs', x: 3.6, y: -2.7, floorY: 3.685 }
  ]
};

function nestPersonSlotsForExpansions(expansions) {
  return [
    ...NEST_PERSON_SLOTS.map(slot => ({ ...slot, floorY: 0.06 })),
    ...[...expansions].flatMap(id => NEST_EXPANSION_VISITOR_SLOTS[id] || [])
  ];
}

function isNestDecorationUnlocked(item, bookmarks = activeBookmarks(), openCount = bookmarks.reduce((total, bookmark) => total + (Number(bookmark.openCount) || 0), 0)) {
  return (!item.threshold || bookmarks.length >= item.threshold) && (!item.openThreshold || openCount >= item.openThreshold);
}

function nestDecorSelection() {
  try {
    const value = JSON.parse(localStorage.getItem(`${NEST_DECOR_STORAGE_KEY}-${state.user?.uid || 'guest'}`) || '[]');
    return Array.isArray(value) ? value.filter(id => NEST_DECORATIONS.some(item => item.id === id && isNestDecorationUnlocked(item))) : [];
  } catch { return []; }
}

function nestExpansionSelection() {
  try {
    const value = JSON.parse(localStorage.getItem(`${NEST_EXPANSION_STORAGE_KEY}-${state.user?.uid || 'guest'}`) || '[]');
    const unlockedIds = new Set(NEST_EXPANSIONS.filter(item => activeBookmarks().length >= item.threshold).map(item => item.id));
    return Array.isArray(value) ? value.filter(id => NEST_EXPANSIONS.some(item => item.id === id) && unlockedIds.has(id)) : [];
  } catch { return []; }
}

function toggleNestExpansion(id) {
  const item = NEST_EXPANSIONS.find(candidate => candidate.id === id);
  if (!item || activeBookmarks().length < item.threshold) return;
  const selected = new Set(nestExpansionSelection());
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  try { localStorage.setItem(`${NEST_EXPANSION_STORAGE_KEY}-${state.user?.uid || 'guest'}`, JSON.stringify([...selected])); }
  catch { toast('無法在此瀏覽器儲存小窩擴建。', 'error'); }
}

function toggleNestDecoration(id) {
  const item = NEST_DECORATIONS.find(candidate => candidate.id === id);
  const bookmarks = activeBookmarks();
  if (!item || !isNestDecorationUnlocked(item, bookmarks)) return;
  const selected = new Set(nestDecorSelection());
  if (item.kind === 'wallpaper') {
    NEST_DECORATIONS.filter(candidate => candidate.kind === 'wallpaper').forEach(candidate => selected.delete(candidate.id));
    if (!nestDecorSelection().includes(id)) selected.add(id);
  } else if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  try { localStorage.setItem(`${NEST_DECOR_STORAGE_KEY}-${state.user?.uid || 'guest'}`, JSON.stringify([...selected])); }
  catch { toast('無法在此瀏覽器儲存小窩布置。', 'error'); }
}

function shuffledItems(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function chooseNestVisitors(bookmarks, capacity = NEST_PERSON_SLOTS.length) {
  const targetCount = Math.min(bookmarks.length, capacity);
  if (targetCount < 2) return shuffledItems(bookmarks).slice(0, targetCount);
  const relatedGroups = new Map();
  const addToGroup = (key, item) => {
    if (!relatedGroups.has(key)) relatedGroups.set(key, []);
    relatedGroups.get(key).push(item);
  };
  bookmarks.forEach(item => {
    if (item.folderId && getFolder(item.folderId)) addToGroup(`folder:${item.folderId}`, item);
    [...new Set((item.tags || []).map(tag => String(tag).trim().toLocaleLowerCase('zh-Hant')).filter(Boolean))].forEach(tag => addToGroup(`tag:${tag}`, item));
  });
  const availableGroups = [...relatedGroups.values()].filter(group => group.length > 1);
  if (!availableGroups.length) return shuffledItems(bookmarks).slice(0, targetCount);
  const pairGroup = availableGroups[Math.floor(Math.random() * availableGroups.length)];
  const pair = shuffledItems(pairGroup).slice(0, 2);
  const pairIds = new Set(pair.map(item => item.id));
  const otherVisitors = shuffledItems(bookmarks.filter(item => !pairIds.has(item.id))).slice(0, targetCount - pair.length);
  return shuffledItems([...pair, ...otherVisitors]);
}

function nestPersonMarkup(item, slot) {
  const host = normalizeUrlInput(item.url)?.hostname || item.url;
  const letter = host.replace(/^www\./i, '').charAt(0).toUpperCase() || '網';
  return `<button type="button" class="nest-person" data-open="${esc(item.id)}" style="left:${slot.x}%;top:${slot.y}%" title="開啟 ${esc(item.title)}"><span class="nest-person-avatar ${siteMarkTone(item.url)}"><i>${esc(letter)}</i><b></b></span><span class="nest-person-name">${esc(item.title)}</span></button>`;
}

function nestFloorplanMarkup(members, selectedDecor, wallpaper) {
  return `<div class="nest-floorplan ${wallpaper ? `wallpaper-${wallpaper.id}` : ''}" aria-label="小窩一樓平面配置"><div class="nest-plan-toolbar"><strong>小窩平面配置</strong><span>1F　·　俯視圖</span><span class="nest-plan-north">N ↑</span></div><div class="nest-floorplan-grid">${NEST_ROOMS.map(room => {
    const residents = members.map((item, index) => ({ item, slot: NEST_PERSON_SLOTS[state.nestSceneSlotIndexes[index]] })).filter(entry => entry.slot.room === room.id).map(entry => nestPersonMarkup(entry.item, entry.slot)).join('');
    const furniture = NEST_DECORATIONS.filter(item => item.kind === 'furniture' && item.room === room.id && selectedDecor.has(item.id)).map(item => `<span class="nest-scene-furniture" style="left:${item.x}%;top:${item.y}%" aria-label="${item.label}">${item.icon}</span>`).join('');
    return `<section class="nest-plan-room room-${room.id}"><span class="nest-plan-room-label">${room.label}</span><span class="nest-room-prop prop-${room.prop}" aria-hidden="true"><i></i><b></b><em></em></span>${furniture}${residents}</section>`;
  }).join('')}<span class="nest-plan-door door-left" aria-hidden="true"></span><span class="nest-plan-door door-right" aria-hidden="true"></span></div><div class="nest-plan-scale"><span>入口</span><span>資料夾入口列於下方</span><span class="nest-scale-line"></span></div></div>`;
}

let nestThreeModulePromise = null;
function loadNestThree() {
  if (!nestThreeModulePromise) {
    nestThreeModulePromise = import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js').catch(error => {
      nestThreeModulePromise = null;
      throw error;
    });
  }
  return nestThreeModulePromise;
}

function buildNest3DBox(THREE, parent, size, position, color, options = {}) {
  const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const material = new THREE.MeshStandardMaterial({ color, map: options.map || null, roughness: options.roughness ?? 0.82, metalness: options.metalness ?? 0, transparent: options.transparent ?? false, opacity: options.opacity ?? 1 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = options.castShadow !== false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createNestFloorTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = '#c7a77e';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const plankColors = ['#d8bd98', '#cbaa82', '#e0c6a0', '#cfb18a', '#d4b791'];
  const plankHeight = 64;
  for (let row = 0; row < 8; row += 1) {
    const offset = row % 2 ? -82 : 0;
    for (let column = -1; column < 4; column += 1) {
      const x = column * 170 + offset;
      context.fillStyle = plankColors[(row + column + 12) % plankColors.length];
      context.fillRect(x + 1, row * plankHeight + 1, 168, plankHeight - 2);
      context.fillStyle = '#9a7655';
      context.globalAlpha = 0.18;
      context.fillRect(x, row * plankHeight, 1, plankHeight);
      context.fillRect(x + 169, row * plankHeight, 1, plankHeight);
      context.fillRect(x, row * plankHeight, 170, 1);
      context.globalAlpha = 0.12;
      for (let grain = 0; grain < 4; grain += 1) {
        context.beginPath();
        context.moveTo(x + 12, row * plankHeight + 10 + grain * 12);
        context.bezierCurveTo(x + 58, row * plankHeight + 4 + grain * 12, x + 107, row * plankHeight + 17 + grain * 12, x + 154, row * plankHeight + 9 + grain * 12);
        context.strokeStyle = '#805e43';
        context.lineWidth = 1;
        context.stroke();
      }
      context.globalAlpha = 1;
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.5, 1.2);
  return texture;
}

function buildNest3DRoof(THREE, parent) {
  const roof = new THREE.Group();
  roof.visible = false;
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x8d685d, roughness: 0.72 });
  const panel = (side) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.22, 11.6), roofMaterial);
    mesh.position.set(side * 3.5, 5.45, 0);
    mesh.rotation.z = side * -0.42;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roof.add(mesh);
  };
  panel(-1);
  panel(1);
  const gable = new THREE.Shape();
  gable.moveTo(-7.05, 0);
  gable.lineTo(7.05, 0);
  gable.lineTo(0, 3.28);
  gable.closePath();
  const gableGeometry = new THREE.ShapeGeometry(gable);
  const gableMaterial = new THREE.MeshStandardMaterial({ color: 0xe8ddc9, side: THREE.DoubleSide, roughness: 0.9 });
  [-5.65, 5.65].forEach(z => {
    const mesh = new THREE.Mesh(gableGeometry, gableMaterial);
    mesh.position.set(0, 3.48, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roof.add(mesh);
  });
  // Eaves and ridge make the silhouette read as a pitched roof from every side.
  buildNest3DBox(THREE, roof, [0.28, 0.28, 11.9], [0, 7.16, 0], 0x76554b);
  [-1, 1].forEach(side => buildNest3DBox(THREE, roof, [0.25, 0.3, 11.8], [side * 7.05, 3.9, 0], 0x76554b));
  buildNest3DBox(THREE, roof, [14.1, 0.22, 0.28], [0, 3.84, 5.78], 0x76554b);
  buildNest3DBox(THREE, roof, [14.1, 0.22, 0.28], [0, 3.84, -5.78], 0x76554b);
  parent.add(roof);
  return roof;
}

function createNestSky(THREE, scene, fog, hemisphere, sunlight, timeLabel) {
  const stops = [
    { minute: 0, top: '#101a33', horizon: '#4a526f', light: '#a2adc7', intensity: 0.35 },
    { minute: 270, top: '#202e4a', horizon: '#946b7a', light: '#edb08d', intensity: 0.7 },
    { minute: 360, top: '#5b8db0', horizon: '#f2b18a', light: '#ffd19b', intensity: 1.55 },
    { minute: 510, top: '#78b7dd', horizon: '#d6edf4', light: '#fff4dc', intensity: 2.65 },
    { minute: 960, top: '#78b7dd', horizon: '#d6edf4', light: '#fff4dc', intensity: 2.65 },
    { minute: 1080, top: '#5a638c', horizon: '#f39b78', light: '#ffbd83', intensity: 1.65 },
    { minute: 1170, top: '#242747', horizon: '#775c79', light: '#d39a9a', intensity: 0.65 },
    { minute: 1440, top: '#101a33', horizon: '#4a526f', light: '#a2adc7', intensity: 0.35 }
  ];
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 384;
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  scene.background = texture;

  const drawCloud = (x, y, scale, color, alpha) => {
    context.save();
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, 43 * scale, 12 * scale, 0, 0, Math.PI * 2);
    context.ellipse(x - 23 * scale, y + 1 * scale, 20 * scale, 11 * scale, 0, 0, Math.PI * 2);
    context.ellipse(x + 3 * scale, y - 9 * scale, 25 * scale, 17 * scale, 0, 0, Math.PI * 2);
    context.ellipse(x + 28 * scale, y - 1 * scale, 24 * scale, 12 * scale, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  };
  const update = () => {
    const now = new Date();
    const minute = now.getHours() * 60 + now.getMinutes();
    let left = stops[0];
    let right = stops[1];
    for (let index = 0; index < stops.length - 1; index += 1) {
      if (minute >= stops[index].minute && minute <= stops[index + 1].minute) {
        left = stops[index];
        right = stops[index + 1];
        break;
      }
    }
    const mix = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), (minute - left.minute) / Math.max(1, right.minute - left.minute));
    const topColor = mix(left.top, right.top);
    const horizonColor = mix(left.horizon, right.horizon);
    const skyGradient = context.createLinearGradient(0, 0, 0, canvas.height);
    skyGradient.addColorStop(0, `#${topColor.getHexString()}`);
    skyGradient.addColorStop(1, `#${horizonColor.getHexString()}`);
    context.fillStyle = skyGradient;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const hour = minute / 60;
    const daylight = Math.max(0, Math.min(1, (hour - 5.25) / 1.2, (19.1 - hour) / 1.2));
    const dayProgress = Math.max(0, Math.min(1, (hour - 5.35) / 13.3));
    if (daylight > 0) {
      const x = 75 + dayProgress * 618;
      const y = 218 - Math.sin(dayProgress * Math.PI) * 112;
      const glow = context.createRadialGradient(x, y, 6, x, y, 55);
      glow.addColorStop(0, `rgba(255,238,190,${0.48 * daylight})`);
      glow.addColorStop(1, 'rgba(255,238,190,0)');
      context.fillStyle = glow;
      context.fillRect(x - 60, y - 60, 120, 120);
      context.beginPath();
      context.arc(x, y, 19, 0, Math.PI * 2);
      context.fillStyle = `rgba(255,244,208,${0.96 * daylight})`;
      context.fill();
    }

    const night = 1 - daylight;
    if (night > 0.05) {
      for (let index = 0; index < 54; index += 1) {
        const x = (index * 137 + 41) % canvas.width;
        const y = (index * 71 + 23) % 188;
        const radius = index % 9 === 0 ? 2 : 1.15;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(255,248,225,${night * (0.32 + (index % 4) * 0.13)})`;
        context.fill();
      }
      const moonX = 610 - dayProgress * 330;
      context.beginPath();
      context.arc(moonX, 89, 18, 0, Math.PI * 2);
      context.fillStyle = `rgba(247,239,205,${night * 0.92})`;
      context.fill();
      context.beginPath();
      context.arc(moonX + 8, 82, 16, 0, Math.PI * 2);
      context.fillStyle = `rgba(${topColor.r * 255},${topColor.g * 255},${topColor.b * 255},${night * 0.95})`;
      context.fill();
    }

    const cloudColor = hour > 18.5 || hour < 5.2 ? '#d9d7ea' : hour < 8 || hour > 16 ? '#ffe5db' : '#ffffff';
    const cloudAlpha = hour > 18.5 || hour < 5.2 ? 0.13 : 0.31;
    drawCloud(145, 142, 0.72, cloudColor, cloudAlpha);
    drawCloud(385, 187, 0.54, cloudColor, cloudAlpha * 0.85);
    drawCloud(650, 131, 0.78, cloudColor, cloudAlpha * 0.72);
    texture.needsUpdate = true;
    fog.color.copy(horizonColor);
    sunlight.color.set(left.light).lerp(new THREE.Color(right.light), (minute - left.minute) / Math.max(1, right.minute - left.minute));
    sunlight.intensity = left.intensity + (right.intensity - left.intensity) * ((minute - left.minute) / Math.max(1, right.minute - left.minute));
    sunlight.position.set(Math.sin((hour - 12) / 12 * Math.PI) * 11, 5 + daylight * 10, Math.cos((hour - 12) / 12 * Math.PI) * 10);
    hemisphere.intensity = 0.7 + sunlight.intensity * 0.48;
    const period = hour < 5 ? '深夜' : hour < 8 ? '清晨' : hour < 16 ? '白天' : hour < 19 ? '黃昏' : '夜晚';
    timeLabel.textContent = `當地時間 · ${period}`;
    timeLabel.title = `依裝置時間更新，現在 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };
  update();
  return { texture, update };
}

function nest3DWindow(THREE, parent, x, y, z, side = 'back') {
  const frame = side === 'back'
    ? buildNest3DBox(THREE, parent, [1.8, 1.25, 0.12], [x, y, z], 0xb79b78)
    : buildNest3DBox(THREE, parent, [0.12, 1.25, 1.8], [x, y, z], 0xb79b78);
  const glass = side === 'back'
    ? buildNest3DBox(THREE, parent, [1.55, 1.02, 0.08], [x, y, z + 0.02], 0xa8d6e4, { roughness: 0.28, metalness: 0.05 })
    : buildNest3DBox(THREE, parent, [0.08, 1.02, 1.55], [x - 0.02, y, z], 0xa8d6e4, { roughness: 0.28, metalness: 0.05 });
  glass.material.transparent = true;
  glass.material.opacity = 0.82;
  if (side === 'back') {
    buildNest3DBox(THREE, parent, [0.07, 1.05, 0.12], [x, y, z + 0.08], 0xf1eadb, { castShadow: false });
    buildNest3DBox(THREE, parent, [1.65, 0.07, 0.12], [x, y, z + 0.08], 0xf1eadb, { castShadow: false });
  } else {
    buildNest3DBox(THREE, parent, [0.12, 1.05, 0.07], [x - 0.08, y, z], 0xf1eadb, { castShadow: false });
    buildNest3DBox(THREE, parent, [0.12, 0.07, 1.65], [x - 0.08, y, z], 0xf1eadb, { castShadow: false });
  }
  return frame;
}

function buildNest3DPerson(THREE, parent, item, roomPosition, onOpen) {
  const colors = [0x6f988e, 0x907faa, 0xc77f73, 0x738bb0];
  const person = new THREE.Group();
  person.position.set(roomPosition.x, roomPosition.y ?? roomPosition.floorY ?? 0.06, roomPosition.z);
  person.userData.bookmarkId = item.id;
  parent.add(person);
  const host = normalizeUrlInput(item.url)?.hostname || item.url;
  let hash = 0;
  for (const character of host) hash = (Math.imul(hash, 31) + character.codePointAt(0)) | 0;
  const tone = Math.abs(hash) % colors.length;
  const skin = [0xe7bd9c, 0xf0c6a2, 0xdba985, 0xf0d0ae][tone];
  const shirt = colors[tone];
  const sphere = (radius, color, pos, scale = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    person.add(mesh);
    return mesh;
  };
  const cylinder = (radiusTop, radiusBottom, height, color, pos, radialSegments = 10) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments), new THREE.MeshStandardMaterial({ color, roughness: 0.84 }));
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.castShadow = true;
    person.add(mesh);
    return mesh;
  };
  const torso = cylinder(0.28, 0.34, 0.62, shirt, [0, 0.7, 0]);
  const makeLimb = (x, y, color, length, radius, z = 0) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.88, radius, length, 9), new THREE.MeshStandardMaterial({ color, roughness: 0.84 }));
    mesh.position.y = -length / 2;
    mesh.castShadow = true;
    pivot.add(mesh);
    person.add(pivot);
    return pivot;
  };
  const leftLeg = makeLimb(-0.13, 0.42, 0x555565, 0.45, 0.12);
  const rightLeg = makeLimb(0.13, 0.42, 0x555565, 0.45, 0.12);
  const leftArm = makeLimb(-0.3, 0.93, skin, 0.42, 0.085);
  const rightArm = makeLimb(0.3, 0.93, skin, 0.42, 0.085);
  const wateringCan = new THREE.Group();
  const canMaterial = new THREE.MeshStandardMaterial({ color: 0x6d9e9a, roughness: 0.58 });
  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.16, 10), canMaterial);
  canBody.position.set(0, -0.42, 0.06);
  wateringCan.add(canBody);
  const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.2, 8), canMaterial);
  canSpout.position.set(0, -0.38, 0.2);
  canSpout.rotation.x = Math.PI / 3;
  wateringCan.add(canSpout);
  const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI), canMaterial);
  canHandle.position.set(0, -0.33, 0.015);
  canHandle.rotation.z = Math.PI;
  wateringCan.add(canHandle);
  wateringCan.visible = false;
  rightArm.add(wateringCan);
  const cookingUtensil = new THREE.Group();
  const spoonMaterial = new THREE.MeshStandardMaterial({ color: 0x9b7654, roughness: 0.72 });
  const spoonHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.28, 7), spoonMaterial);
  spoonHandle.position.set(0, -0.42, 0.08);
  cookingUtensil.add(spoonHandle);
  const spoonHead = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), spoonMaterial);
  spoonHead.position.set(0, -0.55, 0.08);
  spoonHead.scale.set(0.75, 0.55, 1.4);
  cookingUtensil.add(spoonHead);
  cookingUtensil.visible = false;
  rightArm.add(cookingUtensil);
  const eatingUtensil = new THREE.Group();
  const forkMaterial = new THREE.MeshStandardMaterial({ color: 0xc5cbd0, metalness: 0.62, roughness: 0.34 });
  const forkHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.25, 7), forkMaterial);
  forkHandle.position.set(0, -0.4, 0.08);
  eatingUtensil.add(forkHandle);
  const forkHead = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), forkMaterial);
  forkHead.position.set(0, -0.53, 0.08);
  forkHead.scale.set(0.55, 1.1, 0.72);
  eatingUtensil.add(forkHead);
  eatingUtensil.visible = false;
  rightArm.add(eatingUtensil);
  const cookingSteam = new THREE.Group();
  [0, 1, 2].forEach(index => {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 7), new THREE.MeshBasicMaterial({ color: 0xfff8e8, transparent: true, opacity: 0.58 }));
    puff.position.set((index - 1) * 0.12, 0.08 + index * 0.1, 0);
    puff.scale.set(0.78, 1.3, 0.78);
    cookingSteam.add(puff);
  });
  cookingSteam.position.set(0, 1.25, 0.58);
  cookingSteam.visible = false;
  person.add(cookingSteam);
  const wateringDrops = new THREE.Group();
  const waterMaterial = new THREE.MeshStandardMaterial({ color: 0x69c5df, emissive: 0x246c83, emissiveIntensity: 0.3, roughness: 0.28 });
  [0, 1, 2, 3].forEach(index => {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 7), waterMaterial);
    drop.position.set((index % 2 ? 0.055 : -0.055), 0.12 - index * 0.07, 0.46 + index * 0.11);
    drop.scale.set(0.8, 1.35, 0.8);
    wateringDrops.add(drop);
  });
  wateringDrops.visible = false;
  person.add(wateringDrops);
  const readingBook = new THREE.Group();
  const bookCover = new THREE.MeshStandardMaterial({ color: 0x9d6957, roughness: 0.8 });
  const bookPages = new THREE.MeshStandardMaterial({ color: 0xf2e6ce, roughness: 0.92 });
  const bookLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.24), bookPages);
  bookLeft.position.set(-0.095, 0, 0);
  readingBook.add(bookLeft);
  const bookRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.24), bookPages);
  bookRight.position.set(0.095, 0, 0);
  readingBook.add(bookRight);
  const bookSpine = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.055, 0.25), bookCover);
  readingBook.add(bookSpine);
  readingBook.position.set(0, 0.53, 0.31);
  readingBook.visible = false;
  person.add(readingBook);
  const swimRipples = new THREE.Group();
  const rippleMaterial = new THREE.MeshBasicMaterial({ color: 0xb6f2f0, transparent: true, opacity: 0.62, side: THREE.DoubleSide });
  [0, 1, 2].forEach(index => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28 + index * 0.12, 0.018, 6, 24), rippleMaterial.clone());
    ring.rotation.x = Math.PI / 2;
    ring.position.set((index - 1) * 0.36, 0, 0);
    swimRipples.add(ring);
  });
  swimRipples.visible = false;
  parent.add(swimRipples);
  const head = sphere(0.245, skin, [0, 1.27, 0]);
  const hair = sphere(0.25, [0x553f38, 0x3e3540, 0x534436, 0x4b3d35][tone], [0, 1.42, -0.035], [1.02, 0.58, 1.02]);
  sphere(0.03, 0x443d37, [-0.08, 1.29, 0.2], [0.8, 0.8, 0.45]);
  sphere(0.03, 0x443d37, [0.08, 1.29, 0.2], [0.8, 0.8, 0.45]);
  const label = document.createElement('div');
  label.className = 'nest3d-person-info-trigger';
  label.setAttribute('aria-label', `${item.title}，點選查看收藏資訊`);
  label.setAttribute('aria-expanded', 'false');
  label.title = '點選查看網頁資訊';
  label.setAttribute('role', 'button');
  label.tabIndex = 0;
  label.innerHTML = `<span class="nest3d-person-info-card"><strong>${esc(item.title)}</strong><span>收藏於 ${esc(formatDate(item.createdAt))}</span><span>已開啟 ${Number(item.openCount) || 0} 次</span><button type="button" class="nest3d-person-open-link" data-open="${esc(item.id)}">開啟網頁　↗</button></span>`;
  label.addEventListener('click', event => {
    if (event.target.closest('[data-open]')) return;
    if (label.dataset.ignorePointerClick || label.dataset.dragSuppressed) {
      delete label.dataset.ignorePointerClick;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    event.stopPropagation();
    document.querySelectorAll('.nest3d-person-info-trigger.is-open').forEach(openLabel => {
      if (openLabel !== label) { openLabel.classList.remove('is-open'); openLabel.setAttribute('aria-expanded', 'false'); }
    });
    const isOpen = !label.classList.contains('is-open');
    label.classList.toggle('is-open', isOpen);
    label.setAttribute('aria-expanded', String(isOpen));
  });
  label.addEventListener('keydown', event => {
    if (event.target !== label) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); label.click(); }
  });
  label.addEventListener('contextmenu', event => event.preventDefault());
  const overlay = parent.userData.labelOverlay;
  overlay.append(label);
  const bubble = document.createElement('div');
  bubble.className = 'nest3d-chat-bubble';
  bubble.setAttribute('role', 'status');
  bubble.setAttribute('aria-live', 'polite');
  overlay.append(bubble);
  const activityBadge = document.createElement('span');
  activityBadge.className = 'nest3d-activity-badge';
  activityBadge.setAttribute('aria-hidden', 'true');
  overlay.append(activityBadge);
  return { person, label, bubble, activityBadge, talkButton: null, leftLeg, rightLeg, leftArm, rightArm, torso, head, hair, wateringCan, cookingUtensil, eatingUtensil, cookingSteam, wateringDrops, readingBook, swimRipples, item };
}

async function renderNest3D(members, selectedDecor, wallpaper, conversationPairs = [], selectedExpansions = new Set(), visitorSlots = NEST_PERSON_SLOTS) {
  const host = $('#nest3dScene');
  if (!host) return;
  host.innerHTML = '<div class="nest3d-loading">正在準備小窩 3D 場景…</div>';
  let THREE;
  try { THREE = await loadNestThree(); }
  catch {
    if (host.isConnected) host.innerHTML = '<div class="nest3d-error"><strong>3D 場景暫時無法載入</strong><span>請確認網路連線後重新整理此頁面。</span></div>';
    return;
  }
  if (!host.isConnected || state.view !== 'journey') return;

  host.innerHTML = '<div class="nest3d-overlay"></div><div class="nest3d-canvas" role="img" aria-label="可旋轉的小窩 3D 房屋與庭院場景"></div><div class="nest3d-toolbar"><span class="nest3d-gesture-hint" title="電腦按住角色拖曳；手機長按後拖曳。拖到亮起的區域即可安排活動。">拖曳角色安排活動 · 空白處旋轉</span><div><span data-nest3d-time>依當地時間</span><button type="button" data-nest3d-roof>看房屋外觀</button><button type="button" data-nest3d-reset>重設視角</button></div></div>';
  const canvasHost = host.querySelector('.nest3d-canvas');
  const overlay = host.querySelector('.nest3d-overlay');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8e3d9);
  scene.fog = new THREE.Fog(0xe8e3d9, 26, 50);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 90);
  const target = new THREE.Vector3(0, 0.55, 0);
  const defaultCameraRadius = selectedExpansions.size ? 27 : 24;
  const cameraSpherical = new THREE.Spherical(defaultCameraRadius, 0.82, 0.68);
  const setCamera = () => {
    camera.position.setFromSpherical(cameraSpherical).add(target);
    camera.lookAt(target);
  };
  setCamera();
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' }); }
  catch {
    host.innerHTML = '<div class="nest3d-error"><strong>這個瀏覽器目前無法顯示 3D 場景</strong><span>請更新瀏覽器後再試一次。</span></div>';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(Math.max(canvasHost.clientWidth, 1), Math.max(canvasHost.clientHeight, 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  canvasHost.append(renderer.domElement);
  const hemisphere = new THREE.HemisphereLight(0xfff5e7, 0x758078, 2.0);
  scene.add(hemisphere);
  const sunlight = new THREE.DirectionalLight(0xfff1d8, 3.0);
  sunlight.position.set(-7, 15, 10);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(1024, 1024);
  sunlight.shadow.camera.left = -12;
  sunlight.shadow.camera.right = 12;
  sunlight.shadow.camera.top = 12;
  sunlight.shadow.camera.bottom = -12;
  scene.add(sunlight);
  const sky = createNestSky(THREE, scene, scene.fog, hemisphere, sunlight, host.querySelector('[data-nest3d-time]'));
  const house = new THREE.Group();
  house.userData.labelOverlay = overlay;
  scene.add(house);
  const wallColor = wallpaper?.id === 'lavender-wallpaper' ? 0xd9cde4 : wallpaper?.id === 'sunny-wallpaper' ? 0xe8d5a7 : 0xeee7d8;
  const floorColors = wallpaper?.id === 'lavender-wallpaper' ? [0xded3e4, 0xe9dfee] : wallpaper?.id === 'sunny-wallpaper' ? [0xe8ddb9, 0xf0e4c4] : [0xd6c5a4, 0xe2d3b8];
  // A small lawn, stepping-stone path, planters, and low-poly trees make the cutaway read as a home plot.
  buildNest3DBox(THREE, house, [28, 0.16, 25], [0, -0.7, 0], 0x789668, { castShadow: false });
  const yardProp = (size, position, color, options = {}) => buildNest3DBox(THREE, house, size, position, color, options);
  const yardPlant = (x, z, leafColor) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 1.55, 9), new THREE.MeshStandardMaterial({ color: 0x795b42, roughness: 0.92 }));
    trunk.position.set(x, 0.08, z);
    trunk.castShadow = true;
    house.add(trunk);
    [[0, 1.2, 0, 1.12], [-0.48, 1.85, 0.18, 0.86], [0.48, 1.78, -0.12, 0.82]].forEach(([dx, y, dz, radius]) => {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.9, flatShading: true }));
      crown.position.set(x + dx, y, z + dz);
      crown.castShadow = true;
      crown.receiveShadow = true;
      house.add(crown);
    });
  };
  yardPlant(-11.2, -6.5, 0x668552);
  yardPlant(11.2, -6.2, 0x75905a);
  yardPlant(-11.0, 8.5, 0x718c57);
  yardPlant(11.0, 8.5, 0x64824f);
  [6.9, 7.9, 8.9, 9.9].forEach((z, index) => yardProp([1.65, 0.08, 0.82], [0, -0.58, z], index % 2 ? 0xc9c2b2 : 0xd4cbbb, { roughness: 0.95 }));
  if (selectedExpansions.has('garden')) [-1, 1].forEach(side => {
    yardProp([2.8, 0.26, 1.8], [side * 8.7, -0.52, 7.6], 0x80654d);
    yardProp([2.48, 0.1, 1.48], [side * 8.7, -0.34, 7.6], 0x594536);
    yardProp([2.86, 0.11, 0.13], [side * 8.7, -0.28, 6.72], 0x987653);
    yardProp([2.86, 0.11, 0.13], [side * 8.7, -0.28, 8.48], 0x987653);
    yardProp([0.13, 0.11, 1.72], [side * 7.31, -0.28, 7.6], 0x987653);
    yardProp([0.13, 0.11, 1.72], [side * 10.09, -0.28, 7.6], 0x987653);
    for (let index = 0; index < 5; index += 1) {
      const x = side * (7.82 + index * 0.43);
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7), new THREE.MeshStandardMaterial({ color: [0xd9a3a7, 0xf0d28d, 0xc7b0dc][index % 3], roughness: 0.82 }));
      flower.position.set(x, 0.02, 7.2 + (index % 2) * 0.72);
      flower.castShadow = true;
      house.add(flower);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.43, 6), new THREE.MeshStandardMaterial({ color: 0x607c50, roughness: 0.9 }));
      stem.position.set(x, -0.2, 7.2 + (index % 2) * 0.72);
      house.add(stem);
    }
  });
  if (selectedExpansions.has('garden')) [-1, 1].forEach(side => {
    [2.4, 4.2, 6.0, 7.8].forEach((distance, index) => yardProp([0.72, 0.06, 0.48], [side * distance, -0.55, 6.1 + (index % 2) * 0.55], 0xd7d0c2));
  });
  buildNest3DBox(THREE, house, [14.7, 0.55, 10.7], [0, -0.31, 0], 0x8c8173);
  const floorTexture = createNestFloorTexture(THREE);
  buildNest3DBox(THREE, house, [14.3, 0.18, 10.3], [0, 0.02, 0], 0xb79f7d, { castShadow: false });
  const floorZone = (x, z, color) => buildNest3DBox(THREE, house, [6.9, 0.045, 4.85], [x, 0.132, z], color, { castShadow: false, map: floorTexture });
  floorZone(-3.55, 2.55, floorColors[0]);
  floorZone(3.55, 2.55, floorColors[1]);
  floorZone(-3.55, -2.55, floorColors[1]);
  floorZone(3.55, -2.55, floorColors[0]);
  if (selectedExpansions.has('pool')) {
    buildNest3DBox(THREE, house, [5.95, 3.5, 0.22], [-4.275, 1.77, -5.08], wallColor);
    buildNest3DBox(THREE, house, [5.95, 3.5, 0.22], [4.275, 1.77, -5.08], wallColor);
    buildNest3DBox(THREE, house, [2.6, 0.9, 0.22], [0, 3.08, -5.08], wallColor);
    buildNest3DBox(THREE, house, [0.14, 2.55, 0.14], [-1.32, 1.3, -5.0], 0xf3ecdf, { castShadow: false });
    buildNest3DBox(THREE, house, [0.14, 2.55, 0.14], [1.32, 1.3, -5.0], 0xf3ecdf, { castShadow: false });
    buildNest3DBox(THREE, house, [2.75, 0.14, 0.14], [0, 2.62, -5.0], 0xf3ecdf, { castShadow: false });
  } else buildNest3DBox(THREE, house, [14.5, 3.5, 0.22], [0, 1.77, -5.08], wallColor);
  buildNest3DBox(THREE, house, [0.22, 3.5, 10.3], [-7.18, 1.77, 0], wallColor);
  if (selectedExpansions.has('patio')) {
    buildNest3DBox(THREE, house, [0.22, 3.5, 3.8], [7.18, 1.77, -3.25], wallColor);
    buildNest3DBox(THREE, house, [0.22, 3.5, 3.8], [7.18, 1.77, 3.25], wallColor);
    buildNest3DBox(THREE, house, [0.22, 0.9, 2.7], [7.18, 3.08, 0], wallColor);
    buildNest3DBox(THREE, house, [0.14, 2.55, 0.14], [7.02, 1.3, -1.35], 0xf3ecdf, { castShadow: false });
    buildNest3DBox(THREE, house, [0.14, 2.55, 0.14], [7.02, 1.3, 1.35], 0xf3ecdf, { castShadow: false });
    buildNest3DBox(THREE, house, [0.14, 0.14, 2.75], [7.02, 2.62, 0], 0xf3ecdf, { castShadow: false });
  } else buildNest3DBox(THREE, house, [0.22, 3.5, 10.3], [7.18, 1.77, 0], wallColor);
  buildNest3DBox(THREE, house, [0.16, 2.55, 3.85], [0, 1.3, -3.08], 0xe3d8c8);
  buildNest3DBox(THREE, house, [0.16, 2.55, 3.85], [0, 1.3, 3.08], 0xe3d8c8);
  [[-5.85, 1.25], [-3.15, 1.25], [0.15, 1.25], [2.85, 1.25], [4.15, 1.25], [6.25, 1.25]].forEach(([x, length]) => buildNest3DBox(THREE, house, [length, 2.45, 0.16], [x, 1.25, 0], 0xe3d8c8));
  nest3DWindow(THREE, house, -3.7, 2.15, -4.93, 'back');
  nest3DWindow(THREE, house, 3.7, 2.15, -4.93, 'back');
  nest3DWindow(THREE, house, -7.02, 2.1, 1.9, 'side');
  const roof = buildNest3DRoof(THREE, house);
  // A small porch and open doorway give the cutaway a clear front entrance.
  buildNest3DBox(THREE, house, [2.2, 0.2, 1.15], [0, -0.06, 5.55], 0xb99d78);
  buildNest3DBox(THREE, house, [2.0, 0.12, 0.7], [0, -0.14, 6.1], 0xa38a6d);
  buildNest3DBox(THREE, house, [1.34, 2.45, 0.18], [-0.42, 1.24, 4.98], 0x795c4d);
  buildNest3DBox(THREE, house, [0.1, 2.28, 0.16], [-1.1, 1.24, 4.84], 0xe9ddc9);
  buildNest3DBox(THREE, house, [0.1, 2.28, 0.16], [0.26, 1.24, 4.84], 0xe9ddc9);
  buildNest3DBox(THREE, house, [1.45, 0.1, 0.16], [-0.42, 2.42, 4.84], 0xe9ddc9);
  buildNest3DBox(THREE, house, [0.12, 0.3, 0.06], [0.06, 1.15, 4.72], 0xe1c178, { roughness: 0.35 });
  // Painted skirting boards and door trim make the room shell feel architectural.
  buildNest3DBox(THREE, house, [14.2, 0.2, 0.13], [0, 0.2, -4.94], 0xf3ecdf, { castShadow: false });
  buildNest3DBox(THREE, house, [0.13, 0.2, 10.0], [-7.02, 0.2, 0], 0xf3ecdf, { castShadow: false });
  buildNest3DBox(THREE, house, [0.13, 0.2, 10.0], [7.02, 0.2, 0], 0xf3ecdf, { castShadow: false });
  [[-3.05, -3.02], [3.05, -3.02], [-3.05, 3.02], [3.05, 3.02]].forEach(([x, z]) => buildNest3DBox(THREE, house, [0.13, 0.16, 3.7], [x, 0.22, z], 0xf3ecdf, { castShadow: false }));

  const prop = (size, position, color, options = {}) => buildNest3DBox(THREE, house, size, position, color, options);
  const roundProp = (radius, position, color, scale = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), new THREE.MeshStandardMaterial({ color, roughness: 0.82 }));
    mesh.position.set(position[0], position[1], position[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    house.add(mesh);
    return mesh;
  };
  const cylinderProp = (radiusTop, radiusBottom, height, position, color, segments = 16) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), new THREE.MeshStandardMaterial({ color, roughness: 0.78 }));
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    house.add(mesh);
    return mesh;
  };
  // Living room sofa, cushions and coffee table.
  prop([2.8, 0.48, 0.92], [-4.35, 0.48, 3.55], 0x6c9184);
  prop([2.8, 0.88, 0.26], [-4.35, 0.98, 3.92], 0x789d8d);
  prop([0.27, 0.68, 0.9], [-5.62, 0.64, 3.55], 0x789d8d);
  prop([0.27, 0.68, 0.9], [-3.08, 0.64, 3.55], 0x789d8d);
  roundProp(0.38, [-4.95, 0.78, 3.48], 0x9db4a7, [1, 0.34, 0.65]);
  roundProp(0.38, [-3.78, 0.78, 3.48], 0xe2c5a5, [1, 0.34, 0.65]);
  prop([1.75, 0.12, 0.8], [-4.15, 0.52, 1.25], 0xb98d67);
  prop([0.12, 0.48, 0.12], [-4.85, 0.25, 1.52], 0x8d6b4d);
  prop([0.12, 0.48, 0.12], [-3.45, 0.25, 1.52], 0x8d6b4d);
  cylinderProp(0.16, 0.2, 0.28, [-4.15, 0.75, 1.25], 0xf0e3cb);
  cylinderProp(0.035, 0.035, 0.42, [-4.15, 1.1, 1.25], 0x718c72);
  roundProp(0.19, [-4.15, 1.33, 1.25], 0x8ca977, [1, 0.85, 0.82]);
  // Kitchen counters and island.
  prop([4.5, 0.82, 0.8], [4.35, 0.52, 3.92], 0xd7c5a7);
  prop([4.65, 0.12, 0.92], [4.35, 0.98, 3.92], 0xf1e7d6);
  prop([2.0, 0.88, 0.8], [3.45, 0.52, 1.62], 0xb78e6d);
  prop([2.12, 0.12, 0.92], [3.45, 0.99, 1.62], 0xe9d4b6);
  prop([0.88, 1.8, 0.82], [6.0, 1.02, 2.55], 0xe7e2d7);
  prop([0.92, 0.12, 0.88], [6.0, 1.98, 2.55], 0xc7bca9);
  [[3.45, 3.72], [3.88, 3.72], [3.45, 4.14], [3.88, 4.14]].forEach(([x, z]) => cylinderProp(0.14, 0.14, 0.035, [x, 1.07, z], 0x494a49, 18));
  cylinderProp(0.22, 0.19, 0.2, [3.67, 1.2, 3.93], 0x8b7864, 16);
  cylinderProp(0.22, 0.22, 0.04, [3.67, 1.32, 3.93], 0xd7cbb7, 16);
  prop([0.46, 0.045, 0.075], [3.67, 1.2, 4.17], 0x8b7864);
  prop([0.9, 0.04, 0.56], [4.95, 1.06, 3.93], 0x96a8a2, { roughness: 0.35, metalness: 0.12 });
  prop([0.06, 0.18, 0.06], [4.95, 1.17, 3.66], 0x697c76, { roughness: 0.38, metalness: 0.15 });
  // Bedroom details: headboard, duvet fold and a low storage drawer.
  prop([2.95, 1.1, 0.2], [-4.1, 0.82, -3.32], 0x806c82);
  // Bedroom bed, mattress, pillows and nightstand.
  prop([2.8, 0.38, 2.15], [-4.1, 0.3, -2.2], 0x9b82a7);
  prop([2.65, 0.23, 2.0], [-4.1, 0.6, -2.2], 0xe5dce9);
  prop([0.85, 0.14, 0.48], [-4.75, 0.79, -2.92], 0xfffbf4);
  prop([0.85, 0.14, 0.48], [-3.45, 0.79, -2.92], 0xfffbf4);
  prop([2.65, 0.11, 0.8], [-4.1, 0.77, -1.58], 0xcbb9d3);
  prop([0.78, 0.65, 0.72], [-1.0, 0.36, -3.6], 0xb99170);
  prop([0.82, 0.13, 0.76], [-1.0, 0.75, -3.6], 0xe3d2bb);
  cylinderProp(0.12, 0.12, 0.24, [-1.0, 0.94, -3.6], 0xeee0c6);
  roundProp(0.12, [-1.0, 1.12, -3.6], 0xf6df9f, [1, 0.5, 1]);
  // Study desk, chair and a small bookcase.
  prop([2.55, 0.18, 0.85], [4.25, 1.02, -3.7], 0xb8875f);
  prop([0.82, 0.58, 0.72], [4.25, 0.38, -2.3], 0x739087);
  prop([0.08, 0.62, 0.08], [3.18, 0.63, -3.98], 0x806448);
  prop([0.08, 0.62, 0.08], [5.32, 0.63, -3.98], 0x806448);
  prop([0.08, 0.62, 0.08], [3.18, 0.63, -3.42], 0x806448);
  prop([0.08, 0.62, 0.08], [5.32, 0.63, -3.42], 0x806448);
  prop([0.82, 0.53, 0.08], [4.25, 1.38, -4.0], 0x544f4c);
  prop([0.72, 0.42, 0.035], [4.25, 1.39, -3.94], 0xa7c6c3, { roughness: 0.3 });
  prop([0.5, 0.035, 0.36], [3.55, 1.13, -3.55], 0xbfc3a3);
  prop([0.72, 1.8, 0.55], [6.0, 0.96, -3.7], 0x9a7458);
  [-0.55, 0.02, 0.59].forEach((offset, index) => prop([0.46, 0.1, 0.28], [6.0, 0.45 + index * 0.45, -3.38], [0x728aa3, 0xc88771, 0x82996d][index]));
  // Dining table and chairs.
  prop([2.25, 0.2, 1.35], [0, 0.98, 0], 0xb78e63);
  [[-0.88, -1], [0.88, -1], [-0.88, 1], [0.88, 1]].forEach(([x, side]) => {
    const chairZ = side * 0.98;
    prop([0.7, 0.1, 0.7], [x, 0.93, chairZ], 0x9c7a5d);
    [-0.25, 0.25].forEach(dx => [-0.25, 0.25].forEach(dz => prop([0.09, 0.88, 0.09], [x + dx, 0.46, chairZ + dz], 0x886546)));
    prop([0.7, 0.72, 0.12], [x, 1.32, chairZ + side * 0.3], 0x9c7a5d);
  });
  [-0.5, 0.5].forEach(x => {
    cylinderProp(0.2, 0.2, 0.035, [x, 1.1, 0], 0xf1eadb, 16);
    cylinderProp(0.065, 0.055, 0.14, [x, 1.19, 0.34], 0xc6aa84, 12);
  });
  // Optional unlocked decorations.
  const addCylinder = (radiusTop, radiusBottom, height, position, color) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 12), new THREE.MeshStandardMaterial({ color, roughness: 0.84 }));
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = true;
    house.add(mesh);
    return mesh;
  };
  const addSphere = (radius, position, color, scale = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 9), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    mesh.position.set(position[0], position[1], position[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    house.add(mesh);
    return mesh;
  };
  if (selectedDecor.has('potted-plant')) {
    addCylinder(0.24, 0.31, 0.38, [-1.0, 0.34, 3.2], 0xc48a68);
    addCylinder(0.03, 0.04, 0.95, [-1.0, 0.96, 3.2], 0x69875c);
    addSphere(0.36, [-1.25, 1.22, 3.2], 0x7da06c, [0.7, 1.2, 0.65]);
    addSphere(0.34, [-0.72, 1.34, 3.2], 0x91ae76, [0.7, 1.15, 0.65]);
  }
  if (selectedDecor.has('reading-lamp')) {
    addCylinder(0.25, 0.25, 0.09, [2.85, 0.18, -3.2], 0x6d5f50);
    addCylinder(0.045, 0.045, 0.75, [2.85, 0.59, -3.2], 0x9c875c);
    addCylinder(0.1, 0.32, 0.34, [2.85, 1.08, -3.2], 0xe6c97e);
  }
  if (selectedDecor.has('book-shelf')) {
    prop([0.95, 1.75, 0.35], [5.4, 0.92, -4.1], 0x946d50);
    [0x7291a0, 0xc98270, 0x879b6f, 0xb59872].forEach((color, index) => prop([0.12, 0.44 + (index % 2) * 0.08, 0.24], [5.1 + index * 0.19, 0.58 + (index % 2) * 0.38, -3.88], color));
  }
  if (selectedDecor.has('soft-rug')) prop([3.0, 0.04, 2.1], [-4.25, 0.18, 1.96], 0xd3a896, { castShadow: false });
  if (selectedDecor.has('wall-clock')) {
    const face = addCylinder(0.32, 0.32, 0.07, [-4.35, 2.02, 4.88], 0xe6d8bd);
    face.rotation.x = Math.PI / 2;
    prop([0.025, 0.2, 0.025], [-4.35, 2.08, 4.82], 0x594d41);
    prop([0.14, 0.025, 0.025], [-4.28, 2.02, 4.82], 0x594d41);
  }
  if (selectedDecor.has('sofa-cushions')) {
    roundProp(0.27, [-5.1, 0.81, 3.45], 0xc48d85, [1, 0.48, 0.82]);
    roundProp(0.27, [-3.6, 0.81, 3.45], 0x9bacc3, [1, 0.48, 0.82]);
  }
  if (selectedDecor.has('coffee-table-books')) {
    prop([0.42, 0.055, 0.29], [-4.5, 0.62, 1.24], 0xa9574d);
    prop([0.38, 0.05, 0.27], [-4.47, 0.68, 1.24], 0xe0c58d);
    prop([0.025, 0.052, 0.27], [-4.47, 0.68, 1.24], 0x76513c);
  }
  if (selectedDecor.has('floor-lamp')) {
    addCylinder(0.2, 0.2, 0.07, [-6.1, 0.2, 1.45], 0x756657);
    addCylinder(0.035, 0.035, 1.0, [-6.1, 0.72, 1.45], 0x9b835e);
    addCylinder(0.12, 0.28, 0.3, [-6.1, 1.37, 1.45], 0xe8cb88);
  }
  if (selectedDecor.has('tea-set')) {
    addCylinder(0.14, 0.12, 0.18, [-3.75, 0.72, 1.24], 0xd8c8ad);
    addCylinder(0.07, 0.06, 0.11, [-3.3, 0.68, 1.28], 0xf0e6d7);
    addCylinder(0.07, 0.06, 0.11, [-3.3, 0.68, 1.58], 0xf0e6d7);
    addSphere(0.035, [-3.3, 0.75, 1.28], 0x856d52);
    addSphere(0.035, [-3.3, 0.75, 1.58], 0x856d52);
  }
  if (selectedDecor.has('kitchen-herbs')) {
    addCylinder(0.14, 0.18, 0.2, [2.45, 1.12, 3.65], 0xb97859);
    addCylinder(0.025, 0.03, 0.46, [2.45, 1.43, 3.65], 0x617c50);
    addSphere(0.19, [2.35, 1.54, 3.65], 0x789667, [0.65, 1.0, 0.7]);
    addSphere(0.18, [2.57, 1.57, 3.65], 0x91a971, [0.7, 1.0, 0.7]);
  }
  if (selectedDecor.has('hanging-pan')) {
    const pan = addCylinder(0.29, 0.29, 0.09, [5.65, 1.76, 4.88], 0x636b70);
    pan.rotation.x = Math.PI / 2;
    const handle = prop([0.38, 0.055, 0.055], [5.98, 1.76, 4.82], 0x6b5745);
    handle.rotation.y = Math.PI / 2;
  }
  if (selectedDecor.has('fruit-bowl')) {
    addCylinder(0.25, 0.17, 0.12, [0.55, 1.14, 0.16], 0xd1aa79);
    [[0.43, 1.27, 0.12, 0xd86850], [0.62, 1.27, 0.12, 0xe5bc59], [0.54, 1.29, 0.29, 0x81a468]].forEach(([x, y, z, color]) => addSphere(0.12, [x, y, z], color, [0.9, 1.0, 0.9]));
  }
  if (selectedDecor.has('bedside-lamp')) {
    addCylinder(0.16, 0.16, 0.06, [-1.0, 0.79, -3.6], 0x796957);
    addCylinder(0.035, 0.035, 0.34, [-1.0, 0.98, -3.6], 0x9b835e);
    addCylinder(0.1, 0.24, 0.25, [-1.0, 1.27, -3.6], 0xe9d39a);
  }
  if (selectedDecor.has('bed-plush')) {
    addSphere(0.23, [-3.25, 0.91, -2.75], 0xc98578, [1.05, 0.85, 0.9]);
    addSphere(0.1, [-3.4, 1.08, -2.78], 0xc98578, [0.75, 1.0, 0.65]);
    addSphere(0.1, [-3.1, 1.08, -2.78], 0xc98578, [0.75, 1.0, 0.65]);
  }
  if (selectedDecor.has('bedroom-rug')) prop([3.15, 0.04, 2.0], [-4.05, 0.17, -4.25], 0xb8a2bc, { castShadow: false });
  if (selectedDecor.has('study-globe')) {
    addCylinder(0.17, 0.2, 0.08, [5.05, 1.16, -3.66], 0x8c6a4b);
    addCylinder(0.035, 0.035, 0.22, [5.05, 1.29, -3.66], 0x9c7956);
    addSphere(0.22, [5.05, 1.5, -3.66], 0x78a7a3, [1, 1, 1]);
    prop([0.34, 0.035, 0.035], [5.05, 1.5, -3.66], 0x9d805e);
  }
  if (selectedDecor.has('desk-plant')) {
    addCylinder(0.13, 0.17, 0.17, [3.15, 1.17, -3.66], 0xb97859);
    addCylinder(0.025, 0.03, 0.4, [3.15, 1.44, -3.66], 0x617c50);
    addSphere(0.17, [3.03, 1.53, -3.66], 0x789667, [0.7, 1.0, 0.75]);
    addSphere(0.17, [3.26, 1.56, -3.66], 0x91a971, [0.7, 1.0, 0.75]);
  }
  if (selectedDecor.has('dining-vase')) {
    addCylinder(0.12, 0.17, 0.24, [-0.52, 1.22, 0.25], 0x9d7890);
    [-0.66, -0.52, -0.38].forEach((x, index) => {
      addCylinder(0.012, 0.016, 0.4, [x, 1.52, 0.25], 0x68835a);
      addSphere(0.09, [x, 1.72 + (index % 2) * 0.05, 0.25], [0xe29b9e, 0xf0ce81, 0xc1a6d6][index]);
    });
  }

  if (selectedExpansions.has('patio')) {
    yardProp([5.15, 0.18, 5.0], [9.45, -0.55, 0], 0xbda17c);
    yardProp([4.95, 0.06, 4.8], [9.45, -0.43, 0], 0xd8c5a4, { roughness: 0.94 });
    // A timber pergola with a slatted canopy, warm hanging lights, and a paved threshold.
    [[7.35, -2.22], [11.55, -2.22], [7.35, 2.22], [11.55, 2.22]].forEach(([x, z]) => yardProp([0.2, 2.65, 0.2], [x, 0.83, z], 0x805f43));
    yardProp([4.55, 0.2, 0.2], [9.45, 2.16, -2.22], 0x805f43);
    yardProp([4.55, 0.2, 0.2], [9.45, 2.16, 2.22], 0x805f43);
    yardProp([0.2, 0.2, 4.55], [7.35, 2.16, 0], 0x805f43);
    yardProp([0.2, 0.2, 4.55], [11.55, 2.16, 0], 0x805f43);
    for (let slat = 0; slat < 7; slat += 1) yardProp([0.13, 0.12, 4.2], [7.65 + slat * 0.6, 2.32, 0], 0x9a7958);
    [-0.62, 0.62].forEach(x => [-0.45, 0.45].forEach(z => yardProp([0.1, 0.68, 0.1], [9.45 + x, 0.39, z], 0x806448)));
    yardProp([1.95, 0.16, 1.45], [9.45, 0.78, 0], 0x987550);
    yardProp([1.8, 0.06, 1.3], [9.45, 0.89, 0], 0xd2b78f);
    // Tableware makes the outdoor dining spot read as a usable place.
    [-0.48, 0.48].forEach(x => {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.035, 18), new THREE.MeshStandardMaterial({ color: 0xf3eee1, roughness: 0.35 }));
      plate.position.set(9.45 + x, 0.95, -0.1);
      house.add(plate);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xf5eee0, roughness: 0.38 }));
      cup.position.set(9.45 + x, 1.04, 0.38);
      house.add(cup);
    });
    [-1.25, 1.25].forEach(x => {
      yardProp([0.72, 0.12, 0.72], [9.45 + x, 0.28, 0], 0x7b9387);
      yardProp([0.72, 0.9, 0.12], [9.45 + x, 0.72, -0.34], 0x7b9387);
    });
    const patioLight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffdc91, emissive: 0xe3a947, emissiveIntensity: 0.55, roughness: 0.35 }));
    [[8.0, -1.0], [9.45, -1.0], [10.9, -1.0]].forEach(([x, z]) => {
      const lamp = patioLight.clone();
      lamp.position.set(x, 1.98, z);
      house.add(lamp);
    });
  }
  if (selectedExpansions.has('pool')) {
    yardProp([6.7, 0.2, 4.9], [0, -0.54, -9.0], 0xc4b49a);
    yardProp([6.2, 0.1, 4.42], [0, -0.39, -9.0], 0xede7d8);
    yardProp([5.72, 0.08, 3.92], [0, -0.32, -9.0], 0x58aebc, { roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9 });
    // A short stepping-stone path joins the rear doorway to the pool terrace.
    [-1, 1].forEach(side => [-5.8, -6.55, -7.3].forEach(z => yardProp([0.62, 0.06, 0.42], [side * 0.72, -0.49, z], 0xd9d1c2)));
    yardProp([5.85, 0.12, 0.16], [0, -0.25, -11.0], 0xf4eee2);
    yardProp([5.85, 0.12, 0.16], [0, -0.25, -7.0], 0xf4eee2);
    yardProp([0.16, 0.12, 3.85], [-2.9, -0.25, -9.0], 0xf4eee2);
    yardProp([0.16, 0.12, 3.85], [2.9, -0.25, -9.0], 0xf4eee2);
    // Pool ladder and two low loungers beside the water.
    cylinderProp(0.045, 0.045, 1.1, [3.15, 0.0, -9.0], 0x87928e, 10);
    cylinderProp(0.045, 0.045, 1.1, [3.48, 0.0, -9.0], 0x87928e, 10);
    [0, 1, 2].forEach(index => yardProp([0.4, 0.045, 0.07], [3.31, -0.2 + index * 0.19, -9.0], 0x9ea8a2));
    [-4.35, 4.35].forEach(x => {
      yardProp([1.15, 0.12, 0.55], [x, -0.3, -8.1], 0x8ba49a);
      yardProp([1.05, 0.12, 0.3], [x, -0.15, -8.2], 0xe6ded0);
      yardProp([0.07, 0.42, 0.07], [x - 0.42, -0.08, -8.28], 0x856b50);
      yardProp([0.07, 0.42, 0.07], [x + 0.42, -0.08, -8.28], 0x856b50);
    });
  }
  if (selectedExpansions.has('second-floor')) {
    prop([14.1, 0.22, 2.85], [0, 3.65, -3.6], 0xc8b493);
    prop([9.15, 0.22, 2.15], [-2.475, 3.65, -1.075], 0xc8b493);
    prop([3.55, 0.22, 2.15], [5.225, 3.65, -1.075], 0xc8b493);
    prop([14.1, 3.0, 0.2], [0, 5.25, -5.02], wallColor);
    prop([0.2, 3.0, 5.0], [-7.0, 5.25, -2.55], wallColor);
    prop([0.2, 3.0, 5.0], [7.0, 5.25, -2.55], wallColor);
    prop([0.16, 2.3, 2.0], [0, 4.9, -1.05], 0xe3d8c8);
    // Open balcony-style rails clarify the stair landing and keep the upper floor legible.
    prop([4.4, 0.12, 0.12], [4.7, 4.15, 1.45], 0x8f7052);
    prop([0.12, 0.9, 0.12], [2.55, 3.75, 1.45], 0x8f7052);
    prop([0.12, 0.9, 0.12], [3.65, 3.75, 1.45], 0x8f7052);
    prop([0.12, 0.9, 0.12], [4.75, 3.75, 1.45], 0x8f7052);
    prop([0.12, 0.9, 0.12], [5.85, 3.75, 1.45], 0x8f7052);
    nest3DWindow(THREE, house, -3.7, 5.45, -4.88, 'back');
    nest3DWindow(THREE, house, 3.7, 5.45, -4.88, 'back');
    // A compact stair run along the right wall connects the two levels.
    for (let step = 0; step < 10; step += 1) {
      const height = 0.35 + step * 0.36;
      prop([0.9, height, 0.42], [2.75, height / 2, 1.55 - step * 0.38], 0x9c7c5d);
    }
    prop([2.8, 0.34, 2.15], [-4.0, 3.95, -2.6], 0x8398a5);
    prop([2.65, 0.2, 1.95], [-4.0, 4.2, -2.6], 0xe7e2d5);
    prop([1.9, 0.16, 0.8], [3.9, 4.12, -3.8], 0xb8875f);
    prop([0.8, 0.55, 0.08], [3.9, 4.48, -4.1], 0x55555a);
    prop([0.86, 0.1, 0.68], [3.9, 4.0, -2.75], 0x7b9082);
    [[3.58, -2.5], [4.22, -2.5], [3.58, -3.0], [4.22, -3.0]].forEach(([x, z]) => prop([0.07, 0.52, 0.07], [x, 3.74, z], 0x806448));
  }

  const personRecords = [];
  const clickTargets = [];
  const peopleById = new Map();
  let activePairIndex = -1;
  members.forEach((item, index) => {
    const slot = visitorSlots[state.nestSceneSlotIndexes[index]] || NEST_PERSON_SLOTS[index % NEST_PERSON_SLOTS.length];
    const route = NEST_ROOM_WALK_PATHS[slot.room] || NEST_ROOM_WALK_PATHS.dining;
    const hash = Array.from(String(item.id)).reduce((value, character) => (Math.imul(value, 31) + character.codePointAt(0)) | 0, 0);
    const walkableStartIndexes = route.map((point, pointIndex) => ({ point, pointIndex })).filter(entry => !entry.point.activity).map(entry => entry.pointIndex);
    const startIndex = walkableStartIndexes[(Math.abs(hash) + state.nestSceneSlotIndexes[index]) % walkableStartIndexes.length];
    const routeStart = route[startIndex];
    const start = { x: routeStart.x, z: routeStart.z, y: slot.floorY ?? routeStart.y ?? 0.06 };
    const built = buildNest3DPerson(THREE, house, item, start);
    const record = {
      ...built,
      item,
      room: slot.room,
      route,
      floorY: slot.floorY ?? start.y,
      targetIndex: (startIndex + 1) % route.length,
      motion: null,
      activity: null,
      activityUntil: 0,
      nextMoveAt: performance.now() + 1800 + index * 1700,
      phase: index * 1.7
    };
    personRecords.push(record);
    peopleById.set(item.id, record);
    built.person.traverse(child => { if (child.isMesh) clickTargets.push(child); });
  });
  const dialogueIndexesByPerson = new Map();
  conversationPairs.forEach((pair, pairIndex) => [pair.firstId, pair.secondId].forEach(id => {
    if (!dialogueIndexesByPerson.has(id)) dialogueIndexesByPerson.set(id, []);
    dialogueIndexesByPerson.get(id).push(pairIndex);
  }));
  dialogueIndexesByPerson.forEach((pairIndexes, bookmarkId) => {
    const record = peopleById.get(bookmarkId);
    if (!record) return;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'nest3d-talk-button';
    trigger.setAttribute('aria-label', `查看「${record.item.title}」的對話`);
    trigger.setAttribute('aria-pressed', 'false');
    trigger.title = '點擊查看對話';
    trigger.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5h14a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-2.5 2.5h-7l-4.5 3v-3H5A2.5 2.5 0 0 1 2.5 14V8A2.5 2.5 0 0 1 5 5.5Z"/><circle cx="8" cy="11" r=".8"/><circle cx="12" cy="11" r=".8"/><circle cx="16" cy="11" r=".8"/></svg>';
    trigger.addEventListener('click', event => {
      event.stopPropagation();
      const currentPosition = pairIndexes.indexOf(activePairIndex);
      activePairIndex = currentPosition < 0
        ? pairIndexes[0]
        : pairIndexes.length > 1
          ? pairIndexes[(currentPosition + 1) % pairIndexes.length]
          : -1;
    });
    record.talkButton = trigger;
    overlay.append(trigger);
  });
  const dropTargets = NEST_ACTIVITY_SPOTS.filter(spot => !spot.expansion || selectedExpansions.has(spot.expansion)).map(spot => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'nest3d-drop-target';
    element.setAttribute('aria-label', `放到${spot.label}`);
    element.innerHTML = `<span>${spot.icon}</span><small>${spot.label}</small>`;
    overlay.append(element);
    return { ...spot, worldPosition: new THREE.Vector3(spot.position.x, spot.position.y, spot.position.z), element, screenX: 0, screenY: 0, visible: false };
  });

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let roofVisible = false;
  let pointerDown = null;
  let dragged = false;
  let personDragTimer = 0;
  let animationFrame = 0;
  let disposed = false;
  const canvas = renderer.domElement;
  const resize = () => {
    if (!canvasHost.isConnected) return;
    const width = Math.max(canvasHost.clientWidth, 1);
    const height = Math.max(canvasHost.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvasHost);
  const pointerToCanvas = event => {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  };
  const personAtPointer = event => {
    pointerToCanvas(event);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(clickTargets, false)[0];
    let object = hit?.object;
    while (object && !object.userData.bookmarkId) object = object.parent;
    return object?.userData.bookmarkId ? peopleById.get(object.userData.bookmarkId) : null;
  };
  const togglePersonInfo = record => {
    personRecords.filter(person => person.label).forEach(person => {
      if (person !== record) { person.label.classList.remove('is-open'); person.label.setAttribute('aria-expanded', 'false'); }
    });
    const isOpen = !record.label.classList.contains('is-open');
    record.label.classList.toggle('is-open', isOpen);
    record.label.setAttribute('aria-expanded', String(isOpen));
  };
  const findDropTarget = (clientX, clientY) => {
    let nearest = null;
    let shortest = Infinity;
    dropTargets.forEach(spot => {
      if (!spot.visible) return;
      const distance = Math.hypot(spot.screenX - clientX, spot.screenY - clientY);
      if (distance < shortest) { shortest = distance; nearest = spot; }
    });
    const limit = Math.min(104, Math.max(58, canvasHost.clientWidth * 0.11));
    return shortest <= limit ? nearest : null;
  };
  const updateDropTargetHighlight = (clientX, clientY) => {
    const nearest = findDropTarget(clientX, clientY);
    dropTargets.forEach(spot => spot.element.classList.toggle('nearby', spot === nearest));
  };
  const beginPersonDrag = record => {
    if (!pointerDown || pointerDown.type !== 'person' || pointerDown.dragging) return;
    pointerDown.dragging = true;
    record.isDragging = true;
    record.motion = null;
    record.activity = null;
    record.person.rotation.z = 0;
    record.torso.position.y = 0.7;
    record.head.position.y = 1.27;
    record.hair.position.y = 1.42;
    record.leftArm.rotation.x = record.rightArm.rotation.x = 0;
    record.leftArm.rotation.z = record.rightArm.rotation.z = 0;
    record.leftLeg.rotation.x = record.rightLeg.rotation.x = 0;
    record.wateringCan.visible = false;
    record.cookingUtensil.visible = false;
    record.eatingUtensil.visible = false;
    record.cookingSteam.visible = false;
    record.wateringDrops.visible = false;
    record.readingBook.visible = false;
    record.swimRipples.visible = false;
    record.activityBadge.style.display = 'none';
    record.label.classList.remove('is-open');
    record.label.setAttribute('aria-expanded', 'false');
    record.label.dataset.dragSuppressed = 'true';
    window.setTimeout(() => { delete record.label.dataset.dragSuppressed; }, 700);
    if (conversationPairs.some((pair, index) => index === activePairIndex && (pair.firstId === record.item.id || pair.secondId === record.item.id))) activePairIndex = -1;
    host.classList.add('nest3d-dragging');
    host.querySelectorAll('.nest3d-drop-target').forEach(element => element.setAttribute('aria-hidden', 'false'));
    record.person.position.y = record.floorY + 0.62;
  };
  const setPersonAtSpot = (record, spot) => {
    const from = record.person.position;
    record.manualPlacement = true;
    record.motion = {
      fromX: from.x, fromY: from.y, fromZ: from.z,
      toX: spot.position.x, toY: spot.position.y, toZ: spot.position.z,
      activity: spot.activity, manual: true, startedAt: performance.now(), duration: 720
    };
    record.activity = null;
    record.activityUntil = Infinity;
    record.nextMoveAt = Infinity;
    record.person.rotation.y = spot.facing ?? Math.atan2(spot.position.x - from.x, spot.position.z - from.z);
  };
  const restorePersonAfterDrag = (record, origin) => {
    record.person.position.set(origin.x, origin.y, origin.z);
    record.person.rotation.y = origin.rotationY;
    record.floorY = origin.floorY;
    record.activity = origin.activity;
    record.activityUntil = origin.activityUntil;
    record.manualPlacement = origin.manualPlacement;
    record.motion = null;
    record.nextMoveAt = origin.manualPlacement ? Infinity : performance.now() + 950;
  };
  const onPointerDown = event => {
    if (event.target.closest?.('.nest3d-talk-button,.nest3d-drop-target,.nest3d-person-open-link,[data-nest3d-roof],[data-nest3d-reset]')) return;
    const infoTrigger = event.target.closest?.('.nest3d-person-info-trigger');
    const record = infoTrigger ? personRecords.find(person => person.label === infoTrigger) : event.target === canvas ? personAtPointer(event) : null;
    if (event.target !== canvas && !infoTrigger) return;
    pointerDown = {
      type: record ? 'person' : 'camera',
      source: infoTrigger ? 'info' : 'canvas',
      record,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      theta: cameraSpherical.theta,
      phi: cameraSpherical.phi,
      dragging: false,
      cancelled: false,
      origin: record ? {
        x: record.person.position.x,
        y: record.person.position.y,
        z: record.person.position.z,
        floorY: record.floorY,
        activity: record.activity,
        activityUntil: record.activityUntil,
        manualPlacement: Boolean(record.manualPlacement),
        rotationY: record.person.rotation.y
      } : null
    };
    dragged = false;
    host.setPointerCapture?.(event.pointerId);
    if (record && event.pointerType === 'touch') {
      personDragTimer = window.setTimeout(() => beginPersonDrag(record), 420);
    }
  };
  const onPointerMove = event => {
    if (!pointerDown) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    pointerDown.lastX = event.clientX;
    pointerDown.lastY = event.clientY;
    if (pointerDown.type === 'person') {
      if (!pointerDown.dragging && event.pointerType !== 'touch' && Math.abs(dx) + Math.abs(dy) > 5) beginPersonDrag(pointerDown.record);
      if (!pointerDown.dragging && event.pointerType === 'touch' && Math.abs(dx) + Math.abs(dy) > 10) {
        window.clearTimeout(personDragTimer);
        pointerDown.cancelled = true;
      }
      if (!pointerDown.dragging) return;
      event.preventDefault();
      pointerToCanvas(event);
      raycaster.setFromCamera(pointer, camera);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -pointerDown.record.floorY);
      const intersection = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(plane, intersection)) {
        pointerDown.record.person.position.x = intersection.x;
        pointerDown.record.person.position.z = intersection.z;
        pointerDown.record.person.position.y = pointerDown.record.floorY + 0.62;
      }
      updateDropTargetHighlight(event.clientX, event.clientY);
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) > 4) dragged = true;
    if (!dragged) return;
    cameraSpherical.theta = pointerDown.theta - dx * 0.008;
    cameraSpherical.phi = THREE.MathUtils.clamp(pointerDown.phi + dy * 0.006, 0.55, 1.3);
    setCamera();
  };
  const onPointerUp = (event, cancelled = false) => {
    if (!pointerDown) return;
    window.clearTimeout(personDragTimer);
    const gesture = pointerDown;
    pointerDown = null;
    if (gesture.type === 'person') {
      if (gesture.dragging) {
        const spot = cancelled ? null : findDropTarget(event.clientX, event.clientY);
        gesture.record.isDragging = false;
        host.classList.remove('nest3d-dragging');
        dropTargets.forEach(targetSpot => { targetSpot.element.classList.remove('nearby'); targetSpot.element.setAttribute('aria-hidden', 'true'); });
        if (spot) setPersonAtSpot(gesture.record, spot);
        else restorePersonAfterDrag(gesture.record, gesture.origin);
        gesture.record.label.dataset.dragSuppressed = 'true';
        window.setTimeout(() => { delete gesture.record.label.dataset.dragSuppressed; }, 700);
        return;
      }
      if (!cancelled && !gesture.cancelled && gesture.source === 'info') {
        gesture.record.label.dataset.ignorePointerClick = 'true';
        window.setTimeout(() => { delete gesture.record.label.dataset.ignorePointerClick; }, 500);
        togglePersonInfo(gesture.record);
      } else if (gesture.cancelled && gesture.source === 'info') {
        gesture.record.label.dataset.ignorePointerClick = 'true';
        window.setTimeout(() => { delete gesture.record.label.dataset.ignorePointerClick; }, 500);
      } else if (!cancelled && !gesture.cancelled && gesture.source === 'canvas') togglePersonInfo(gesture.record);
      return;
    }
    if (cancelled || dragged) { dragged = false; return; }
    if (gesture.type === 'camera') {
      const record = personAtPointer(event);
      if (record) togglePersonInfo(record);
    }
  };
  const onPointerCancel = event => onPointerUp(event, true);
  const onWheel = event => {
    event.preventDefault();
    cameraSpherical.radius = THREE.MathUtils.clamp(cameraSpherical.radius + event.deltaY * 0.012, 14, 31);
    setCamera();
  };
  const onReset = () => {
    roofVisible = false;
    roof.visible = false;
    target.y = 0.55;
    cameraSpherical.set(defaultCameraRadius, 0.82, 0.68);
    host.querySelector('[data-nest3d-roof]').textContent = '看房屋外觀';
    setCamera();
  };
  const onRoof = event => {
    roofVisible = !roofVisible;
    roof.visible = roofVisible;
    event.currentTarget.textContent = roofVisible ? '回到室內' : '看房屋外觀';
    target.y = roofVisible ? 1.8 : 0.55;
    cameraSpherical.radius = roofVisible ? Math.max(27, defaultCameraRadius) : defaultCameraRadius;
    cameraSpherical.phi = roofVisible ? 1.06 : 0.82;
    setCamera();
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  host.querySelector('[data-nest3d-reset]').addEventListener('click', onReset);
  host.querySelector('[data-nest3d-roof]').addEventListener('click', onRoof);
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let displayedPairIndex = -2;
  const activityLabels = { sit: '🛋️ 休息中', read: '📖 閱讀中', eat: '🍽️ 用餐中', cook: '🍳 料理中', sleep: '💤 睡覺中', swim: '🏊 游泳中', garden: '💧 澆花中' };
  const updateSocialMoment = now => {
    const pair = conversationPairs[activePairIndex];
    const participants = pair ? [peopleById.get(pair.firstId), peopleById.get(pair.secondId)].filter(Boolean) : [];
    personRecords.filter(record => record.talkButton).forEach(record => {
      const active = pair ? participants.includes(record) : false;
      record.talkButton.classList.toggle('active', active);
      record.talkButton.setAttribute('aria-pressed', String(active));
    });
    if (displayedPairIndex !== activePairIndex) {
      personRecords.filter(record => record.bubble).forEach(record => { record.bubble.textContent = ''; });
      if (participants.length === 2) {
        participants[0].bubble.textContent = pair.firstLine;
        participants[1].bubble.textContent = pair.secondLine;
      }
      displayedPairIndex = activePairIndex;
    }
    if (participants.length === 2) {
      participants.forEach((record, index) => {
        const other = participants[1 - index].person.position;
        record.person.rotation.y = Math.atan2(other.x - record.person.position.x, other.z - record.person.position.z);
      });
    }
    const restoreStandingPose = record => {
      record.person.rotation.z = 0;
      record.person.position.y = record.floorY;
      record.torso.position.y = 0.7;
      record.head.position.y = 1.27;
      record.hair.position.y = 1.42;
      record.leftArm.rotation.x = 0;
      record.rightArm.rotation.x = 0;
      record.leftArm.rotation.z = 0;
      record.rightArm.rotation.z = 0;
      record.leftLeg.rotation.x = 0;
      record.rightLeg.rotation.x = 0;
      record.wateringCan.visible = false;
      record.cookingUtensil.visible = false;
      record.eatingUtensil.visible = false;
      record.cookingSteam.visible = false;
      record.wateringDrops.visible = false;
      record.readingBook.visible = false;
      record.swimRipples.visible = false;
      record.activityBadge.style.display = 'none';
    };
    personRecords.filter(record => record.person).forEach((record, index) => {
      const isTalking = participants.includes(record);
      record.bubble.classList.toggle('active', isTalking);
      record.wateringCan.visible = record.activity === 'garden' && !isTalking && !record.isDragging;
      record.cookingUtensil.visible = record.activity === 'cook' && !isTalking && !record.isDragging;
      record.eatingUtensil.visible = record.activity === 'eat' && !isTalking && !record.isDragging;
      record.cookingSteam.visible = record.activity === 'cook' && !isTalking && !record.isDragging;
      record.wateringDrops.visible = record.activity === 'garden' && !isTalking && !record.isDragging;
      record.readingBook.visible = record.activity === 'read' && !isTalking && !record.isDragging;
      record.swimRipples.visible = record.activity === 'swim' && !isTalking && !record.isDragging;
      record.activityBadge.textContent = activityLabels[record.activity] || '';
      record.activityBadge.style.display = record.activity && !isTalking && !record.isDragging ? '' : 'none';
      if (record.cookingSteam.visible) record.cookingSteam.position.y = 1.2 + (Math.sin(now * 0.004 + record.phase) + 1) * 0.11;
      if (record.wateringDrops.visible) record.wateringDrops.children.forEach((drop, dropIndex) => {
        const phase = (now * 0.0014 + record.phase + dropIndex * 0.23) % 1;
        drop.position.y = 0.1 - phase * 0.23;
      });
      if (record.swimRipples.visible) {
        record.swimRipples.position.set(record.person.position.x, record.person.position.y - 0.14, record.person.position.z);
        record.swimRipples.children.forEach((ring, ringIndex) => {
          const wave = (now * 0.00065 + record.phase * 0.1 + ringIndex * 0.34) % 1;
          ring.scale.setScalar(0.72 + wave * 0.48);
          ring.material.opacity = 0.52 * (1 - wave * 0.58);
        });
      }
      if (reduceMotion) {
        if (record.motion?.manual) {
          record.person.position.set(record.motion.toX, record.motion.toY, record.motion.toZ);
          record.floorY = record.motion.toY;
          record.activity = record.motion.activity;
          record.activityUntil = Infinity;
          record.manualPlacement = true;
          record.nextMoveAt = Infinity;
        }
        record.motion = null;
        record.person.position.y = record.floorY;
        if (!record.manualPlacement) record.activity = null;
        restoreStandingPose(record);
        return;
      }
      const idle = Math.sin(now * 0.0014 + record.phase);
      if (isTalking) {
        if (!record.manualPlacement) {
          record.motion = null;
          record.activity = null;
        }
        record.person.position.y = record.floorY + Math.sin(now * 0.003 + record.phase) * 0.035;
        record.person.rotation.z = 0;
        record.torso.position.y = 0.7;
        record.head.position.y = 1.27;
        record.hair.position.y = 1.42;
        record.leftLeg.rotation.x = 0;
        record.rightLeg.rotation.x = 0;
        record.leftArm.rotation.x = 0;
        record.rightArm.rotation.x = 0;
        record.leftArm.rotation.z = -0.2 + Math.sin(now * 0.005 + record.phase) * 0.38;
        record.rightArm.rotation.z = 0.2 - Math.sin(now * 0.005 + record.phase) * 0.38;
        return;
      }
      if (record.activity && now >= record.activityUntil) {
        record.activity = null;
        record.nextMoveAt = now + 420;
        restoreStandingPose(record);
      }
      if (record.isDragging) return;
      if (record.activity) {
        const sway = Math.sin(now * 0.004 + record.phase);
        if (record.activity === 'sit' || record.activity === 'read') {
          record.torso.position.y = 0.55;
          record.head.position.y = 1.12;
          record.hair.position.y = 1.27;
          record.leftLeg.rotation.x = -0.88;
          record.rightLeg.rotation.x = -0.88;
          record.leftArm.rotation.x = record.activity === 'read' ? -0.92 + sway * 0.09 : -0.42 + sway * 0.08;
          record.rightArm.rotation.x = record.activity === 'read' ? -0.92 - sway * 0.09 : -0.42 - sway * 0.08;
          record.person.position.y = record.floorY + Math.sin(now * 0.002 + record.phase) * 0.012;
        } else if (record.activity === 'eat') {
          record.torso.position.y = 0.55;
          record.head.position.y = 1.1 + Math.sin(now * 0.004 + record.phase) * 0.035;
          record.hair.position.y = 1.25 + Math.sin(now * 0.004 + record.phase) * 0.035;
          record.leftLeg.rotation.x = -0.88;
          record.rightLeg.rotation.x = -0.88;
          record.leftArm.rotation.x = -0.3;
          record.rightArm.rotation.x = -1.55 + Math.sin(now * 0.006 + record.phase) * 0.72;
          record.person.position.y = record.floorY + Math.sin(now * 0.002 + record.phase) * 0.012;
        } else if (record.activity === 'cook') {
          record.torso.position.y = 0.66;
          record.head.position.y = 1.22;
          record.hair.position.y = 1.37;
          record.leftArm.rotation.x = -1.62 + sway * 0.18;
          record.rightArm.rotation.x = -1.85 - sway * 0.24;
          record.leftArm.rotation.z = -0.12;
          record.rightArm.rotation.z = 0.12;
          record.person.position.y = record.floorY + Math.sin(now * 0.0025 + record.phase) * 0.018;
        } else if (record.activity === 'sleep') {
          record.person.rotation.z = Math.PI / 2;
          record.person.position.y = record.floorY + Math.sin(now * 0.0016 + record.phase) * 0.018;
          record.leftArm.rotation.x = 0.22;
          record.rightArm.rotation.x = -0.22;
          record.leftLeg.rotation.x = 0.08;
          record.rightLeg.rotation.x = -0.08;
        } else if (record.activity === 'swim') {
          record.person.rotation.z = Math.PI / 2;
          record.person.position.y = record.floorY + Math.sin(now * 0.005 + record.phase) * 0.04;
          record.leftArm.rotation.x = Math.sin(now * 0.006 + record.phase) * 1.0;
          record.rightArm.rotation.x = Math.sin(now * 0.006 + record.phase + Math.PI) * 1.0;
          record.leftArm.rotation.z = -0.28;
          record.rightArm.rotation.z = 0.28;
          record.leftLeg.rotation.x = Math.sin(now * 0.008 + record.phase) * 0.48;
          record.rightLeg.rotation.x = -Math.sin(now * 0.008 + record.phase) * 0.48;
        } else if (record.activity === 'garden') {
          record.torso.position.y = 0.57;
          record.head.position.y = 1.12;
          record.hair.position.y = 1.27;
          record.leftArm.rotation.x = -0.5 + sway * 0.18;
          record.rightArm.rotation.x = -1.35 + Math.sin(now * 0.006 + record.phase) * 0.58;
          record.rightArm.rotation.z = -0.18 + Math.sin(now * 0.003 + record.phase) * 0.22;
          record.leftLeg.rotation.x = -0.58;
          record.rightLeg.rotation.x = -0.28;
          record.person.position.y = record.floorY + Math.sin(now * 0.002 + record.phase) * 0.012;
        }
        return;
      }
      record.person.rotation.z = 0;
      record.person.position.y = record.floorY + idle * 0.022;
      record.leftArm.rotation.x = 0;
      record.rightArm.rotation.x = 0;
      record.leftArm.rotation.z = -0.12 + idle * 0.035;
      record.rightArm.rotation.z = 0.12 - idle * 0.035;
      if (!record.motion && !record.manualPlacement && now >= record.nextMoveAt) {
        const from = record.person.position;
        const destination = record.route[record.targetIndex];
        restoreStandingPose(record);
        record.motion = { fromX: from.x, fromY: from.y, fromZ: from.z, toX: destination.x, toY: destination.y ?? record.floorY, toZ: destination.z, activity: destination.activity || null, startedAt: now, duration: 2700 + (index % 3) * 450 };
        record.person.rotation.y = destination.facing ?? Math.atan2(destination.x - from.x, destination.z - from.z);
      }
      if (record.motion) {
        const motion = record.motion;
        const progress = Math.min(1, (now - motion.startedAt) / motion.duration);
        const eased = progress * progress * (3 - 2 * progress);
        record.person.position.x = motion.fromX + (motion.toX - motion.fromX) * eased;
        record.person.position.y = motion.fromY + (motion.toY - motion.fromY) * eased + Math.sin(now * 0.003 + record.phase) * 0.035;
        record.person.position.z = motion.fromZ + (motion.toZ - motion.fromZ) * eased;
        const stride = progress * Math.PI * 7 + record.phase;
        record.leftLeg.rotation.x = Math.sin(stride) * 0.32;
        record.rightLeg.rotation.x = -Math.sin(stride) * 0.32;
        record.leftArm.rotation.z = -0.12 - Math.sin(stride) * 0.18;
        record.rightArm.rotation.z = 0.12 + Math.sin(stride) * 0.18;
        if (progress >= 1) {
          record.person.position.x = motion.toX;
          record.person.position.y = motion.toY;
          record.person.position.z = motion.toZ;
          record.floorY = motion.toY;
          record.motion = null;
          record.activity = motion.activity;
          record.activityUntil = motion.manual ? Infinity : now + 8500 + ((index * 613) % 6000);
          record.targetIndex = (record.targetIndex + 1) % record.route.length;
          record.nextMoveAt = motion.manual ? Infinity : record.activityUntil;
        }
      } else {
        record.leftLeg.rotation.x = 0;
        record.rightLeg.rotation.x = 0;
      }
    });
  };
  const projectOverlay = () => {
    const width = canvasHost.clientWidth;
    const height = canvasHost.clientHeight;
    const canvasRect = canvas.getBoundingClientRect();
    const isDraggingPerson = host.classList.contains('nest3d-dragging');
    personRecords.forEach(record => {
      const anchor = record.person.position.clone().add(new THREE.Vector3(0, 0.95, 0));
      const projected = anchor.project(camera);
      const rawLeft = (projected.x * 0.5 + 0.5) * width;
      const left = Math.max(92, Math.min(width - 92, rawLeft));
      const top = (-projected.y * 0.5 + 0.5) * height;
      record.label.style.left = `${left}px`;
      record.label.style.top = `${top}px`;
      record.label.style.display = projected.z > 1 ? 'none' : '';
      const bubblePoint = record.person.position.clone().add(new THREE.Vector3(0, 2.05, 0)).project(camera);
      const bubbleLeft = Math.max(30, Math.min(width - 30, (bubblePoint.x * 0.5 + 0.5) * width + 23));
      const bubbleTop = (-bubblePoint.y * 0.5 + 0.5) * height;
      record.bubble.style.left = `${left}px`;
      record.bubble.style.top = `${bubbleTop}px`;
      record.bubble.style.display = projected.z > 1 ? 'none' : '';
      const activityPoint = record.person.position.clone().add(new THREE.Vector3(0, 0.32, 0)).project(camera);
      record.activityBadge.style.left = `${Math.max(34, Math.min(width - 34, (activityPoint.x * 0.5 + 0.5) * width))}px`;
      record.activityBadge.style.top = `${(-activityPoint.y * 0.5 + 0.5) * height}px`;
      if (projected.z > 1 || isDraggingPerson || !record.activity) record.activityBadge.style.display = 'none';
      if (record.talkButton) {
        record.talkButton.style.left = `${bubbleLeft}px`;
        record.talkButton.style.top = `${bubbleTop}px`;
        record.talkButton.style.display = projected.z > 1 || isDraggingPerson ? 'none' : '';
      }
    });
    dropTargets.forEach(spot => {
      const projected = spot.worldPosition.clone().add(new THREE.Vector3(0, 0.45, 0)).project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      spot.screenX = canvasRect.left + x;
      spot.screenY = canvasRect.top + y;
      const inView = projected.z <= 1 && projected.z >= -1 && x > 10 && x < width - 10 && y > 18 && y < height - 48;
      spot.element.style.left = `${x}px`;
      spot.element.style.top = `${y}px`;
      spot.element.style.display = isDraggingPerson && inView ? 'grid' : 'none';
      spot.visible = inView;
    });
    if (pointerDown?.dragging) updateDropTargetHighlight(pointerDown.lastX, pointerDown.lastY);
  };
  const animate = () => {
    if (disposed) return;
    animationFrame = requestAnimationFrame(animate);
    updateSocialMoment(performance.now());
    projectOverlay();
    renderer.render(scene, camera);
  };
  animate();
  const skyTimer = window.setInterval(sky.update, 60_000);
  state.nest3dCleanup = () => {
    disposed = true;
    cancelAnimationFrame(animationFrame);
    window.clearTimeout(personDragTimer);
    window.clearInterval(skyTimer);
    resizeObserver.disconnect();
    host.removeEventListener('pointerdown', onPointerDown);
    host.removeEventListener('pointermove', onPointerMove);
    host.removeEventListener('pointerup', onPointerUp);
    host.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('wheel', onWheel);
    scene.traverse(object => {
      object.geometry?.dispose?.();
      if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
      else object.material?.dispose?.();
    });
    sky.texture.dispose();
    renderer.dispose();
  };
}

function nestConversationPairs(members) {
  const pairs = [];
  const folderLines = [
    (name) => [`欸，你也住「${name}」喔？難怪看你眼熟。`, '常在同個資料夾出沒，當然是鄰居啦。'],
    (name) => [`「${name}」最近又多了幾個新鄰居。`, '快帶我去看看是哪幾位！'],
    (name) => [`你上次放進「${name}」的那頁，我還沒看完耶。`, '不急，我也還在慢慢逛。'],
    (name) => [`「${name}」今天好熱鬧喔。`, '還不是你一直帶新連結回來。'],
    (name) => [`你今天也來「${name}」晃晃？`, '嗯，想看看有沒有新發現。'],
    (name) => [`我們又在「${name}」碰面啦。`, '這麼常遇到，早就是老鄰居了。']
  ];
  const tagLines = [
    (tag) => [`你也在逛「${tag}」喔？`, '對呀，看到喜歡的就想收起來。'],
    (tag) => [`「${tag}」最近好像又有新東西。`, '先別急，慢慢看總會看完的。'],
    (tag) => [`你覺得哪一頁值得先看？`, '我選不出來，先看最新那個吧。'],
    (tag) => [`欸，又在「${tag}」遇到你啦。`, '看來我們常逛同一圈。'],
    (tag) => [`這個「${tag}」主題真的看不完耶。`, '那就慢慢看，今天先休息一下。'],
    (tag) => [`你最近也找到新的「${tag}」收藏嗎？`, '有啊，晚點再跟你分享。']
  ];
  for (let firstIndex = 0; firstIndex < members.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < members.length; secondIndex += 1) {
      const first = members[firstIndex];
      const second = members[secondIndex];
      const sameFolder = first.folderId && first.folderId === second.folderId ? getFolder(first.folderId) : null;
      const firstTags = (first.tags || []).map(tag => String(tag).trim()).filter(Boolean);
      const sharedTag = firstTags.find(tag => (second.tags || []).some(other => String(other).trim().toLocaleLowerCase('zh-Hant') === tag.toLocaleLowerCase('zh-Hant')));
      if (!sameFolder && !sharedTag) continue;
      const context = sameFolder ? `同住資料夾「${sameFolder.name}」` : `共同標籤「${sharedTag}」`;
      const dialogueSet = sameFolder ? folderLines : tagLines;
      const dateKey = new Date().toLocaleDateString('en-CA');
      const dialogueKey = `${dateKey}:${first.id}:${second.id}:${context}`;
      const dialogueHash = Array.from(dialogueKey).reduce((value, character) => (Math.imul(value, 31) + character.codePointAt(0)) | 0, 0);
      const [firstLine, secondLine] = dialogueSet[Math.abs(dialogueHash) % dialogueSet.length](sameFolder ? sameFolder.name : sharedTag);
      pairs.push({ firstId: first.id, secondId: second.id, firstLine, secondLine });
      if (pairs.length >= 2) return pairs;
    }
  }
  return pairs;
}

function renderJourney() {
  state.nest3dCleanup?.();
  state.nest3dCleanup = null;
  const bookmarks = activeBookmarks();
  const selectedDecor = new Set(nestDecorSelection());
  const selectedExpansions = new Set(nestExpansionSelection());
  const visitorSlots = nestPersonSlotsForExpansions(selectedExpansions);
  const sceneKey = `${state.user?.uid || 'guest'}:${state.nestVisitToken}:${[...selectedExpansions].sort().join(',')}:${bookmarks.map(item => item.id).sort().join('|')}`;
  if (state.nestSceneCacheKey !== sceneKey) {
    state.nestSceneCacheKey = sceneKey;
    state.nestSceneBookmarkIds = chooseNestVisitors(bookmarks, visitorSlots.length).map(item => item.id);
    state.nestSceneSlotIndexes = shuffledItems(visitorSlots.map((_, index) => index)).slice(0, state.nestSceneBookmarkIds.length);
  }
  const members = state.nestSceneBookmarkIds.map(id => bookmarks.find(item => item.id === id)).filter(Boolean);
  const totalOpenCount = bookmarks.reduce((total, bookmark) => total + (Number(bookmark.openCount) || 0), 0);
  const unlockedDecor = NEST_DECORATIONS.filter(item => isNestDecorationUnlocked(item, bookmarks, totalOpenCount));
  const unlockedExpansions = NEST_EXPANSIONS.filter(item => bookmarks.length >= item.threshold);
  const wallpaper = unlockedDecor.find(item => item.kind === 'wallpaper' && selectedDecor.has(item.id));
  const conversationPairs = nestConversationPairs(members);
  const expansionOptions = NEST_EXPANSIONS.map(item => {
    const unlocked = bookmarks.length >= item.threshold;
    const selected = selectedExpansions.has(item.id);
    return `<button type="button" class="nest-expansion-option ${unlocked ? '' : 'locked'} ${selected ? 'selected' : ''}" data-nest-expansion="${item.id}" title="${esc(item.description)}" ${unlocked ? `aria-pressed="${selected}"` : 'disabled'}><span class="nest-expansion-icon" aria-hidden="true">${unlocked ? item.icon : '🔒'}</span><span><strong>${item.label}</strong><small>${unlocked ? selected ? '已擴建 · 點擊移除' : '已解鎖 · 點擊擴建' : `收藏 ${item.threshold} 個解鎖`}</small></span></button>`;
  }).join('');
  const decorOptions = NEST_DECORATIONS.map(item => {
    const unlocked = unlockedDecor.includes(item);
    const selected = selectedDecor.has(item.id);
    const requirement = item.threshold ? `收藏 ${item.threshold} 個解鎖` : `累計開啟 ${item.openThreshold} 次解鎖`;
    return `<button type="button" class="nest-decor-option ${unlocked ? '' : 'locked'} ${selected ? 'selected' : ''}" data-nest-decor="${item.id}" title="${unlocked ? `${item.label} · 點擊${selected ? '收起' : '布置'}` : requirement}" ${unlocked ? `aria-pressed="${selected}"` : 'disabled'}><span class="nest-decor-icon" aria-hidden="true">${unlocked ? item.icon : '🔒'}</span><span><strong>${item.label}</strong><small>${unlocked ? selected ? '已布置 · 點擊收起' : '已解鎖 · 點擊布置' : requirement}</small></span></button>`;
  }).join('');
  $('#contentArea').innerHTML = `<section class="nest-page"><div class="nest-page-heading"><div><span class="nest-kicker">MY WEB HOME</span><h2>小窩今天有 ${members.length} 位家人來串門。</h2><p>家人會隨機出現在 3D 小窩裡；天空依裝置當地時間變化。</p></div><div class="nest-page-actions"><button type="button" class="secondary-button nest-refresh-visitors" data-nest-refresh>換一批家人</button><button type="button" class="nest-back-home" data-view="home">← 回到首頁</button></div></div><section class="nest-diorama" aria-label="可旋轉的小窩 3D 房屋與庭院場景"><div class="nest3d-scene" id="nest3dScene"><div class="nest3d-loading">正在準備小窩 3D 場景…</div></div></section><section class="nest-expansion-panel nest-decor-panel"><div class="nest-section-heading"><div><span class="nest-kicker">GROW YOUR HOME</span><h3>房屋擴建</h3><p>收藏達到條件後，解鎖更多生活空間；點擊已解鎖的區域即可擴建。</p></div><span class="nest-unlock-count">已擴建 ${selectedExpansions.size} / ${unlockedExpansions.length}</span></div><div class="nest-expansion-grid">${expansionOptions}</div></section><section class="nest-decor-panel"><div class="nest-section-heading"><div><span class="nest-kicker">MAKE IT YOURS</span><h3>家具與裝飾</h3><p>部分依收藏數解鎖，部分依網頁累計開啟次數解鎖。</p></div><span class="nest-unlock-count">已解鎖 ${unlockedDecor.length} / ${NEST_DECORATIONS.length}</span></div><div class="nest-decor-grid">${decorOptions}</div><small class="nest-local-note">擴建與布置選擇僅儲存在此瀏覽器，不會新增 Firebase 資料。</small></section></section>`;
  renderNest3D(members, selectedDecor, wallpaper, conversationPairs, selectedExpansions, visitorSlots);
  $('#contentArea').querySelector('[data-nest-refresh]')?.addEventListener('click', () => {
    state.nestVisitToken += 1;
    renderJourney();
  });
  $('#contentArea').querySelectorAll('[data-nest-decor]').forEach(button => button.addEventListener('click', () => {
    toggleNestDecoration(button.dataset.nestDecor);
    renderJourney();
  }));
  $('#contentArea').querySelectorAll('[data-nest-expansion]').forEach(button => button.addEventListener('click', () => {
    toggleNestExpansion(button.dataset.nestExpansion);
    renderJourney();
  }));
}

function renderHome() {
  const favorites = favoriteBookmarks();
  const favoriteFolderItems = favoriteFolders().map(folder => {
    const folderCount = countFolderContents(folder.id);
    const path = folderPath(folder.id, state.folders);
    return `<button class="quick-folder favorite-folder-shortcut" data-folder="${esc(folder.id)}" title="${esc(path)}"><span class="quick-folder-icon${folderIconClass(getFolderIconId(folder))}" aria-hidden="true">${folderIconForFolder(folder)}</span><span><strong>${esc(folder.name)}</strong><small>${folder.parentId ? esc(path) : '常用資料夾'}</small></span><small>${folderCount} 個網頁</small></button>`;
  }).join('');
  const favoriteFolderGrid = favoriteFolderItems || '<p class="favorite-folder-empty">從資料夾的三點選單加入常用資料夾，最多 5 個。</p>';
  const recent = activeBookmarks().sort((a, b) => b.createdAt - a.createdAt).slice(0, 4);
  const favoriteGrid = favorites.length ? `<div class="favorites-grid ${preferences.homeDisplayMode === 'list' ? 'list-view' : ''}" id="favoritesGrid">${favorites.map(item => bookmarkCard(item, { favoriteControls: state.reorderingFavorites })).join('')}</div>` : emptyState('常用清單還是空的', '在所有網頁將常用收藏加到首頁，最多可放 10 筆。', false);
  const recentMarkup = recent.length ? `<div class="recent-list">${recent.map(item => {
    const host = normalizeUrlInput(item.url)?.hostname || item.url;
    return `<button class="recent-row" data-open="${esc(item.id)}"><span class="recent-mark ${siteMarkTone(item.url)}">${esc(host.charAt(0).toUpperCase())}</span><span class="recent-copy"><strong>${esc(item.title)}</strong><small>${esc(host)}</small></span><span class="recent-time">${esc(shortDate(item.createdAt))}</span><span class="recent-arrow">↗</span></button>`;
  }).join('')}</div>` : '<p class="quiet-empty">新增收藏後，最近收藏會顯示在這裡。</p>';
  const recentOpened = activeBookmarks().filter(item => item.lastOpenedAt).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt).slice(0, 4);
  const recentOpenedMarkup = recentOpened.length ? `<div class="recent-list">${recentOpened.map(item => {
    const host = normalizeUrlInput(item.url)?.hostname || item.url;
    return `<button class="recent-row" data-open="${esc(item.id)}"><span class="recent-mark ${siteMarkTone(item.url)}">${esc(host.charAt(0).toUpperCase())}</span><span class="recent-copy"><strong>${esc(item.title)}</strong><small>${esc(host)}</small></span><span class="recent-time">${esc(shortDate(item.lastOpenedAt))}</span><span class="recent-arrow">↗</span></button>`;
  }).join('')}</div>` : '<p class="quiet-empty">從拾頁開啟網頁後，最近開啟的收藏會顯示在這裡。</p>';
  const folderItems = topFolders().sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0) || compareFolderOrder(a, b)).slice(0, 5).map(folder => {
    const descendants = folderDescendants(folder.id, state.folders);
    const count = activeBookmarks().filter(item => item.folderId && descendants.has(item.folderId)).length;
    return `<button class="quick-folder" data-folder="${esc(folder.id)}"><span class="quick-folder-icon${folderIconClass(getFolderIconId(folder))}" aria-hidden="true">${folderIconForFolder(folder)}</span><span><strong>${esc(folder.name)}</strong><small>打開收藏的網頁</small></span><small>${count} 個網頁</small></button>`;
  }).join('');
  const categories = folderItems ? `<section class="quick-categories"><div class="section-heading"><div><h2>快速前往分類</h2><p>依分類繼續整理與瀏覽</p></div><button class="text-link dark-link" data-view="settings">管理分類　↗</button></div><div class="quick-folder-list">${folderItems}</div></section>` : '';
  const residentCount = activeBookmarks().length;
  $('#nestBannerSummary').textContent = `${residentCount} 位網頁家人 · ${state.folders.length} 間房間`;
  $('#contentArea').innerHTML = `<div class="favorites-overline"><strong>${favorites.length} 個常用網頁 · ${favoriteFolders().length} 個常用資料夾</strong><span>${state.reorderingFavorites ? '拖曳卡片或使用箭頭按鈕調整順序' : '點擊項目即可快速開啟　↗'}</span></div><section class="home-section"><div class="section-heading"><div class="section-title-wrap"><span class="section-stamp">★</span><div class="favorites-title-copy"><h2>常用收藏</h2><small class="favorites-limit">網頁最多 ${MAX_FAVORITES} 個；資料夾最多 ${MAX_FAVORITE_FOLDERS} 個</small></div></div></div><section class="favorite-subsection favorite-folder-subsection"><div class="favorite-subheading"><h3>常用資料夾</h3><span>${favoriteFolders().length} / ${MAX_FAVORITE_FOLDERS}</span></div><div class="favorite-folder-grid">${favoriteFolderGrid}</div></section><section class="favorite-subsection favorite-bookmark-subsection"><div class="favorite-subheading"><h3>常用網頁</h3><span>${favorites.length} / ${MAX_FAVORITES}</span><button class="secondary-button" data-action="toggle-reorder">${state.reorderingFavorites ? '完成排序' : '調整排序'}</button></div>${favoriteGrid}</section></section><div class="home-lower-grid ${categories ? "with-categories" : "without-categories"}"><section class="recent-section recent-opened-section"><div class="section-heading"><div><h2>最近開啟</h2><p>回到最近查看過的收藏</p></div><button class="text-link dark-link" data-view="all">查看全部　↗</button></div>${recentOpenedMarkup}</section><section class="recent-section"><div class="section-heading"><div><h2>最近收藏</h2><p>快速回到剛收進來的網頁</p></div><button class="text-link dark-link" data-view="all">查看全部　↗</button></div>${recentMarkup}</section>${categories}</div>`;
  const grid = $('#favoritesGrid');
  grid?.addEventListener('dragstart', event => {
    const card = event.target.closest('[data-favorite-drag]');
    if (!card) return;
    state.draggedFavoriteId = card.dataset.favoriteDrag;
    event.dataTransfer.setData('text/plain', state.draggedFavoriteId);
    event.dataTransfer.effectAllowed = 'move';
    card.classList.add('favorite-card-dragging');
  });
  grid?.addEventListener('dragover', event => {
    const card = event.target.closest('[data-favorite-drag]');
    if (!state.draggedFavoriteId || !card || card.dataset.favoriteDrag === state.draggedFavoriteId) return;
    event.preventDefault();
    grid.querySelectorAll('.favorite-card-drop-target').forEach(item => item.classList.remove('favorite-card-drop-target'));
    card.classList.add('favorite-card-drop-target');
  });
  grid?.addEventListener('dragleave', event => {
    const card = event.target.closest('[data-favorite-drag]');
    if (card && !card.contains(event.relatedTarget)) card.classList.remove('favorite-card-drop-target');
  });
  grid?.addEventListener('drop', async event => {
    const card = event.target.closest('[data-favorite-drag]');
    const draggedId = state.draggedFavoriteId || event.dataTransfer.getData('text/plain');
    if (!card || !draggedId || card.dataset.favoriteDrag === draggedId) return;
    event.preventDefault();
    const rect = card.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const insertAfter = Math.abs(dx) > Math.abs(dy) ? dx > 0 : dy > 0;
    const orderedIds = favoriteBookmarks().map(item => item.id).filter(id => id !== draggedId);
    const targetIndex = orderedIds.indexOf(card.dataset.favoriteDrag);
    orderedIds.splice(targetIndex + Number(insertAfter), 0, draggedId);
    state.draggedFavoriteId = null;
    try { await firebaseStore.reorderFavorites(orderedIds); await reload(); toastSynced('常用收藏排序已更新'); }
    catch (error) { toast(error.message || '無法調整常用清單順序。', 'error'); }
  });
  grid?.addEventListener('dragend', () => {
    state.draggedFavoriteId = null;
    grid.querySelectorAll('.favorite-card-dragging, .favorite-card-drop-target').forEach(card => card.classList.remove('favorite-card-dragging', 'favorite-card-drop-target'));
  });
}

function renderBookmarks() {
  let items = state.query ? resultsForQuery() : activeBookmarks();
  if (state.query && state.folderId) {
    const ids = folderDescendants(state.folderId, state.folders);
    items = items.filter(item => item.folderId && ids.has(item.folderId));
  } else if (!state.query) {
    items = items.filter(item => (item.folderId || null) === (state.folderId || null));
  }
  if (state.sortBy === 'title') items.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant'));
  else if (state.sortBy === 'opened') items.sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
  else if (state.sortBy === 'tag') items.sort((a, b) => {
    const firstTagA = (a.tags?.[0] || '').trim();
    const firstTagB = (b.tags?.[0] || '').trim();
    if (!firstTagA && firstTagB) return 1;
    if (firstTagA && !firstTagB) return -1;
    return firstTagA.localeCompare(firstTagB, 'zh-Hant', { sensitivity: 'base' }) || b.createdAt - a.createdAt;
  });
  else items.sort((a, b) => b.createdAt - a.createdAt);
  const folders = state.query ? [] : childFolders(state.folderId || null);
  const folderResults = state.query && (state.searchFields.folder || state.searchFields.subfolder) ? foldersForQuery() : [];
  const visibleFolders = state.query ? folderResults : folders;
  state.visibleFolderIds = visibleFolders.map(folder => folder.id);
  state.visibleBookmarkIds = items.map(item => item.id);
  const selectedBookmarkCount = state.selectedBookmarkIds.size;
  const selectedFolderCount = state.selectedFolderIds.size;
  const folderSelectionAnchor = [...state.selectedFolderIds].map(getFolder).find(Boolean) || visibleFolders[0];
  const selectableVisibleFolders = folderSelectionAnchor ? visibleFolders.filter(folder => folder.parentId === folderSelectionAnchor.parentId) : [];
  const allVisibleFoldersSelected = selectableVisibleFolders.length > 0 && selectableVisibleFolders.every(folder => state.selectedFolderIds.has(folder.id));
  const allVisibleBookmarksSelected = state.visibleBookmarkIds.length > 0 && state.visibleBookmarkIds.every(bookmarkId => state.selectedBookmarkIds.has(bookmarkId));
  const selectionButton = visibleFolders.length || items.length ? `<button class="secondary-button" data-action="toggle-selection">${state.selectionMode ? '完成整理' : '多選整理'}</button>` : '';
  const selector = `<div class="collection-tools"><span class="result-count">${visibleFolders.length} 個資料夾 · ${items.length} 個網頁</span><div class="collection-tool-actions">${selectionButton}</div></div>`;
  const bulkToolbar = state.selectionMode ? `<div class="bulk-toolbar"><span>已選 ${selectedFolderCount} 個資料夾、${selectedBookmarkCount} 個網頁</span><div class="bulk-toolbar-actions"><button class="small-button" data-action="clear-selection">清除選取</button>${selectedBookmarkCount ? `<button class="small-button" data-action="bulk-move-bookmarks">移動網頁</button><button class="small-button" data-action="bulk-trash-bookmarks">移至回收桶</button>` : ''}${selectedFolderCount ? `<button class="small-button" id="bulkMoveFoldersButton">移動資料夾</button><button class="small-button destructive" data-action="bulk-delete-folders">刪除資料夾</button>` : ''}</div></div>` : '';
  const selectionControls = state.selectionMode ? `<div class="selection-sticky-group">${selector}${bulkToolbar}</div>` : `${selector}${bulkToolbar}`;
  const empty = state.query ? emptyState('沒有找到符合的收藏', activeSearchFilterCount() ? '調整搜尋條件或清除篩選，再試一次。' : '試試其他搜尋字詞，或直接新增這個網址。') : emptyState(state.folderId ? '這個資料夾還沒有內容' : '還沒有收藏網頁', '新增收藏，或匯入瀏覽器的書籤 HTML 檔。');
  const folderSortControl = visibleFolders.length && !state.query ? `<label class="sort-select">資料夾排序<select id="folderSortSelect"><option value="custom" ${state.folderSortBy === 'custom' ? 'selected' : ''}>自訂（可拖曳）</option><option value="name" ${state.folderSortBy === 'name' ? 'selected' : ''}>名稱 A–Z</option><option value="newest" ${state.folderSortBy === 'newest' ? 'selected' : ''}>建立時間：新到舊</option><option value="oldest" ${state.folderSortBy === 'oldest' ? 'selected' : ''}>建立時間：舊到新</option></select></label>` : '';
  const bookmarkSortControl = `<label class="sort-select">網頁排序<select id="sortSelect"><option value="tag" ${state.sortBy === 'tag' ? 'selected' : ''}>依標籤</option><option value="title" ${state.sortBy === 'title' ? 'selected' : ''}>名稱 A–Z</option><option value="recent" ${state.sortBy === 'recent' ? 'selected' : ''}>最近收藏</option><option value="opened" ${state.sortBy === 'opened' ? 'selected' : ''}>最近開啟</option></select></label>`;
  const folderDragAttrs = !state.query && !state.selectionMode && state.folderSortBy === 'custom' ? 'draggable="true"' : '';
  const folderMarkup = visibleFolders.length ? `<section class="drive-section"><div class="drive-section-heading"><h2>${state.query ? '符合的資料夾' : state.folderId ? '子資料夾' : '資料夾'}</h2><div class="drive-folder-tools">${folderSortControl}<span>${visibleFolders.length} 個</span>${state.selectionMode ? `<button class="small-button select-all-toggle" id="selectAllVisibleFolders" aria-pressed="${allVisibleFoldersSelected}" title="點擊可全選或取消目前相同層級顯示的資料夾"><span class="select-all-box ${allVisibleFoldersSelected ? 'checked' : ''}" aria-hidden="true">${allVisibleFoldersSelected ? '✓' : ''}</span>全選</button>` : ''}</div></div><div class="drive-folder-grid" id="driveFolderGrid">${visibleFolders.map(folder => {
    const selected = state.selectedFolderIds.has(folder.id);
    const selectionAttrs = state.selectionMode ? `data-select-folder="${esc(folder.id)}" aria-pressed="${selected}"` : `data-folder="${esc(folder.id)}"`;
    const selectionMark = state.selectionMode ? `<span class="multi-select-mark ${selected ? 'selected' : ''}" aria-hidden="true">${selected ? '✓' : ''}</span>` : '';
    const folderActions = state.selectionMode ? '' : `<div class="folder-card-actions"><button type="button" class="folder-card-menu-toggle" data-folder-menu-toggle aria-expanded="false" aria-label="資料夾「${esc(folder.name)}」的選項" title="資料夾選項">⋮</button><div class="folder-card-menu hidden"><button type="button" data-action="folder-favorite" data-id="${esc(folder.id)}">${folder.isFavorite ? '★ 移出常用資料夾' : '☆ 加入常用資料夾'}</button><button type="button" data-action="folder-edit" data-id="${esc(folder.id)}">✎ 編輯</button><button type="button" data-action="folder-export" data-id="${esc(folder.id)}">⇩ 匯出資料夾</button><button type="button" class="danger" data-action="folder-delete" data-id="${esc(folder.id)}">刪除資料夾</button></div></div>`;

    return `<div class="drive-folder ${state.selectionMode && selected ? 'is-selected' : ''}" ${folderDragAttrs} ${!state.selectionMode && folderDragAttrs ? `data-folder-reorder-id="${esc(folder.id)}"` : ''}><button type="button" class="drive-folder-main" ${selectionAttrs}>${selectionMark}<span class="drive-folder-icon${folderIconClass(getFolderIconId(folder))}" aria-hidden="true">${folderIconForFolder(folder)}</span><span class="drive-folder-copy"><strong>${esc(folder.name)}</strong><small>${countFolderContents(folder.id)} 個網頁${childFolders(folder.id).length ? ` · ${childFolders(folder.id).length} 個子資料夾` : ''}</small></span></button>${folderActions}</div>`;
  }).join('')}</div></section>` : '';
  const grouped = `<div class="bookmarks-grid ${preferences.displayMode === 'list' ? 'list-view' : ''}">${items.map(item => bookmarkCard(item, { selectionMode: state.selectionMode, selected: state.selectedBookmarkIds.has(item.id) })).join('')}</div>`;
  const fileTitle = state.query ? '符合的網頁' : state.folderId ? '資料夾內的網頁' : folders.length ? '未分類網頁' : '網頁';
  const fileMarkup = items.length ? `<section class="drive-section"><div class="drive-section-heading"><h2>${fileTitle}</h2><div class="drive-folder-tools">${bookmarkSortControl}<span>${items.length} 個</span>${state.selectionMode ? `<button class="small-button select-all-toggle" id="selectAllVisibleBookmarks" aria-pressed="${allVisibleBookmarksSelected}" title="點擊可全選或取消目前顯示的網頁"><span class="select-all-box ${allVisibleBookmarksSelected ? 'checked' : ''}" aria-hidden="true">${allVisibleBookmarksSelected ? '✓' : ''}</span>全選</button>` : ''}</div></div>${grouped}</section>` : '';
  $('#contentArea').innerHTML = `${selectionControls}${folderMarkup}${fileMarkup}${visibleFolders.length || items.length ? '' : empty}`;
  $('#sortSelect')?.addEventListener('change', event => { state.sortBy = event.target.value; render(); });
  $('#bulkMoveFoldersButton')?.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); openBulkMoveFolders(); });
  $('#selectAllVisibleFolders')?.addEventListener('click', () => {
    const visibleFolders = state.visibleFolderIds.map(getFolder).filter(Boolean);
    const anchor = [...state.selectedFolderIds].map(getFolder).find(Boolean) || visibleFolders[0];
    if (!anchor) return;
    const selectable = visibleFolders.filter(folder => folder.parentId === anchor.parentId);
    const allSelected = selectable.length > 0 && selectable.every(folder => state.selectedFolderIds.has(folder.id));
    selectable.forEach(folder => allSelected ? state.selectedFolderIds.delete(folder.id) : state.selectedFolderIds.add(folder.id));
    render();
  });
  $('#selectAllVisibleBookmarks')?.addEventListener('click', () => {
    const allSelected = state.visibleBookmarkIds.length > 0 && state.visibleBookmarkIds.every(bookmarkId => state.selectedBookmarkIds.has(bookmarkId));
    state.visibleBookmarkIds.forEach(bookmarkId => allSelected ? state.selectedBookmarkIds.delete(bookmarkId) : state.selectedBookmarkIds.add(bookmarkId));
    render();
  });
  $('#folderSortSelect')?.addEventListener('change', event => {
    state.folderSortBy = event.target.value;
    try { localStorage.setItem(folderSortStorageKey(), state.folderSortBy); } catch { }
    render();
  });
  const folderGrid = $('#driveFolderGrid');
  folderGrid?.addEventListener('dragstart', event => {
    const folder = event.target.closest('[data-folder-reorder-id]');
    if (!folder || state.folderSortBy !== 'custom') return;
    state.draggedFolderId = folder.dataset.folderReorderId;
    event.dataTransfer.setData('text/plain', state.draggedFolderId);
    event.dataTransfer.effectAllowed = 'move';
    folder.classList.add('folder-card-dragging');
  });
  folderGrid?.addEventListener('dragover', event => {
    const folder = event.target.closest('[data-folder-reorder-id]');
    if (!state.draggedFolderId || !folder || folder.dataset.folderReorderId === state.draggedFolderId) return;
    event.preventDefault();
    folderGrid.querySelectorAll('.folder-card-drop-target').forEach(item => item.classList.remove('folder-card-drop-target'));
    folder.classList.add('folder-card-drop-target');
  });
  folderGrid?.addEventListener('drop', async event => {
    const folder = event.target.closest('[data-folder-reorder-id]');
    const draggedId = state.draggedFolderId || event.dataTransfer.getData('text/plain');
    if (!folder || !draggedId || folder.dataset.folderReorderId === draggedId || state.folderSortBy !== 'custom') return;
    event.preventDefault();
    const rect = folder.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const insertAfter = Math.abs(dx) > Math.abs(dy) ? dx > 0 : dy > 0;
    const orderedIds = visibleFolders.map(item => item.id).filter(id => id !== draggedId);
    const targetIndex = orderedIds.indexOf(folder.dataset.folderReorderId);
    orderedIds.splice(targetIndex + Number(insertAfter), 0, draggedId);
    state.draggedFolderId = null;
    try { await firebaseStore.reorderFolders(orderedIds); await reload(); toastSynced('資料夾排序已更新'); }
    catch (error) { toast(error.message || '無法調整資料夾順序。', 'error'); }
  });
  folderGrid?.addEventListener('dragend', () => {
    state.draggedFolderId = null;
    folderGrid.querySelectorAll('.folder-card-dragging, .folder-card-drop-target').forEach(folder => folder.classList.remove('folder-card-dragging', 'folder-card-drop-target'));
  });
}

function renderTrash() {
  const items = trashedBookmarks();
  const list = items.length ? `<div class="trash-list">${items.map(item => {
    const host = normalizeUrlInput(item.url)?.hostname || item.url;
    const remaining = Math.max(0, Math.ceil((item.deleteExpiresAt - Date.now()) / DAY));
    const folder = getFolder(item.folderId);
    return `<article class="trash-row"><span class="site-mark small-mark ${siteMarkTone(item.url)}">${esc(host.charAt(0).toUpperCase())}</span><div class="trash-copy"><strong>${esc(item.title)}</strong><span>${esc(host)}${folder ? `　·　${esc(folderPath(folder.id, state.folders))}` : ''}</span></div><div class="trash-dates"><span>刪除於 ${esc(formatDate(item.deletedAt))}</span><small>${remaining ? `預計 ${esc(formatDate(item.deleteExpiresAt))} 清除 · 剩 ${remaining} 天` : '已到清除期限'}</small></div><div class="trash-actions"><button class="small-button" data-action="restore" data-id="${esc(item.id)}">還原</button><button class="small-button destructive" data-action="permanent" data-id="${esc(item.id)}">永久刪除</button></div></article>`;
  }).join('')}</div>` : emptyState('回收桶目前是空的', '移除的收藏會在這裡保留 30 天。', false);
  $('#contentArea').innerHTML = `<div class="trash-notice"><span>ⓘ</span><p>收藏會在刪除 30 天後永久清除。你可以在到期前還原，或選擇立即永久刪除。</p></div>${list}`;
}

function renderMemories() {
  const reminders = reminderItems();
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const anniversaryYears = ['1', '3', '5', '10', 'all'].includes(String(preferences.anniversaryYears)) ? String(preferences.anniversaryYears) : '5';
  const anniversaries = activeBookmarks().filter(item => {
    const date = new Date(item.createdAt);
    const withinRange = anniversaryYears === 'all' || today.getFullYear() - date.getFullYear() <= Number(anniversaryYears);
    return item.createdAt < startOfToday && withinRange && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
  }).sort((a, b) => b.createdAt - a.createdAt);
  const rows = items => items.length ? `<div class="memory-list">${items.map(item => {
    const host = normalizeUrlInput(item.url)?.hostname || item.url;
    const stamp = item.lastOpenedAt || item.createdAt;
    const note = String(item.notes || '').replace(/\s+/g, ' ').trim();
    const noteChars = [...note];
    const notePreview = noteChars.length > 96 ? `${noteChars.slice(0, 95).join('')}…` : note;
    const tags = Array.isArray(item.tags) ? item.tags.filter(Boolean) : [];
    const tagMarkup = tags.length ? `<span class="memory-tags">${tags.slice(0, 2).map(tag => `<span class="memory-tag">${esc(tag)}</span>`).join('')}${tags.length > 2 ? `<span class="memory-tag-more">+${tags.length - 2}</span>` : ''}</span>` : '';
    const extra = notePreview || tagMarkup ? `<span class="memory-extra-line">${tagMarkup}${notePreview ? `<span class="memory-meta-note" title="${esc(notePreview)}">${esc(notePreview)}</span>` : ''}</span>` : '';
    return `<button class="memory-row" data-open="${esc(item.id)}"><span class="recent-mark ${siteMarkTone(item.url)}">${esc(host.charAt(0).toUpperCase())}</span><span class="memory-copy"><strong>${esc(item.title || host)}</strong><small class="memory-meta-host" title="${esc(host)}">${esc(host)}</small>${extra}</span><span class="memory-date">${esc(shortDate(stamp))}</span></button>`;
  }).join('')}</div>` : '<div class="memory-empty">目前沒有符合條件的網頁，之後符合條件的收藏會出現在這裡。</div>';
  const anniversaryRangeOptions = [['1', '近 1 年'], ['3', '近 3 年'], ['5', '近 5 年'], ['10', '近 10 年'], ['all', '全部年份']];
  const reminderModeLabel = preferences.reminderMode === 'random' ? '隨機挑選' : '依最久未開啟排序';
  const reminderIntro = reminders.length
    ? `<p>這些網頁超過 ${Number(preferences.reminderDays)} 天沒被打開了，回來看一下吧，別讓它們再積灰塵啦！</p>`
    : `<p>超過偏好設定的 ${Number(preferences.reminderDays)} 天未開啟 · 最多顯示 5 個 · ${reminderModeLabel}</p>`;
  $('#contentArea').innerHTML = `<div class="memory-summary"><strong>${reminders.length} 個久未開啟</strong><span>只在此頁提醒，不會發送背景推播</span></div><section class="memory-section"><div class="memory-heading"><div><span class="eyebrow">GENTLE REMINDER</span><h2>最近很久沒見</h2>${reminderIntro}</div><button class="secondary-button" data-view="settings">調整提醒</button></div>${rows(reminders)}</section><section class="memory-section"><div class="memory-heading memory-history-heading"><div><span class="eyebrow">ON THIS DAY</span><h2>歷史上的今天</h2>${anniversaries.length ? '<p class="memory-tagline">過去的你在今天收藏了這些網頁，有沒有想起什麼特別的回憶？</p>' : ''}</div><div class="memory-history-tools"><span class="today-badge">${today.getMonth() + 1} 月 ${today.getDate()} 日</span><label class="memory-year-select"><span class="sr-only">回顧年份範圍</span><select data-pref="anniversaryYears" aria-label="歷史上的今天年份範圍">${anniversaryRangeOptions.map(([value, text]) => `<option value="${value}" ${anniversaryYears === value ? 'selected' : ''}>${text}</option>`).join('')}</select></label></div></div>${anniversaries.length ? rows(anniversaries) : '<div class="memory-empty">所選年份範圍內沒有同日收藏，可以調整範圍查看更多紀錄。</div>'}</section>`;
}

function renderSettings() {
  const settingSelect = (label, hint, name, options) => `<label class="setting-row${['bookmarkColumns', 'folderColumns'].includes(name) ? ' desktop-column-setting' : ''}"><span><strong>${label}</strong><small>${hint}</small></span><select data-pref="${name}">${options.map(([value, text]) => `<option value="${value}" ${preferences[name] === value ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`;
  $('#contentArea').innerHTML = `<div class="settings-grid"><section class="settings-card appearance-settings-card"><header class="settings-card-header"><span class="section-stamp violet">✿</span><span><h2>外觀與編排</h2><p>把頁面調整成看起來舒服的樣子。</p></span></header>${settingSelect('色彩模式','控制介面明暗。','theme',[['light','淺色模式'],['dark','深色模式']])}${settingSelect('網頁配色','選擇整體主色，包含側欄、按鈕和醒目文字。','palette',[['lavender','薰衣草紫'],['ocean','海灣藍'],['rose','玫瑰紅'],['amber','暖杏橙'],['forest','森林綠'],['slate','石板灰'],['coral','珊瑚粉']])}${settingSelect('字體大小','依照閱讀習慣調整整個介面的文字。','fontSize',[['small','較小'],['normal','標準'],['large','較大']])}${settingSelect('首頁常用編排','只調整首頁的常用收藏顯示方式。','homeDisplayMode',[['card','卡片'],['list','清單']])}${settingSelect('所有網頁編排','只調整所有網頁中的收藏顯示方式。','displayMode',[['card','卡片'],['list','清單']])}${settingSelect('項目排列','寬闊留白較多；緊密更省空間，卡片與清單皆適用。','density',[['comfortable','寬闊'],['compact','緊密']])}${settingSelect('網頁卡片欄數','卡片模式下桌面版可選每列數量；清單固定一列，平板與手機自動排版。','bookmarkColumns',[['auto','自動'],['2','2 欄'],['3','3 欄'],['4','4 欄'],['5','5 欄']])}${settingSelect('資料夾欄數','桌面版可選每列數量；平板與手機依螢幕自動排版。','folderColumns',[['auto','自動'],['2','2 欄'],['3','3 欄'],['4','4 欄'],['5','5 欄']])}</section><div class="settings-side-stack"><section class="settings-card"><header class="settings-card-header"><span class="section-stamp warm-stamp">↻</span><span><h2>回憶提醒</h2><p>讓收進來的網頁不會慢慢積灰塵。</p></span></header>${settingSelect('久未開啟門檻','超過此時間未開啟，會列入回憶頁（最多 5 個）。','reminderDays',[[30,'30 天'],[60,'60 天'],[90,'90 天'],[180,'180 天']])}${settingSelect('網頁挑選方式','選擇依最久未開啟排序，或隨機挑選符合條件的網頁。','reminderMode',[['oldest','最久未開啟'],['random','隨機挑選']])}<div class="setting-note">開啟時間只會在你透過拾頁點開網頁時記錄；不會讀取瀏覽器其他分頁，也不會發送背景推播。</div></section><section class="settings-card folder-settings-card"><header class="settings-card-header"><span class="section-stamp violet">▰</span><span><h2>資料夾管理</h2><p>搜尋資料夾名稱或路徑；從「編輯」可改名、換圖示或刪除。排序可在所有網頁調整。</p></span></header><div class="folder-settings-summary"><strong>${state.folders.length} 個資料夾</strong><small>新增的資料夾會放在最上層。</small><button class="secondary-button" data-action="manage-folders">整理資料夾　↗</button></div></section></div></div>`;

  const activeCount = state.bookmarks.filter(item => !item.deletedAt).length;
  const trashCount = state.bookmarks.length - activeCount;
  const backupCard = '<section class="settings-card account-backup-card"><header class="settings-card-header"><span class="section-stamp violet">⇩</span><span><h2>資料備份</h2><p>下載可閱讀的完整備份檔，並保存目前資料副本。</p></span></header><div class="backup-summary"><strong>' + state.folders.length + ' 個資料夾 · ' + activeCount + ' 個網頁 · ' + trashCount + ' 筆回收桶</strong><small>包含子資料夾、標籤、備註、常用排序與外觀偏好。資料夾封面只儲存在目前瀏覽器，不會放進完整備份。</small></div><div class="setting-note">完整備份可離線檢視，不會上傳至雲端。若要分享資料夾並保留封面，請使用資料夾的「匯出資料夾」功能。</div><div class="backup-actions"><button type="button" class="secondary-button" data-action="download-account-backup">下載完整備份（HTML）</button></div></section>';
  $('.settings-side-stack').insertAdjacentHTML('beforeend', backupCard);
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('讀取封面圖片失敗。'));
    reader.readAsDataURL(blob);
  });
}
async function downloadAccountBackup() {
  const now = new Date();
  const date = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  toast('正在準備完整備份…');
  const backup = {
    format: 'shiye-account-backup',
    version: 1,
    exportedAt: now.toISOString(),
    data: {
      folders: state.folders.map(folder => ({ ...folder })),
      bookmarks: state.bookmarks.map(bookmark => ({ ...bookmark })),
    },
    browserPreferences: {
      preferences: { ...preferences },
      folderSortBy: state.folderSortBy,
      bookmarkSortBy: state.sortBy,
    },
  };
  const active = state.bookmarks.filter(item => !item.deletedAt);
  const trashed = state.bookmarks.filter(item => item.deletedAt);
  const renderEntry = item => {
    const tags = Array.isArray(item.tags) && item.tags.length
      ? '<div class="tags">' + item.tags.map(tag => '<span>' + esc(tag) + '</span>').join('') + '</div>'
      : '';
    const notes = item.notes ? '<p class="notes">' + esc(item.notes).replace(/\n/g, '<br>') + '</p>' : '';
    const favorite = item.isFavorite ? '<span class="favorite">常用</span>' : '';
    return '<article><h3><a href="' + esc(item.url) + '">' + esc(item.title || item.url) + '</a> ' + favorite + '</h3><p class="url">' + esc(item.url) + '</p>' + tags + notes + '<p class="dates">收藏於 ' + esc(formatDate(item.createdAt)) + (item.lastOpenedAt ? ' · 最近開啟 ' + esc(formatDate(item.lastOpenedAt)) : '') + '</p></article>';
  };
  const folderSections = state.folders
    .slice()
    .sort((a, b) => folderPath(a.id, state.folders).localeCompare(folderPath(b.id, state.folders), 'zh-Hant'))
    .map(folder => {
      const items = active.filter(item => item.folderId === folder.id);
      return '<section class="folder"><h2>' + esc(folderPath(folder.id, state.folders)) + '</h2>' + (items.length ? items.map(renderEntry).join('') : '<p class="empty">這個資料夾目前沒有網頁。</p>') + '</section>';
    }).join('');
  const unfiled = active.filter(item => !state.folders.some(folder => folder.id === item.folderId));
  const unfiledSection = unfiled.length ? '<section class="folder"><h2>未分類</h2>' + unfiled.map(renderEntry).join('') + '</section>' : '';
  const trashSection = '<section class="folder trash"><h2>回收桶 (' + trashed.length + ')</h2>' + (trashed.length ? trashed.map(item => '<div class="trash-entry">' + renderEntry(item) + '<p class="dates">刪除於 ' + esc(formatDate(item.deletedAt)) + '</p></div>').join('') : '<p class="empty">回收桶目前沒有網頁。</p>') + '</section>';
  const backupJson = JSON.stringify(backup).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const html = '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>拾頁完整備份 ' + date + '</title><style>body{max-width:900px;margin:32px auto;padding:0 18px;font-family:system-ui,-apple-system,"Noto Sans TC",sans-serif;color:#26372e;line-height:1.65;background:#f7f8f5}h1{margin-bottom:4px}header{margin-bottom:28px;padding-bottom:18px;border-bottom:1px solid #dce5dc}.summary,.folder{padding:18px;margin:14px 0;border:1px solid #dce5dc;border-radius:12px;background:#fff}.folder h2{font-size:19px;margin:0 0 12px}article{padding:12px 0;border-top:1px solid #edf0ed}article:first-of-type{border-top:0}h3{font-size:16px;margin:0 0 4px}a{color:#315d49;overflow-wrap:anywhere}.url,.dates,.empty{color:#78877c;font-size:13px;overflow-wrap:anywhere}.notes{white-space:normal;overflow-wrap:anywhere}.tags{display:flex;gap:6px;flex-wrap:wrap}.tags span,.favorite{padding:2px 8px;border-radius:999px;background:#edf4ef;color:#45684f;font-size:12px}.trash{border-color:#edd9d9}.trash h2{color:#8b4c4c}.trash-entry{padding:8px 0;border-top:1px solid #f1e6e6}.trash-entry article{border-top:0}.empty{font-style:italic}.footnote{margin:24px 0;color:#78877c;font-size:13px}@media print{body{margin:0;background:#fff}.summary,.folder{break-inside:avoid;box-shadow:none}}</style></head><body><header><h1>拾頁完整備份</h1><p>匯出時間：' + esc(now.toLocaleString()) + '</p><p>' + state.folders.length + ' 個資料夾 · ' + active.length + ' 個網頁 · ' + trashed.length + ' 筆回收桶</p></header><section class="summary"><strong>這份檔案包含可閱讀的收藏清單與完整備份資料。</strong><p>備份資料以 JSON 格式保存在此 HTML 檔內，供相容的還原功能讀取。請妥善保存此檔案。</p></section>' + (folderSections || '<p class="empty">目前沒有資料夾。</p>') + unfiledSection + trashSection + '<p class="footnote">拾頁 · 此檔案可離線開啟，不會連線或上傳資料。</p><script type="application/json" id="shiye-backup-data">' + backupJson + '</script></body></html>';
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = '拾頁完整備份_' + date + '.html';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  toast('HTML 備份檔已開始下載，請妥善保管。');
}

function renderFaq() {
  const sharedQuestions = [
    ['收藏資料會同步到哪裡？', '使用 Google 登入後，網頁收藏、資料夾與回收桶會保存到 Firebase，並依 Google 帳號同步。']
  ];
  const groups = [
    ['首頁', [
      [`常用收藏最多可以放幾個項目？`, `首頁最多可放 ${MAX_FAVORITES} 個常用網頁和 ${MAX_FAVORITE_FOLDERS} 個常用資料夾。`],
      ['怎麼把資料夾加入常用？', '到「所有網頁」找到資料夾，按右側「⋮」並選「加入常用資料夾」。常用資料夾會與 Google 帳號同步；點首頁上的資料夾即可直接進入。'],
      ['怎麼調整常用網頁順序？', '在首頁「常用網頁」旁按「調整排序」，可拖曳卡片或使用上下箭頭；完成後按「完成排序」。'],
      ['快速前往分類會顯示哪些資料夾？', '首頁會顯示最近建立的五個最上層資料夾。']
    ]],
    ['所有網頁', [
      ['要怎麼新增子資料夾？', '先進入要放置子資料夾的資料夾，再按頁面上方的「新增網頁/資料夾」，切換到資料夾表單並新增。資料夾最多兩層。'],
      ['搜尋會找哪些內容？', '輸入關鍵字後，可選擇比對網頁名稱、網址、資料夾、子資料夾、標籤或備註。'],
      ['新增網頁時會提醒重複收藏嗎？', '會。若網址已收藏，或有相同網頁名稱但網址不同，表單會提示你查看原收藏、仍要新增或取消。'],
      ['如何移動多個網頁或資料夾？', '按「多選整理」，勾選項目後選擇「移動網頁」或「移動資料夾」。資料夾需在相同層級選取。'],
      ['可以怎麼排序網頁和資料夾？', '資料夾可選自訂順序（拖曳）、名稱 A–Z，或依建立時間新到舊／舊到新；網頁可依標籤、名稱 A–Z、最近收藏或最近開啟排序。'],
      ['怎麼匯入瀏覽器書籤？', '按「匯入書籤」，在頁面上方選擇瀏覽器匯出的 HTML 檔。預覽後可選擇匯入位置，也能搜尋或新增資料夾；確認匯入後才會寫入帳號。來源資料夾層級會重建，同名資料夾會沿用。'],
      ['如何匯入拾頁搬移檔或完整備份？', '按「匯入書籤」，在上方選擇資料夾匯出的 JSON 搬移檔或「資料備份」下載的完整備份 HTML。預覽後可勾選要匯入的資料夾與網頁，並選擇匯入位置；完整備份還可選擇匯入回收桶項目或套用外觀與排序偏好。匯入會合併資料，相同網址會略過且不覆寫；封面不會隨搬移檔或備份匯入。'],
      ['如何匯出或分享資料夾？', '在資料夾右側按「⋮」並選「匯出資料夾」，可選擇要包含的資料夾層級、網頁名稱、標籤、備註與封面，再下載分享頁 HTML、瀏覽器書籤 HTML 或拾頁搬移檔。封面只會嵌入分享頁 HTML；搬移檔可在其他拾頁帳號預覽並選擇匯入內容。']
    ]],
    ['回收桶', [
      ['移到回收桶的網頁可以還原嗎？', `可以。網頁會在回收桶保留 ${TRASH_DAYS} 天；期限內可還原，也可選擇永久刪除。超過期限後會自動清除。`]
    ]],
    ['回憶網頁', [
      ['「最近很久沒見」會顯示哪些網頁？', '依偏好設定的天數篩選，最多顯示五筆；可選擇依最久未開啟順序排列，或從符合條件的網頁中隨機挑選。從未在拾頁開啟的網頁會依收藏時間計算。'],
      ['「歷史上的今天」是怎麼挑選的？', '顯示過去在今天這個日期收藏的網頁；當天新收藏的網頁不會列入。可選近 1、3、5、10 年或全部年份，預設顯示近 5 年。']
    ]],
    ['偏好設定', [
      ['字體大小與卡片編排要在哪裡調整？', '到「偏好設定」的「外觀與編排」，可為首頁常用與所有網頁各自選擇卡片或清單，並調整項目留白、字體大小和桌面版每列欄數。平板與手機會依螢幕自動排版。'],
      ['偏好設定會同步到其他裝置嗎？', '外觀、字體大小、卡片編排與回憶提醒偏好保存在目前使用的瀏覽器，不會同步到其他裝置。匯入完整備份時可選擇套用備份內的偏好設定。'],
      ['回憶提醒的天數要在哪裡調整？', '到「偏好設定」的「回憶提醒」，可以選擇 30、60、90 或 180 天。'],
      ['如何改名、換圖示或移動資料夾？', '到「偏好設定」的「資料夾管理」，按「整理資料夾」，再選擇資料夾旁的「編輯」。'],
      ['資料夾封面會同步到其他裝置嗎？', '不會。封面圖片只保存在目前瀏覽器；匯出資料夾時可選擇把封面嵌入分享頁 HTML，但不會放進拾頁搬移檔或完整備份。'],
      ['如何下載或還原完整備份？', '到「偏好設定」的「資料備份」，按「下載完整備份（HTML）」。HTML 可離線檢視；要還原到同帳號或另一帳號，按「匯入書籤」並從上方選擇這份 HTML，預覽後勾選要匯入的資料。相同網址會略過且不覆寫現有收藏；封面不包含在備份匯入中。']
    ]]
  ];
  const renderQuestions = questions => questions.map(([question, answer]) => `<details class="faq-item"><summary>${question}</summary><p>${answer}</p></details>`).join('');
  const renderFaqSection = (title, questions) => `<details class="faq-section"><summary class="faq-section-toggle">${title}</summary><div class="faq-list">${renderQuestions(questions)}</div></details>`;
  const shared = renderFaqSection('共用說明', sharedQuestions);
  const sections = groups.map(([title, questions]) => renderFaqSection(title, questions)).join('');
  const totalQuestions = sharedQuestions.length + groups.reduce((total, [, questions]) => total + questions.length, 0);
  $('#contentArea').innerHTML = `<div class="faq-search-area"><div class="faq-search-box" role="search"><span aria-hidden="true">⌕</span><input id="faqSearchInput" type="search" placeholder="搜尋常見問題或答案…" aria-label="搜尋常見問題"><button class="faq-search-clear hidden" id="faqSearchClear" type="button" aria-label="清除搜尋">×</button></div><p class="faq-search-status" id="faqSearchStatus" aria-live="polite">共 ${totalQuestions} 個常見問題；輸入關鍵字即可搜尋。</p><p class="faq-search-empty hidden" id="faqSearchEmpty">沒有找到符合的問題，試試其他關鍵字。</p></div><div class="faq-content">${shared}${sections}</div>`;
  const input = $('#faqSearchInput');
  const applyFaqSearch = () => {
    const query = input.value.trim().toLocaleLowerCase('zh-Hant');
    let matchCount = 0;
    document.querySelectorAll('.faq-section').forEach(section => {
      const questions = [...section.querySelectorAll('.faq-item')];
      let sectionMatches = 0;
      questions.forEach(question => {
        const matches = !query || question.textContent.toLocaleLowerCase('zh-Hant').includes(query);
        question.classList.toggle('hidden', !matches);
        question.open = Boolean(query && matches);
        if (query && matches) sectionMatches++;
      });
      section.classList.toggle('hidden', Boolean(query && !sectionMatches));
      section.open = Boolean(query && sectionMatches);
      matchCount += sectionMatches;
    });
    $('#faqSearchStatus').textContent = query ? `找到 ${matchCount} 個相關問題` : `共 ${totalQuestions} 個常見問題；輸入關鍵字即可搜尋。`;
    $('#faqSearchEmpty').classList.toggle('hidden', !query || matchCount > 0);
    $('#faqSearchClear').classList.toggle('hidden', !query);
  };
  input.addEventListener('input', applyFaqSearch);
  $('#faqSearchClear').addEventListener('click', () => { input.value = ''; applyFaqSearch(); input.focus(); });
}

function render() {
  if (state.view !== 'journey' && state.nest3dCleanup) {
    state.nest3dCleanup();
    state.nest3dCleanup = null;
  }
  if (!state.user) return;
  setPageHeader();
  if (state.query) renderBookmarks();
  else if (state.view === 'home') renderHome();
  else if (state.view === 'journey') renderJourney();
  else if (state.view === 'trash') renderTrash();
  else if (state.view === 'memories') renderMemories();
  else if (state.view === 'faq') renderFaq();
  else if (state.view === 'settings') renderSettings();
  else renderBookmarks();
}

function switchView(view, folderId = null) {
  const previousNavigation = appNavigationSnapshot();
  if (view === 'journey' && state.view !== 'journey') state.nestVisitToken += 1;
  closeMobileAddMenu();
  clearSelection(true);
  state.view = view;
  state.folderId = folderId;
  state.query = '';
  resetSearchFilters();
  $('#searchInput').value = '';
  setMobileMenuOpen(false);
  recordAppNavigation(previousNavigation, appNavigationSnapshot(0));
  window.scrollTo({ top: 0, behavior: 'instant' });
  render();
}

function appNavigationSnapshot(scrollY = window.scrollY) {
  return {
    uid: state.user?.uid || null,
    view: state.view,
    folderId: state.folderId,
    query: state.query,
    searchFields: { ...state.searchFields },
    scrollY
  };
}

function writeAppNavigation(snapshot, method = 'replace') {
  const nextHistoryState = history.state && typeof history.state === 'object' ? { ...history.state } : {};
  nextHistoryState[APP_HISTORY_KEY] = snapshot;
  history[`${method}State`](nextHistoryState, '', location.href);
}

function recordAppNavigation(previous, next, method = 'push') {
  if (!state.user) return;
  const unchanged = previous.view === next.view && previous.folderId === next.folderId && previous.query === next.query && JSON.stringify(previous.searchFields) === JSON.stringify(next.searchFields);
  if (method === 'push' && unchanged) return;
  if (method === 'push') writeAppNavigation({ ...previous, scrollY: window.scrollY }, 'replace');
  writeAppNavigation(next, method);
}

function restoreAppNavigation(snapshot, restoreScroll = true) {
  if (!snapshot || snapshot.uid !== state.user?.uid) return false;
  const validViews = ['home', 'all', 'trash', 'memories', 'journey', 'faq', 'settings'];
  state.view = validViews.includes(snapshot.view) ? snapshot.view : 'home';
  state.folderId = state.view === 'all' && state.folders.some(folder => folder.id === snapshot.folderId) ? snapshot.folderId : null;
  state.query = String(snapshot.query || '');
  if (state.query && ['trash', 'memories', 'journey', 'settings', 'faq'].includes(state.view)) state.view = 'all';
  const fields = snapshot.searchFields;
  if (fields && typeof fields === 'object') {
    state.searchFields = Object.fromEntries(['title', 'url', 'folder', 'subfolder', 'tag', 'notes'].map(key => [key, fields[key] !== false]));
  } else resetSearchFilters();
  clearSelection(true);
  state.reorderingFavorites = false;
  $('#searchInput').value = state.query;
  setMobileMenuOpen(false);
  render();
  if (restoreScroll) requestAnimationFrame(() => window.scrollTo({ top: Math.max(0, Number(snapshot.scrollY) || 0), behavior: 'instant' }));
  return true;
}

function initializeAppNavigation() {
  const saved = history.state?.[APP_HISTORY_KEY];
  if (saved?.uid === state.user?.uid && restoreAppNavigation(saved, false)) return Math.max(0, Number(saved.scrollY) || 0);
  writeAppNavigation(appNavigationSnapshot(0));
  return 0;
}

window.addEventListener('popstate', event => {
  const snapshot = event.state?.[APP_HISTORY_KEY];
  if (snapshot?.uid === state.user?.uid) restoreAppNavigation(snapshot);
});

function showModal(markup, wide = false, compactCreate = false) {
  const modal = $('#modal');
  modal.classList.toggle('wide', wide);
  modal.classList.toggle('compact-create-modal', compactCreate);
  modal.classList.remove('site-tour-modal');
  modal.innerHTML = markup;
  $('#modalBackdrop').classList.remove('hidden');
  document.body.classList.add('modal-open');
  setTimeout(() => (modal.querySelector('[data-initial-focus]') || modal.querySelector('input,select,button'))?.focus(), 20);
}

function closeModal() {
  const backdrop = $('#modalBackdrop');
  window.clearInterval(siteTourHighlightTimer);
  siteTourHighlightTimer = null;
  clearPendingFolderCover();
  backdrop.classList.add('hidden');
  backdrop.classList.remove('tour-active');
  backdrop.querySelectorAll('.site-tour-spotlight,.site-tour-dimmer').forEach(element => element.remove());
  const modal = $('#modal');
  modal.innerHTML = '';
  modal.style.left = '';
  modal.style.top = '';
  document.body.classList.remove('site-tour-open');
  document.body.classList.remove('modal-open');
}

function closeMobileAddMenu() {
  const menu = $('#mobileAddMenu');
  const toggle = $('#mobileAddToggle');
  if (!menu || !toggle) return;
  menu.classList.add('hidden');
  toggle.setAttribute('aria-expanded', 'false');
}

function openMobileAddMenu() {
  const menu = $('#mobileAddMenu');
  const toggle = $('#mobileAddToggle');
  if (!menu || !toggle) return;
  if (!menu.classList.contains('hidden')) return closeMobileAddMenu();
  const parentId = state.view === 'all' && !state.query && state.folderId && folderDepth(state.folderId, state.folders) < MAX_FOLDERS
    ? state.folderId
    : null;
  const folderName = parentId ? getFolder(parentId)?.name : '';
  const folderTitle = parentId ? '新增子資料夾' : '新增資料夾';
  const folderHint = parentId ? `建立在「${esc(folderName)}」裡` : '建立在最上層';
  menu.innerHTML = `<div class="mobile-add-menu-heading">快速新增</div><button type="button" class="mobile-add-option" data-action="add"><span class="mobile-add-option-icon" aria-hidden="true">↗</span><span><strong>新增網頁</strong><small>收藏網址並整理內容</small></span></button><button type="button" class="mobile-add-option" data-action="mobile-create-folder" data-id="${esc(parentId || '')}"><span class="mobile-add-option-icon" aria-hidden="true">▰</span><span><strong>${folderTitle}</strong><small>${folderHint}</small></span></button>`;
  menu.classList.remove('hidden');
  toggle.setAttribute('aria-expanded', 'true');
}

function modalHeader(kicker, title, subtitle = '') {
  return `<div class="modal-header"><div><div class="modal-kicker">${esc(kicker)}</div><h2 id="modalTitle">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div><button class="close-modal" data-action="close" aria-label="關閉視窗">×</button></div>`;
}

function folderSelect(selected = '', includeUnfiled = true, id = 'folderId') {
  const folders = [...state.folders].sort((a, b) => folderPath(a.id, state.folders).localeCompare(folderPath(b.id, state.folders), 'zh-Hant'));
  return `<select id="${id}" name="${id}">${includeUnfiled ? `<option value="" ${selected ? '' : 'selected'}>未分類</option>` : ''}${folders.map(folder => `<option value="${esc(folder.id)}" ${selected === folder.id ? 'selected' : ''}>${'　'.repeat(Math.max(0, folderDepth(folder.id, state.folders) - 1))}${esc(folder.name)}</option>`).join('')}</select>`;
}

function folderParentDestinations(folder) {
  const descendants = folderDescendants(folder.id, state.folders);
  const currentDepth = folderDepth(folder.id, state.folders);
  const maxRelativeDepth = Math.max(...[...descendants].map(id => folderDepth(id, state.folders) - currentDepth));
  const destinations = [...state.folders]
    .filter(candidate => !descendants.has(candidate.id) && folderDepth(candidate.id, state.folders) + 1 + maxRelativeDepth <= MAX_FOLDERS)
    .sort((a, b) => folderPath(a.id, state.folders).localeCompare(folderPath(b.id, state.folders), 'zh-Hant'));
  return [{ id: null, label: '最上層' }, ...destinations.map(candidate => ({ id: candidate.id, label: folderPath(candidate.id, state.folders) }))];
}

function openBookmarkForm(id = '', withCreateTabs = false) {
  const item = id ? getBookmark(id) : null;
  if (id && (!item || item.deletedAt)) return toast('找不到這筆收藏，請重新整理後再試。', 'error');
  const editing = Boolean(item);
  withCreateTabs = withCreateTabs && !editing;
  let selectedFolderId = state.folders.some(folder => folder.id === item?.folderId) ? item.folderId : null;
  const form = `<form id="bookmarkForm" novalidate>
    <div class="form-field"><label for="bookmarkUrl">網頁網址 <span class="required-mark">必填</span></label><input id="bookmarkUrl" name="url" type="text" maxlength="2048" placeholder="https://example.com" value="${esc(item?.url || '')}" required autocomplete="url"><small class="field-hint">貼上網址即可；未輸入協定時會自動補上 https://。僅接受 HTTP 或 HTTPS。</small><p class="field-error hidden" id="urlError"></p><div class="duplicate-choice hidden" id="duplicateBookmarkChoice" role="status"></div></div>
    <div class="form-field"><label for="bookmarkTitle">網頁名稱</label><input id="bookmarkTitle" name="title" type="text" maxlength="200" placeholder="留白時使用網址網域作為名稱" value="${esc(item?.title || '')}"><small class="field-hint">最多 200 個字元。</small></div>
    <div class="form-row paired-fields"><div class="form-field"><div class="folder-location-label-row"><span class="field-label">資料夾</span><div class="bookmark-folder-actions"><button type="button" class="small-button" id="toggleBookmarkFolderSearch" aria-expanded="false">⌕ 搜尋資料夾</button><button type="button" class="small-button" id="toggleBookmarkFolderCreate" aria-expanded="false">＋ 新增資料夾</button></div></div><button type="button" class="bookmark-folder-current" id="bookmarkFolderCurrent" aria-expanded="false"><span id="bookmarkFolderCurrentName">未分類</span><span aria-hidden="true">⌄</span></button><input type="hidden" id="folderId" name="folderId" value="${esc(selectedFolderId || '')}"><div class="bookmark-folder-picker-panel hidden" id="bookmarkFolderPickerPanel"><input id="bookmarkFolderSearch" type="search" aria-label="搜尋資料夾名稱或路徑" placeholder="輸入名稱或路徑…" autocomplete="off"><div class="bookmark-folder-options" id="bookmarkFolderOptions" role="listbox" aria-label="選擇資料夾"></div></div><div class="bookmark-folder-create-panel hidden" id="bookmarkFolderCreatePanel"><label for="bookmarkFolderNewName">新資料夾名稱</label><div><input id="bookmarkFolderNewName" maxlength="100" placeholder="例如：研究資料"><button type="button" class="small-button" id="createBookmarkFolderButton">建立</button></div></div><small class="field-hint">可到偏好設定管理資料夾。</small></div><div class="form-field"><label for="bookmarkTags">標籤</label><input id="bookmarkTags" name="tags" type="text" value="${esc((item?.tags || []).join(', '))}" placeholder="設計、待讀、參考"><small class="field-hint">逗號分隔，最多 20 個標籤。</small></div></div>
    <div class="form-field"><label for="bookmarkNotes">備註</label><textarea id="bookmarkNotes" name="notes" maxlength="5000" rows="2" placeholder="記下重點或之後想回來看的原因。">${esc(item?.notes || '')}</textarea><small class="field-hint">最多 5,000 個字元。</small></div>
    <label class="favorite-check"><input id="bookmarkFavorite" type="checkbox" ${item?.isFavorite ? 'checked' : ''}><span class="checkmark">★</span><span><strong>加入常用清單</strong><small>顯示在首頁，最多 10 筆。</small></span></label>
    <div class="modal-actions"><button type="button" class="secondary-button" data-action="close">取消</button><button type="submit" class="primary-button" id="saveBookmark">${editing ? '儲存變更' : '新增'}</button></div>
  </form>`;
  const parentId = state.view === 'all' && !state.query && state.folderId && folderDepth(state.folderId, state.folders) < MAX_FOLDERS
    ? state.folderId
    : null;
  const parentFolder = parentId ? getFolder(parentId) : null;
  const folderTitle = parentFolder ? '新增子資料夾' : '新增資料夾';
  const folderHint = parentFolder
    ? `這個子資料夾會建立在「${parentFolder.name}」裡，且只會出現在目前資料夾內。`
    : '新資料夾會建立在最上層。';
  const creationTabs = withCreateTabs ? `<div class="create-mode-tabs" id="createModeTabs" role="tablist" aria-label="選擇新增類型"><button type="button" class="create-mode-tab active" id="createPageTab" role="tab" aria-selected="true" aria-controls="unifiedBookmarkPanel" data-create-mode="page">網頁</button><button type="button" class="create-mode-tab" id="createFolderTab" role="tab" aria-selected="false" aria-controls="unifiedFolderPanel" data-create-mode="folder">資料夾</button></div>` : '';
  const pagePanel = withCreateTabs ? `<div id="unifiedBookmarkPanel" class="create-mode-panel" role="tabpanel" aria-labelledby="createPageTab">${form}</div>` : form;
  const folderPanel = withCreateTabs ? `<div id="unifiedFolderPanel" class="create-mode-panel hidden" role="tabpanel" aria-labelledby="createFolderTab"><form id="unifiedCreateFolderForm"><div class="form-field"><label for="unifiedCreateFolderName">${folderTitle}名稱</label><input id="unifiedCreateFolderName" name="name" maxlength="100" placeholder="例如：研究資料" required></div>${folderIconPicker()}${folderCoverPicker()}<div class="modal-actions"><button type="button" class="secondary-button" data-action="close">取消</button><button type="submit" class="primary-button" id="unifiedCreateFolderSubmit">新增</button></div></form></div>` : '';
  const modalTitle = editing ? '編輯收藏' : '新增網頁';
  const modalDescription = editing ? '更新網址、網頁名稱與整理資訊。' : '加入網址，再選擇資料夾、標籤與備註。';
  showModal(`${modalHeader(editing ? 'EDIT BOOKMARK' : 'SAVE A PAGE', modalTitle, modalDescription)}${creationTabs}${pagePanel}${folderPanel}`, false, true);
  if (withCreateTabs) bindFolderCoverPicker($('#unifiedCreateFolderForm'));
  const setCreateMode = mode => {
    const folderMode = mode === 'folder';
    $('#unifiedBookmarkPanel').classList.toggle('hidden', folderMode);
    $('#unifiedFolderPanel').classList.toggle('hidden', !folderMode);
    $('#createPageTab').classList.toggle('active', !folderMode);
    $('#createPageTab').setAttribute('aria-selected', String(!folderMode));
    $('#createFolderTab').classList.toggle('active', folderMode);
    $('#createFolderTab').setAttribute('aria-selected', String(folderMode));
    $('#modalTitle').textContent = folderMode ? folderTitle : '新增網頁';
    $('#modalTitle').nextElementSibling.textContent = folderMode ? folderHint : '加入網址，再選擇資料夾、標籤與備註。';
    $('#modalTitle').parentElement.querySelector('.modal-kicker').textContent = folderMode ? 'NEW FOLDER' : 'SAVE A PAGE';
  };
  if (withCreateTabs) {
    $('#createModeTabs').addEventListener('click', event => {
      const tab = event.target.closest('[data-create-mode]');
      if (tab) setCreateMode(tab.dataset.createMode);
    });
    $('#unifiedCreateFolderForm').addEventListener('submit', async event => {
      event.preventDefault();
      const button = $('#unifiedCreateFolderSubmit');
      const name = $('#unifiedCreateFolderName').value.trim();
      if (!name) return toast('請輸入資料夾名稱。', 'error');
      const finalName = resolveFolderName(name, parentId);
      if (finalName === null) return;
      const coverSelection = await tryFolderCoverSaveSelection();
      if (!coverSelection) return;
      const iconId = $('#unifiedCreateFolderForm').elements.iconId.value;
      setBusy(button, true, '建立中…');
      try {
        const savedFolderId = await firebaseStore.saveFolder({ name: finalName, parentId, iconId });
        await reload();
        closeModal();
        await finishFolderSave(savedFolderId, coverSelection, parentId ? '子資料夾已建立' : '資料夾已建立');
      } catch (error) {
        setBusy(button, false);
        toast(error.message || '建立資料夾失敗。', 'error');
      }
    });
  }
  const folderDestinations = () => [{ id: null, label: '未分類' }, ...state.folders.map(folder => ({ id: folder.id, label: folderPath(folder.id, state.folders) })).sort((a, b) => a.label.localeCompare(b.label, 'zh-Hant'))];
  const renderBookmarkFolderOptions = () => {
    const query = $('#bookmarkFolderSearch').value.trim().toLocaleLowerCase('zh-Hant');
    const matches = folderDestinations().filter(destination => destination.label.toLocaleLowerCase('zh-Hant').includes(query));
    $('#bookmarkFolderOptions').innerHTML = matches.length
      ? matches.map(destination => `<button type="button" class="bookmark-folder-option ${destination.id === selectedFolderId ? 'selected' : ''}" role="option" aria-selected="${destination.id === selectedFolderId}" data-folder-option="${esc(destination.id || '')}">${esc(destination.label)}${destination.id === selectedFolderId ? '<span aria-hidden="true">✓</span>' : ''}</button>`).join('')
      : '<p class="bookmark-folder-empty">找不到符合的資料夾。</p>';
  };
  const updateBookmarkFolderSelection = () => {
    const selected = folderDestinations().find(destination => destination.id === selectedFolderId);
    $('#folderId').value = selectedFolderId || '';
    $('#bookmarkFolderCurrentName').textContent = selected?.label || '未分類';
    renderBookmarkFolderOptions();
  };
  const setBookmarkFolderPanel = open => {
    $('#bookmarkFolderPickerPanel').classList.toggle('hidden', !open);
    $('#bookmarkFolderCurrent').setAttribute('aria-expanded', String(open));
    $('#toggleBookmarkFolderSearch').setAttribute('aria-expanded', String(open));
    if (open) { renderBookmarkFolderOptions(); $('#bookmarkFolderSearch').focus(); }
    else $('#bookmarkFolderSearch').value = '';
  };
  const toggleBookmarkFolderPicker = () => {
    $('#bookmarkFolderCreatePanel').classList.add('hidden');
    $('#toggleBookmarkFolderCreate').setAttribute('aria-expanded', 'false');
    setBookmarkFolderPanel($('#bookmarkFolderPickerPanel').classList.contains('hidden'));
  };
  updateBookmarkFolderSelection();
  $('#bookmarkFolderCurrent').addEventListener('click', toggleBookmarkFolderPicker);
  $('#toggleBookmarkFolderSearch').addEventListener('click', toggleBookmarkFolderPicker);
  $('#bookmarkFolderSearch').addEventListener('input', renderBookmarkFolderOptions);
  $('#bookmarkFolderOptions').addEventListener('click', event => {
    const option = event.target.closest('[data-folder-option]');
    if (!option) return;
    selectedFolderId = option.dataset.folderOption || null;
    updateBookmarkFolderSelection();
    setBookmarkFolderPanel(false);
  });
  $('#toggleBookmarkFolderCreate').addEventListener('click', event => {
    const panel = $('#bookmarkFolderCreatePanel');
    const open = panel.classList.contains('hidden');
    setBookmarkFolderPanel(false);
    panel.classList.toggle('hidden', !open);
    event.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) $('#bookmarkFolderNewName').focus();
  });
  const createBookmarkFolder = async () => {
    const button = $('#createBookmarkFolderButton');
    const name = $('#bookmarkFolderNewName').value.trim();
    if (!name) return toast('請輸入資料夾名稱。', 'error');
    const finalName = resolveFolderName(name, null);
    if (finalName === null) return;
    const previousIds = new Set(state.folders.map(folder => folder.id));
    setBusy(button, true, '建立中…');
    try {
      await firebaseStore.saveFolder({ name: finalName, parentId: null });
      await reload();
      const created = state.folders.find(folder => !previousIds.has(folder.id));
      if (!created) throw new Error('資料夾已建立，請重新整理後選取。');
      selectedFolderId = created.id;
      updateBookmarkFolderSelection();
      $('#bookmarkFolderNewName').value = '';
      $('#bookmarkFolderCreatePanel').classList.add('hidden');
      $('#toggleBookmarkFolderCreate').setAttribute('aria-expanded', 'false');
      setBusy(button, false);
      toastSynced('資料夾已建立並選為此網頁位置');
    } catch (error) {
      setBusy(button, false);
      toast(error.message || '建立資料夾失敗。', 'error');
    }
  };
  $('#createBookmarkFolderButton').addEventListener('click', createBookmarkFolder);
  $('#bookmarkFolderNewName').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); void createBookmarkFolder(); } });
  $('#bookmarkUrl').addEventListener('input', () => { $('#urlError').classList.add('hidden'); $('#duplicateBookmarkChoice').classList.add('hidden'); $('#bookmarkUrl').setAttribute('aria-invalid', 'false'); approvedDuplicateWarnings.clear(); });
  let approvedDuplicateWarnings = new Set();
  $('#bookmarkForm').addEventListener('submit', async event => {
    event.preventDefault();
    const submit = $('#saveBookmark');
    const urlInput = $('#bookmarkUrl');
    const parsed = normalizeUrlInput(urlInput.value);
    if (!parsed) {
      $('#urlError').textContent = '請輸入有效的 HTTP 或 HTTPS 網址。';
      $('#urlError').classList.remove('hidden');
      urlInput.setAttribute('aria-invalid', 'true');
      urlInput.focus();
      return;
    }
    const title = $('#bookmarkTitle').value.trim() || parsed.hostname;
    const tags = [...new Set($('#bookmarkTags').value.split(/[,，、]/).map(tag => tag.trim()).filter(Boolean))];
    if (title.length > 200) return toast('網頁名稱不可超過 200 個字元。', 'error');
    if (tags.length > 20 || tags.some(tag => tag.length > 50)) return toast('標籤最多 20 個，每個標籤不可超過 50 個字元。', 'error');
    const notes = $('#bookmarkNotes').value;
    if (notes.length > 5000) return toast('備註不可超過 5,000 個字元。', 'error');
    const duplicateUrl = state.bookmarks.find(candidate => candidate.id !== item?.id && candidate.normalizedUrl === parsed.normalizedUrl);
    const duplicateTitle = state.bookmarks.find(candidate => candidate.id !== item?.id && candidate.normalizedUrl !== parsed.normalizedUrl && bookmarkTitleKey(candidate.title) === bookmarkTitleKey(title));
    const warnings = [];
    if (duplicateUrl) warnings.push({ key: `url:${parsed.normalizedUrl}`, item: duplicateUrl, kind: '網址' });
    if (duplicateTitle) warnings.push({ key: `title:${bookmarkTitleKey(title)}:${parsed.normalizedUrl}`, item: duplicateTitle, kind: '網頁名稱' });
    const warning = warnings.find(candidate => !approvedDuplicateWarnings.has(candidate.key));
    if (warning) {
      const { item: duplicate, kind } = warning;
      const location = duplicate.deletedAt ? '回收桶' : duplicate.folderId ? `「${folderPath(duplicate.folderId, state.folders)}」` : '未分類';
      const message = kind === '網址'
        ? `相同網址已收藏於${location}：「${esc(duplicate.title)}」。`
        : `相同網頁名稱已收藏於${location}：「${esc(duplicate.title)}」，但網址不同。`;
      const panel = $('#duplicateBookmarkChoice');
      panel.innerHTML = `<p>${message}你可以查看原收藏，或仍要新增一筆。</p><div class="duplicate-choice-actions"><button type="button" class="small-button" id="viewDuplicateBookmark">查看原收藏</button><button type="button" class="small-button" id="keepDuplicateBookmark">仍要新增</button><button type="button" class="text-link" id="cancelDuplicateBookmark">取消</button></div>`;
      panel.classList.remove('hidden');
      $('#viewDuplicateBookmark').addEventListener('click', () => { closeModal(); switchView(duplicate.deletedAt ? 'trash' : 'all', duplicate.deletedAt ? null : duplicate.folderId); });
      $('#keepDuplicateBookmark').addEventListener('click', () => { approvedDuplicateWarnings.add(warning.key); $('#bookmarkForm').requestSubmit(); });
      $('#cancelDuplicateBookmark').addEventListener('click', () => panel.classList.add('hidden'));
      return;
    }
    const isFavorite = $('#bookmarkFavorite').checked;
    if (isFavorite && !item?.isFavorite && favoriteBookmarks().length >= MAX_FAVORITES) return toast('常用清單最多 10 筆，請先移出一筆。', 'error');
    const data = { url: parsed.url, normalizedUrl: parsed.normalizedUrl, title, folderId: selectedFolderId, tags, notes, isFavorite, favoriteOrder: isFavorite ? (item?.favoriteOrder ?? favoriteBookmarks().length) : null, source: item?.source || 'manual' };
    setBusy(submit, true, '儲存中…');
    try {
      if (editing) await firebaseStore.updateBookmark(item.id, data); else await firebaseStore.addBookmark(data);
      await reload();
      closeModal();
      toastSynced(editing ? '收藏已更新' : '已成功新增收藏');
    } catch (error) {
      setBusy(submit, false);
      toast(error.message || '儲存失敗，表單內容仍保留，請重試。', 'error');
    }
  });
}

function openSearchFilters() {
  showModal(`${modalHeader('SEARCH SCOPE', '搜尋篩選', '選擇上方關鍵字要比對的內容類別。')}<form id="searchFiltersForm"><div class="search-filter-group"><strong>搜尋欄位</strong><small>可分別設定資料夾與子資料夾。</small></div><label class="search-filter-check"><input id="searchFieldTitle" type="checkbox" ${state.searchFields.title ? 'checked' : ''}><span>網頁名稱</span></label><label class="search-filter-check"><input id="searchFieldUrl" type="checkbox" ${state.searchFields.url ? 'checked' : ''}><span>網址</span></label><label class="search-filter-check"><input id="searchFieldFolder" type="checkbox" ${state.searchFields.folder ? 'checked' : ''}><span>資料夾</span></label><label class="search-filter-check"><input id="searchFieldSubfolder" type="checkbox" ${state.searchFields.subfolder ? 'checked' : ''}><span>子資料夾</span></label><label class="search-filter-check"><input id="searchFieldTag" type="checkbox" ${state.searchFields.tag ? 'checked' : ''}><span>標籤</span></label><label class="search-filter-check"><input id="searchFieldNotes" type="checkbox" ${state.searchFields.notes ? 'checked' : ''}><span>備註</span></label><div class="modal-actions"><button class="secondary-button" id="clearSearchFilters" type="button">重設</button><button class="primary-button" type="submit">套用篩選</button></div></form>`);
  $('#searchFiltersForm').addEventListener('submit', event => {
    event.preventDefault();
    const searchFields = { title: $('#searchFieldTitle').checked, url: $('#searchFieldUrl').checked, folder: $('#searchFieldFolder').checked, subfolder: $('#searchFieldSubfolder').checked, tag: $('#searchFieldTag').checked, notes: $('#searchFieldNotes').checked };
    if (!Object.values(searchFields).some(Boolean)) return toast('請至少選擇一個搜尋欄位。', 'error');
    state.searchFields = searchFields;
    clearSelection();
    closeModal();
    render();
  });
  $('#clearSearchFilters').addEventListener('click', () => {
    resetSearchFilters();
    clearSelection();
    closeModal();
    render();
  });
}
function openFolderManager(parentId = null) {
  if (parentId && (!getFolder(parentId) || folderDepth(parentId, state.folders) >= 2)) parentId = null;
  const parentName = parentId ? getFolder(parentId).name : '';
  const rows = [];
  const appendFolders = parentId => state.folders.filter(folder => folder.parentId === parentId).sort((a, b) => a.sortOrder - b.sortOrder).forEach(folder => { rows.push(folder); appendFolders(folder.id); });
  appendFolders(null);
  const rowMarkup = rows.map(folder => {
    return `<div class="folder-manager-row" data-folder-manager-row data-folder-search="${esc(`${folder.name} ${folderPath(folder.id, state.folders)}`)}"><span class="folder-manager-path"><span><span class="folder-manager-icon${folderIconClass(getFolderIconId(folder))}" aria-hidden="true">${folderIconForFolder(folder)}</span>${folder.parentId ? '↳ ' : ''}${esc(folder.name)}</span><small title="只計算直接放在此資料夾的收藏，不包含子資料夾內的網頁。">${esc(folderPath(folder.id, state.folders))} · 收藏 ${countInFolder(folder.id)} 筆</small></span><div class="folder-row-actions"><button class="small-button" type="button" data-folder-edit-id="${esc(folder.id)}">編輯</button></div></div>`;
  }).join('');
  const creationTitle = parentId ? `在「${parentName}」內新增子資料夾` : '新資料夾會建立在最上層。';
  showModal(`${modalHeader('ORGANIZE', '管理資料夾', `${creationTitle} 可搜尋名稱或路徑；按「編輯」可改名、換圖示、設定封面或刪除。`)}<form id="newFolderForm" class="new-folder-form"><div class="form-field"><label for="newFolderName">資料夾名稱</label><input id="newFolderName" name="name" maxlength="100" placeholder="例如：研究資料" required></div>${folderIconPicker()}${folderCoverPicker()}<button type="submit" class="primary-button">新增</button></form><label class="folder-manager-search"><span class="search-icon" aria-hidden="true">⌕</span><input id="folderManagerSearch" type="search" placeholder="搜尋資料夾名稱或路徑…" autocomplete="off" aria-label="搜尋資料夾名稱或路徑"><small id="folderManagerCount">共 ${rows.length} 個</small></label><div class="folder-manager-list">${rowMarkup || '<p class="quiet-empty" id="folderManagerEmpty">尚未建立資料夾。</p>'}<p class="quiet-empty hidden" id="folderManagerNoResults">找不到符合名稱或路徑的資料夾。</p></div>` , true);
  bindFolderCoverPicker($('#newFolderForm'));
  $('#newFolderForm').addEventListener('submit', async event => {
    event.preventDefault();
    const name = $('#newFolderName').value.trim();
    if (!name) return toast('請輸入資料夾名稱。', 'error');
    const finalName = resolveFolderName(name, parentId);
    if (finalName === null) return;
    const coverSelection = await tryFolderCoverSaveSelection();
    if (!coverSelection) return;
    const iconId = $('#newFolderForm').elements.iconId.value;
    try { const savedFolderId = await firebaseStore.saveFolder({ name: finalName, parentId, iconId }); await reload(); await finishFolderSave(savedFolderId, coverSelection, parentId ? '子資料夾已建立' : '資料夾已建立'); openFolderManager(parentId); }
    catch (error) { toast(error.message, 'error'); }
  });
  $('#modal').querySelectorAll('[data-folder-edit-id]').forEach(button => {
    button.addEventListener('click', () => openFolderEditDialog(button.dataset.folderEditId, { returnToManager: true, managerParentId: parentId }));
  });
  const folderRows = [...$('#modal').querySelectorAll('[data-folder-manager-row]')];
  $('#folderManagerSearch').addEventListener('input', event => {
    const query = event.target.value.trim().toLocaleLowerCase('zh-Hant');
    let visibleCount = 0;
    folderRows.forEach(row => {
      const matches = !query || row.dataset.folderSearch.toLocaleLowerCase('zh-Hant').includes(query);
      row.classList.toggle('hidden', !matches);
      if (matches) visibleCount += 1;
    });
    $('#folderManagerEmpty')?.classList.toggle('hidden', Boolean(query));
    $('#folderManagerNoResults').classList.toggle('hidden', !query || visibleCount > 0);
    $('#folderManagerCount').textContent = query ? `${visibleCount} 個符合` : `共 ${folderRows.length} 個`;
  });
}

function openFolderEditDialog(id, returnContext = {}) {
  const folder = getFolder(id);
  if (!folder) return toast('找不到這個資料夾，請重新整理後再試。', 'error');
  const destinations = folderParentDestinations(folder);
  showModal(`${modalHeader('EDIT FOLDER', '編輯資料夾', '可更新名稱、位置、圖示或封面，也可以移轉內容或連同內容一起刪除。')}<form id="editFolderForm"><div class="form-field"><label for="editFolderName">資料夾名稱</label><input id="editFolderName" name="name" maxlength="100" value="${esc(folder.name)}" required></div><div class="form-field"><div class="folder-location-label-row"><label for="editFolderParent">資料夾位置</label><button type="button" class="small-button" id="toggleFolderParentSearch" aria-expanded="false">⌕ 搜尋位置</button></div><input id="editFolderParentSearch" class="hidden" type="search" aria-label="搜尋資料夾位置" placeholder="搜尋資料夾名稱或路徑…" autocomplete="off"><select id="editFolderParent" name="parentId">${destinationOptions(destinations, folder.parentId)}</select><small class="field-hint">資料夾最多兩層；移動後，裡面的子資料夾會一起保留。</small></div>${folderIconPicker(getFolderIconId(folder))}${folderCoverPicker(folder.id)}<div class="modal-actions folder-edit-actions"><button type="button" class="secondary-button" data-action="close">取消</button><button type="button" class="small-button destructive" data-action="folder-delete" data-id="${esc(folder.id)}">刪除資料夾</button><button type="submit" class="primary-button" id="saveFolderButton">儲存變更</button></div></form>`, true);
  bindFolderCoverPicker($('#editFolderForm'), folder.id);
  bindDestinationSearch('editFolderParentSearch', 'editFolderParent', destinations, 'saveFolderButton');
  $('#toggleFolderParentSearch').addEventListener('click', event => {
    const search = $('#editFolderParentSearch');
    const expanded = search.classList.contains('hidden');
    search.classList.toggle('hidden', !expanded);
    event.currentTarget.setAttribute('aria-expanded', String(expanded));
    event.currentTarget.textContent = expanded ? '收起搜尋' : '⌕ 搜尋位置';
    if (expanded) search.focus();
    else { search.value = ''; search.dispatchEvent(new Event('input')); }
  });
  $('#editFolderForm').addEventListener('submit', async event => {
    event.preventDefault();
    if ($('#editFolderParent').disabled) return;
    const button = event.submitter;
    const name = $('#editFolderName').value.trim();
    if (!name) return toast('請輸入資料夾名稱。', 'error');
    const parentId = $('#editFolderParent').value || null;
    const finalName = resolveFolderName(name, parentId, id);
    if (finalName === null) return;
    const coverSelection = await tryFolderCoverSaveSelection(id);
    if (!coverSelection) return;
    const iconId = $('#editFolderForm').elements.iconId.value;
    setBusy(button, true, '儲存中…');
    try {
      const savedFolderId = await firebaseStore.saveFolder({ id, name: finalName, parentId, iconId });
      await reload();
      await finishFolderSave(savedFolderId, coverSelection, '資料夾已更新', id);
      if (returnContext.returnToManager) openFolderManager(returnContext.managerParentId || null);
      else closeModal();
    } catch (error) {
      setBusy(button, false);
      toast(error.message || '更新資料夾失敗。', 'error');
    }
  });
}

function openCreateFolderDialog(parentId = null) {
  if (parentId && (!getFolder(parentId) || folderDepth(parentId, state.folders) >= 2)) return toast('這個位置已達資料夾層級上限。', 'error');
  const parentName = parentId ? getFolder(parentId).name : '';
  const title = parentId ? '新增子資料夾' : '新增資料夾';
  const description = parentId ? `這個子資料夾會建立在「${parentName}」裡，且只會出現在目前資料夾內。` : '新資料夾會建立在最上層。';
  showModal(`${modalHeader('NEW FOLDER', title, description)}<form id="createFolderForm"><div class="form-field"><label for="createFolderName">資料夾名稱</label><input id="createFolderName" name="name" maxlength="100" placeholder="例如：研究資料" required></div>${folderIconPicker()}${folderCoverPicker()}<div class="modal-actions"><button type="button" class="secondary-button" data-action="close">取消</button><button type="submit" class="primary-button">新增</button></div></form>`, true);
  bindFolderCoverPicker($('#createFolderForm'));
  $('#createFolderForm').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.submitter;
    const name = $('#createFolderName').value.trim();
    if (!name) return toast('請輸入資料夾名稱。', 'error');
    const finalName = resolveFolderName(name, parentId);
    if (finalName === null) return;
    const coverSelection = await tryFolderCoverSaveSelection();
    if (!coverSelection) return;
    const iconId = $('#createFolderForm').elements.iconId.value;
    setBusy(button, true, '建立中…');
    try {
      const savedFolderId = await firebaseStore.saveFolder({ name: finalName, parentId, iconId });
      await reload();
      closeModal();
      await finishFolderSave(savedFolderId, coverSelection, parentId ? '子資料夾已建立' : '資料夾已建立');
    } catch (error) {
      setBusy(button, false);
      toast(error.message || '建立資料夾失敗。', 'error');
    }
  });
}

function sortedFolderBookmarks(folderId) {
  return activeBookmarks()
    .filter(item => item.folderId === folderId)
    .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'zh-Hant'));
}

function folderShareBookmark(item, options) {
  const normalized = normalizeUrlInput(item.url);
  const title = options.includeTitles ? item.title || normalized?.url || item.url : item.url;
  const link = normalized ? `<a href="${esc(normalized.url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>` : `<span>${esc(title)}</span>`;
  const tags = options.includeTags && (item.tags || []).length ? `<div class="tags">${item.tags.map(tag => `<span>${esc(tag)}</span>`).join('')}</div>` : '';
  const notes = options.includeNotes && item.notes ? `<p>${esc(item.notes)}</p>` : '';
  return `<li>${link}${tags}${notes}</li>`;
}

function folderShareSection(folder, options, coverDataUrls = new Map(), isRoot = false) {
  const bookmarks = sortedFolderBookmarks(folder.id);
  const bookmarkList = bookmarks.length ? `<ul>${bookmarks.map(item => folderShareBookmark(item, options)).join('')}</ul>` : '<p class="empty">這個資料夾沒有直接收藏的網頁。</p>';
  const children = childFolders(folder.id).map(child => folderShareSection(child, options, coverDataUrls)).join('');
  const heading = options.includeFolderStructure && !isRoot ? `<h2>${esc(folderIconEmoji(folder))} ${esc(folder.name)}</h2>` : '';
  const coverDataUrl = options.includeCovers && options.includeFolderStructure ? coverDataUrls.get(folder.id) : null;
  const cover = coverDataUrl ? `<img class="folder-cover-image" src="${esc(coverDataUrl)}" alt="${esc(folder.name)} 資料夾封面">` : '';
  return `<section class="folder">${cover}${heading}${bookmarkList}${children}</section>`;
}

function folderShareContent(folder, options, coverDataUrls = new Map()) {
  if (options.includeFolderStructure) return folderShareSection(folder, options, coverDataUrls, true);
  const includedIds = folderDescendants(folder.id, state.folders);
  const bookmarks = activeBookmarks().filter(item => item.folderId && includedIds.has(item.folderId)).sort((a, b) => (a.title || a.url).localeCompare(b.title || b.url, 'zh-Hant'));
  return bookmarks.length ? `<section class="folder"><ul>${bookmarks.map(item => folderShareBookmark(item, options)).join('')}</ul></section>` : '<section class="folder"><p class="empty">這個資料夾沒有網頁。</p></section>';
}

function bookmarkHtmlEntry(item, options) {
  const normalized = normalizeUrlInput(item.url);
  if (!normalized) return '';
  const title = options.includeTitles ? item.title || normalized.url : normalized.url;
  return `<DT><A HREF="${esc(normalized.url)}">${esc(title)}</A>`;
}

function bookmarkHtmlFolder(folder, options) {
  const bookmarks = sortedFolderBookmarks(folder.id).map(item => bookmarkHtmlEntry(item, options)).filter(Boolean);
  const children = childFolders(folder.id).map(child => bookmarkHtmlFolder(child, options));
  const entries = [...bookmarks, ...children].join('\n');
  return `<DT><H3>${esc(folder.name)}</H3>\n<DL><p>${entries ? `\n${entries}\n` : ''}</DL><p>`;
}

function bookmarkHtmlContent(folder, options) {
  if (options.includeFolderStructure) return bookmarkHtmlFolder(folder, options);
  const includedIds = folderDescendants(folder.id, state.folders);
  return activeBookmarks().filter(item => item.folderId && includedIds.has(item.folderId))
    .sort((a, b) => (a.title || a.url).localeCompare(b.title || b.url, 'zh-Hant'))
    .map(item => bookmarkHtmlEntry(item, options)).filter(Boolean).join('\n');
}

function openFolderExportDialog(id) {
  const folder = getFolder(id);
  if (!folder) return;
  const descendants = folderDescendants(id, state.folders);
  const bookmarkCount = activeBookmarks().filter(item => item.folderId && descendants.has(item.folderId)).length;
  const folderCount = descendants.size;
  const coverCount = [...descendants].filter(folderId => folderCoverBlobs.has(folderId)).length;
  showModal(`${modalHeader('EXPORT FOLDER', '匯出資料夾', `「${folder.name}」及其子資料夾，共 ${folderCount} 個資料夾、${bookmarkCount} 個網頁。`)}<fieldset class="folder-export-content-options"><legend>選擇要放進匯出檔案的內容</legend><label class="folder-export-check"><input id="exportIncludeFolders" type="checkbox" checked><span><strong>資料夾名稱與層級</strong><small>取消後只列出網址，不顯示資料夾名稱。</small></span></label><label class="folder-export-check"><input id="exportIncludeTitles" type="checkbox" checked><span><strong>網頁名稱</strong><small>取消後以網址作為連結文字。</small></span></label><label class="folder-export-check"><input id="exportIncludeTags" type="checkbox" checked><span><strong>標籤</strong><small>分享頁與拾頁搬移檔可保留。</small></span></label><label class="folder-export-check"><input id="exportIncludeNotes" type="checkbox" checked><span><strong>備註</strong><small>分享頁與拾頁搬移檔可保留。</small></span></label><label class="folder-export-check"><input id="exportIncludeCovers" type="checkbox" checked><span><strong>資料夾封面圖片</strong><small>只放入分享頁 HTML；會嵌入 ${coverCount} 張封面，不包含原圖。</small></span></label></fieldset><div class="folder-export-options"><button type="button" class="folder-export-option" data-action="folder-export-share" data-id="${esc(id)}"><span class="folder-export-icon" aria-hidden="true">▤</span><strong>分享頁 HTML</strong><small>用瀏覽器開啟，支援網頁名稱、標籤、備註、封面與資料夾層級。</small><span class="folder-export-cta">下載分享頁　↗</span></button><button type="button" class="folder-export-option" data-action="folder-export-bookmarks" data-id="${esc(id)}"><span class="folder-export-icon" aria-hidden="true">▣</span><strong>瀏覽器書籤 HTML</strong><small>可匯入 Chrome、Edge 或拾頁；只支援網頁名稱、網址與資料夾層級。</small><span class="folder-export-cta">下載書籤檔　↗</span></button><button type="button" class="folder-export-option" data-action="folder-export-transfer" data-id="${esc(id)}"><span class="folder-export-icon" aria-hidden="true">⇄</span><strong>拾頁搬移檔</strong><small>可在另一個拾頁帳號選擇匯入資料；支援資料夾、標籤與備註，不包含封面。</small><span class="folder-export-cta">下載搬移檔　↗</span></button></div><p class="folder-export-note">預設包含全部內容；取消勾選的資料不會放進檔案。搬移檔只用於匯入拾頁，不會自動改動其他帳號。</p>`, true);
}

function folderExportOptions() {
  return {
    includeFolderStructure: $('#exportIncludeFolders')?.checked ?? true,
    includeTitles: $('#exportIncludeTitles')?.checked ?? true,
    includeTags: $('#exportIncludeTags')?.checked ?? true,
    includeNotes: $('#exportIncludeNotes')?.checked ?? true,
    includeCovers: $('#exportIncludeCovers')?.checked ?? true,
  };
}

async function downloadFolderExport(id, format, options = { includeFolderStructure: true, includeTitles: true, includeTags: true, includeNotes: true, includeCovers: true }) {
  const folder = getFolder(id);
  if (!folder) return toast('找不到要匯出的資料夾。', 'error');
  const exportName = options.includeFolderStructure ? folder.name : '網頁連結';
  const safeName = (exportName || '資料夾').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '-').replace(/\s+/g, ' ').replace(/[. ]+$/g, '').slice(0, 80) || '資料夾';
  let markup;
  let suffix;
  const coverDataUrls = new Map();
  if (format === 'share') {
    suffix = '分享頁';
    const descendants = folderDescendants(id, state.folders);
    const bookmarkCount = activeBookmarks().filter(item => item.folderId && descendants.has(item.folderId)).length;
    const title = options.includeFolderStructure ? folder.name : '網頁連結';
    const heading = options.includeFolderStructure ? `${esc(folderIconEmoji(folder))} ${esc(folder.name)}` : '網頁連結';
    const description = options.includeFolderStructure ? `包含 ${descendants.size} 個資料夾與 ${bookmarkCount} 個網頁` : `共 ${bookmarkCount} 個網址`;
    if (options.includeCovers && options.includeFolderStructure) {
      try {
        for (const folderId of descendants) {
          const coverBlob = folderCoverBlobs.get(folderId);
          if (coverBlob) coverDataUrls.set(folderId, await blobToDataUrl(coverBlob));
        }
      } catch (error) {
        return toast(error.message || '封面圖片無法加入分享頁。', 'error');
      }
    }
    markup = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}｜拾頁資料夾分享</title><style>*{box-sizing:border-box}body{margin:0;padding:28px 16px;background:#f5f7f3;color:#263a30;font:16px/1.65 system-ui,-apple-system,"Noto Sans TC",sans-serif}main{width:min(100%,880px);margin:auto}.page-header{margin-bottom:20px;padding:24px;border:1px solid #e2e9e1;border-radius:16px;background:#fff}.page-header p{margin:0;color:#789083;font-size:13px}.page-header h1{margin:5px 0;font-size:28px}.folder{margin:14px 0;padding:18px;border:1px solid #e2e9e1;border-radius:12px;background:#fff}.folder .folder{margin:12px 0 0 14px;background:#fbfcfa}.folder h2{margin:0 0 10px;font-size:19px}.folder-cover-image{display:block;width:100%;max-height:180px;margin:0 0 12px;border-radius:9px;object-fit:cover}.folder ul{display:grid;gap:8px;margin:0;padding:0;list-style:none}.folder li{padding:10px 12px;border-radius:8px;background:#f7f9f6}.folder a{color:#285c47;font-weight:600;text-decoration:none;overflow-wrap:anywhere}.folder a:hover{text-decoration:underline}.tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}.tags span{padding:1px 8px;border-radius:20px;background:#e9f0e9;color:#58705d;font-size:12px}.folder li p{margin:5px 0 0;color:#738078;font-size:14px;white-space:pre-wrap}.empty{margin:0;color:#89958d;font-size:14px}.footer{margin:20px 0;color:#8b978f;text-align:center;font-size:12px}@media(max-width:520px){body{padding:16px 10px}.page-header,.folder{padding:14px}.folder .folder{margin-left:5px}.page-header h1{font-size:23px}}</style></head><body><main><header class="page-header"><p>由拾頁匯出的資料夾</p><h1>${heading}</h1><p>${description}</p></header>${folderShareContent(folder, options, coverDataUrls)}<p class="footer">以拾頁匯出 · 網頁連結由原網站提供</p></main></body></html>`;
  } else {
    suffix = '書籤';
    markup = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>拾頁匯出的書籤</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${bookmarkHtmlContent(folder, options)}\n</DL><p>`;
  }
  const blob = new Blob(['\ufeff', markup], { type: 'text/html;charset=utf-8' });
  const fileName = `${safeName}-${suffix}.html`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  closeModal();
  const descendants = folderDescendants(id, state.folders);
  const count = activeBookmarks().filter(item => item.folderId && descendants.has(item.folderId)).length;
  toast(`已匯出「${folder.name}」資料夾，共 ${count} 個網頁。`);
}

function downloadFolderTransfer(id, options = folderExportOptions()) {
  const folder = getFolder(id);
  if (!folder) return toast('找不到要匯出的資料夾。', 'error');
  const descendants = folderDescendants(id, state.folders);
  const folders = options.includeFolderStructure
    ? state.folders.filter(item => descendants.has(item.id)).sort((a, b) => folderDepth(a.id, state.folders) - folderDepth(b.id, state.folders) || compareFolderOrder(a, b))
    : [];
  const keys = new Map(folders.map((item, index) => [item.id, `f${index + 1}`]));
  const transfer = {
    format: 'shiye-folder-transfer',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      folders: folders.map(item => ({
        key: keys.get(item.id),
        parentKey: item.id === id || !keys.has(item.parentId) ? null : keys.get(item.parentId),
        name: item.name,
        iconId: getFolderIconId(item),
      })),
      bookmarks: activeBookmarks()
        .filter(item => item.folderId && descendants.has(item.folderId))
        .map((item, index) => ({
          key: `b${index + 1}`,
          folderKey: options.includeFolderStructure ? keys.get(item.folderId) || null : null,
          title: options.includeTitles ? item.title || item.url : item.url,
          url: item.url,
          tags: options.includeTags ? [...(item.tags || [])] : [],
          notes: options.includeNotes ? item.notes || '' : '',
        })),
    },
  };
  const safeName = folder.name.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '-').replace(/\s+/g, ' ').replace(/[. ]+$/g, '').slice(0, 80) || '資料夾';
  const blob = new Blob([JSON.stringify(transfer, null, 2)], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `${safeName}-拾頁搬移檔.json`;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  closeModal();
  toast(`已匯出「${folder.name}」搬移檔：${transfer.data.folders.length} 個資料夾、${transfer.data.bookmarks.length} 個網頁。`);
}

function openFolderDelete(id) {
  const folder = getFolder(id);
  if (!folder) return;
  const descendants = folderDescendants(id, state.folders);
  const contents = state.bookmarks.filter(item => item.folderId && descendants.has(item.folderId));
  const children = childFolders(id);
  const possibleDestinations = folderDeleteDestinations([id]);
  if (!possibleDestinations.length) return toast('目前無法安全移轉這些子資料夾；請先處理目的地的同名資料夾。', 'error');
  const canMoveContents = possibleDestinations.length > 0;
  const descendantCount = descendants.size - 1;
  showModal(`${modalHeader('DELETE FOLDER', `刪除「${folder.name}」？`, '選擇移轉內容，或永久刪除資料夾內的所有內容。')}<div class="transfer-summary"><strong>${contents.length} 筆收藏 · ${descendantCount} 個子資料夾</strong><span>${canMoveContents ? '' : '目前沒有可移轉的位置。 ' }刪除所有內容會永久刪除網頁和子資料夾，無法還原。</span></div><form id="deleteFolderForm"><label class="folder-delete-choice"><input type="radio" name="folderDeleteMode" value="move" ${canMoveContents ? 'checked' : 'disabled'}><span><strong>移轉內容</strong><small>保留網頁和子資料夾，並選擇移轉位置。</small></span></label><div class="form-field folder-delete-destination ${canMoveContents ? '' : 'hidden'}" id="folderDeleteDestinationField"><label for="folderDestination">移轉到</label><select id="folderDestination" ${canMoveContents ? '' : 'disabled'}>${destinationOptions(possibleDestinations)}</select></div><label class="folder-delete-choice"><input type="radio" name="folderDeleteMode" value="delete"><span><strong>刪除所有內容</strong><small>永久刪除 ${contents.length} 筆收藏、${descendantCount} 個子資料夾，以及「${esc(folder.name)}」。此操作無法還原。</small></span></label><div class="modal-actions"><button type="button" class="secondary-button" data-action="folder-manager">取消</button><button type="submit" class="primary-button ${canMoveContents ? '' : 'destructive-button'}" id="confirmFolderDelete" ${canMoveContents ? '' : 'disabled'}>${canMoveContents ? '移轉並刪除資料夾' : '請先選擇刪除方式'}</button></div></form>`);
  $('#deleteFolderForm').querySelectorAll('[name="folderDeleteMode"]').forEach(option => option.addEventListener('change', () => {
    const deleteContents = $('#deleteFolderForm').elements.folderDeleteMode.value === 'delete';
    $('#folderDeleteDestinationField').classList.toggle('hidden', deleteContents || !canMoveContents);
    $('#confirmFolderDelete').textContent = deleteContents ? '永久刪除資料夾與內容' : '移轉並刪除資料夾';
    $('#confirmFolderDelete').classList.toggle('destructive-button', deleteContents);
    $('#confirmFolderDelete').disabled = !deleteContents && !canMoveContents;
  }));
  $('#deleteFolderForm').addEventListener('submit', async event => {
    event.preventDefault();
    const deleteContents = $('#deleteFolderForm').elements.folderDeleteMode.value === 'delete';
    if (deleteContents && !window.confirm(`確定永久刪除「${folder.name}」及其中 ${contents.length} 筆收藏與 ${descendantCount} 個子資料夾嗎？此操作無法還原。`)) return;
    const button = $('#confirmFolderDelete');
    setBusy(button, true, deleteContents ? '刪除中…' : '移轉中…');
    try {
      if (deleteContents) await firebaseStore.deleteFolderAndContents(id);
      else await firebaseStore.deleteFolder(id, $('#folderDestination').value || null);
      await reload();
      closeModal();
      toastSynced(deleteContents ? `已永久刪除資料夾與 ${contents.length} 筆收藏` : '內容已移轉，資料夾已刪除');
    } catch (error) {
      setBusy(button, false);
      toast(error.message, 'error');
    }
  });
}

function bulkFolderDescendants(ids) {
  return new Set(ids.flatMap(folderId => [...folderDescendants(folderId, state.folders)]));
}

function folderMoveDestinations(ids) {
  const folders = ids.map(getFolder).filter(Boolean);
  if (!folders.length) return [];
  const parentId = folders[0].parentId || null;
  const selectedIds = new Set(folders.map(folder => folder.id));
  const descendants = bulkFolderDescendants([...selectedIds]);
  const targetDepthFor = destination => destination ? folderDepth(destination.id, state.folders) : 0;
  const maxSubtreeDepth = Math.max(...folders.map(folder => {
    const subtree = folderDescendants(folder.id, state.folders);
    return Math.max(...[...subtree].map(folderId => folderDepth(folderId, state.folders) - folderDepth(folder.id, state.folders)));
  }));
  const candidates = [{ id: null, label: '未分類（最上層）' }, ...state.folders.map(folder => ({ id: folder.id, label: folderPath(folder.id, state.folders) }))];
  return candidates.filter(destination => {
    if ((destination.id || null) === parentId || (destination.id && descendants.has(destination.id))) return false;
    const targetDepth = targetDepthFor(destination);
    if (targetDepth + 1 + maxSubtreeDepth > MAX_FOLDERS) return false;
    return !state.folders.some(sibling => sibling.parentId === (destination.id || null) && !selectedIds.has(sibling.id) && folders.some(folder => folder.name.toLocaleLowerCase() === sibling.name.toLocaleLowerCase()));
  });
}

function folderDeleteDestinations(ids) {
  const folders = ids.map(getFolder).filter(Boolean);
  if (!folders.length) return [];
  const selectedIds = new Set(folders.map(folder => folder.id));
  const descendants = bulkFolderDescendants([...selectedIds]);
  const hasChildren = state.folders.some(folder => selectedIds.has(folder.parentId));
  const directChildren = state.folders.filter(folder => selectedIds.has(folder.parentId));
  const childNames = directChildren.map(folder => folder.name.toLocaleLowerCase());
  if (new Set(childNames).size !== childNames.length) return [];
  const candidates = [{ id: null, label: '未分類（根目錄）' }, ...state.folders.map(folder => ({ id: folder.id, label: folderPath(folder.id, state.folders) }))];
  return candidates.filter(destination => {
    if (destination.id && descendants.has(destination.id)) return false;
    if (hasChildren && (destination.id ? folderDepth(destination.id, state.folders) : 0) >= MAX_FOLDERS) return false;
    return !state.folders.some(sibling => sibling.parentId === (destination.id || null) && !selectedIds.has(sibling.id) && directChildren.some(child => child.name.toLocaleLowerCase() === sibling.name.toLocaleLowerCase()));
  });
}

function destinationOptions(destinations, selectedId = undefined) {
  return destinations.map(destination => `<option value="${esc(destination.id || '')}" ${selectedId !== undefined && (destination.id || '') === (selectedId || '') ? 'selected' : ''}>${esc(destination.label)}</option>`).join('');
}

function bindDestinationSearch(searchId, selectId, destinations, submitId) {
  const search = $(`#${searchId}`);
  const select = $(`#${selectId}`);
  const submit = $(`#${submitId}`);
  let selectedValue = select.value;
  const filterOptions = () => {
    const query = search.value.trim().toLocaleLowerCase('zh-Hant');
    const matches = destinations.filter(destination => destination.label.toLocaleLowerCase('zh-Hant').includes(query));
    if (!matches.length) {
      select.innerHTML = '<option value="">找不到符合的資料夾</option>';
      select.disabled = true;
      if (submit) submit.disabled = true;
      return;
    }
    const keepSelection = matches.some(destination => (destination.id || '') === selectedValue);
    const retainedSelection = !keepSelection && destinations.some(destination => (destination.id || '') === selectedValue)
      ? destinations.filter(destination => (destination.id || '') === selectedValue).map(destination => `<option value="${esc(destination.id || '')}" selected hidden>${esc(destination.label)}</option>`).join('')
      : '';
    select.innerHTML = `${retainedSelection}${destinationOptions(matches, keepSelection ? selectedValue : undefined)}`;
    if (keepSelection || retainedSelection) select.value = selectedValue;
    else selectedValue = select.value;
    select.disabled = false;
    if (submit) submit.disabled = false;
  };
  search.addEventListener('input', filterOptions);
  select.addEventListener('change', () => { selectedValue = select.value; });
}

function openBulkMoveBookmarks() {
  const ids = [...state.selectedBookmarkIds];
  if (!ids.length) return;
  const destinations = [{ id: null, label: '未分類（根目錄）' }, ...state.folders.map(folder => ({ id: folder.id, label: folderPath(folder.id, state.folders) }))];
  showModal(`${modalHeader('MOVE SELECTED PAGES', `移動 ${ids.length} 個網頁`, '搜尋資料夾名稱或路徑，再選擇要移入的位置。')}<form id="bulkMoveBookmarksForm"><div class="form-field"><label for="bulkBookmarkDestinationSearch">搜尋資料夾</label><input id="bulkBookmarkDestinationSearch" type="search" placeholder="輸入名稱或路徑…" autocomplete="off"></div><div class="form-field"><label for="bulkBookmarkDestination">移動到</label><select id="bulkBookmarkDestination">${destinationOptions(destinations)}</select></div><div class="modal-actions"><button type="button" class="secondary-button" data-action="close">取消</button><button type="submit" class="primary-button" id="bulkBookmarkMoveSubmit">移動網頁</button></div></form>`);
  bindDestinationSearch('bulkBookmarkDestinationSearch', 'bulkBookmarkDestination', destinations, 'bulkBookmarkMoveSubmit');
  $('#bulkMoveBookmarksForm').addEventListener('submit', async event => {
    event.preventDefault();
    if ($('#bulkBookmarkDestination').disabled) return;
    const button = event.submitter;
    const destinationId = $('#bulkBookmarkDestination').value || null;
    const previousLocations = ids.map(id => ({ id, folderId: getBookmark(id)?.folderId || null }));
    const changed = previousLocations.some(position => position.folderId !== destinationId);
    setBusy(button, true, '移動中…');
    try {
      await firebaseStore.moveBookmarks(ids, destinationId);
      clearSelection(true);
      await reload();
      closeModal();
      if (changed) {
        toastSyncedWithUndo(`已移動 ${ids.length} 個網頁`, async () => {
          await firebaseStore.undoBookmarkMoves(previousLocations, destinationId);
          await reload();
        });
      } else toastSynced(`已移動 ${ids.length} 個網頁`);
    }
    catch (error) { setBusy(button, false); toast(error.message || '移動網頁失敗。', 'error'); }
  });
}

function openBulkTrashBookmarks() {
  const ids = [...state.selectedBookmarkIds];
  if (!ids.length) return;
  showModal(`${modalHeader('MOVE TO TRASH', `將 ${ids.length} 個網頁移至回收桶？`, '網頁會保留 30 天，期間可以還原。')}<div class="modal-actions"><button class="secondary-button" data-action="close">取消</button><button class="primary-button destructive-button" data-action="confirm-bulk-trash">移至回收桶</button></div>`);
}

function openBulkMoveFolders() {
  const ids = [...state.selectedFolderIds];
  if (!ids.length) return;
  const destinations = folderMoveDestinations(ids);
  const destinationSelect = destinations.length ? destinationOptions(destinations) : '<option value="">目前沒有符合條件的位置</option>';
  const noDestinationHint = destinations.length ? '' : '<p class="field-hint">資料夾最多兩層，不能移入自己或子資料夾；目的地不能已有同名資料夾。請減少選取項目或先調整名稱。</p>';
  showModal(`${modalHeader('MOVE SELECTED FOLDERS', `移動 ${ids.length} 個資料夾`, '搜尋可用的資料夾名稱或路徑，再選擇移入位置；子資料夾和網頁會一起保留。')}<form id="bulkMoveFoldersForm"><div class="form-field"><label for="bulkFolderSearch">搜尋資料夾</label><input id="bulkFolderSearch" type="search" placeholder="輸入名稱或路徑…" autocomplete="off" ${destinations.length ? '' : 'disabled'}></div><div class="form-field"><label for="bulkFolderParent">移動到</label><select id="bulkFolderParent" ${destinations.length ? '' : 'disabled'}>${destinationSelect}</select>${noDestinationHint}</div><p class="field-error hidden" id="bulkMoveFolderError" role="status"></p><div class="modal-actions"><button type="button" class="secondary-button" data-action="close">取消</button><button type="submit" class="primary-button" id="bulkFolderMoveSubmit" ${destinations.length ? '' : 'disabled'}>移動資料夾</button></div></form>`);
  bindDestinationSearch('bulkFolderSearch', 'bulkFolderParent', destinations, 'bulkFolderMoveSubmit');
  $('#bulkMoveFoldersForm').addEventListener('submit', async event => {
    event.preventDefault();
    if ($('#bulkFolderParent').disabled) return;
    const button = event.submitter;
    const destinationId = $('#bulkFolderParent').value || null;
    const previousPositions = ids.map(id => {
      const folder = getFolder(id);
      return { id, parentId: folder?.parentId || null, sortOrder: folder?.sortOrder ?? 0 };
    });
    const changed = previousPositions.some(position => position.parentId !== destinationId);
    setBusy(button, true, '移動中…');
    try {
      await firebaseStore.moveFolders(ids, destinationId);
      clearSelection(true);
      await reload();
      closeModal();
      if (changed) {
        toastSyncedWithUndo(`已移動 ${ids.length} 個資料夾`, async () => {
          await firebaseStore.undoFolderMoves(previousPositions, destinationId);
          await reload();
        });
      } else toastSynced(`已移動 ${ids.length} 個資料夾`);
    }
    catch (error) {
      setBusy(button, false);
      const errorMessage = $('#bulkMoveFolderError');
      errorMessage.textContent = error.message || '移動資料夾失敗，請重新整理後再試。';
      errorMessage.classList.remove('hidden');
    }
  });
}

function openBulkDeleteFolders() {
  const ids = [...state.selectedFolderIds];
  if (!ids.length) return;
  const destinations = folderDeleteDestinations(ids);
  const descendants = bulkFolderDescendants(ids);
  const contentCount = state.bookmarks.filter(item => item.folderId && descendants.has(item.folderId)).length;
  const childCount = descendants.size - ids.length;
  const canMoveContents = destinations.length > 0;
  const selectedNames = ids.map(id => getFolder(id)?.name).filter(Boolean).join('、');
  showModal(`${modalHeader('DELETE FOLDERS', `刪除 ${ids.length} 個資料夾？`, '選擇移轉內容，或永久刪除資料夾內的所有內容。')}<div class="transfer-summary"><strong>${ids.length} 個資料夾 · ${contentCount} 筆收藏 · ${childCount} 個子資料夾</strong><span>${canMoveContents ? '' : '目前沒有可移轉的位置。 ' }刪除所有內容會永久刪除網頁和子資料夾，無法還原。</span></div><form id="bulkDeleteFoldersForm"><label class="folder-delete-choice"><input type="radio" name="bulkFolderDeleteMode" value="move" ${canMoveContents ? 'checked' : 'disabled'}><span><strong>移轉內容</strong><small>保留網頁和子資料夾，並選擇移轉位置。</small></span></label><div class="form-field folder-delete-destination ${canMoveContents ? '' : 'hidden'}" id="bulkDeleteDestinationField"><label for="bulkDeleteDestination">移轉到</label><select id="bulkDeleteDestination" ${canMoveContents ? '' : 'disabled'}>${destinationOptions(destinations)}</select></div><label class="folder-delete-choice"><input type="radio" name="bulkFolderDeleteMode" value="delete"><span><strong>刪除所有內容</strong><small>永久刪除 ${contentCount} 筆收藏、${childCount} 個子資料夾，以及 ${ids.length} 個所選資料夾。此操作無法還原。</small></span></label><div class="modal-actions"><button type="button" class="secondary-button" data-action="close">取消</button><button type="submit" class="primary-button ${canMoveContents ? '' : 'destructive-button'}" id="confirmBulkFolderDelete" ${canMoveContents ? '' : 'disabled'}>${canMoveContents ? '移轉並刪除資料夾' : '請先選擇刪除方式'}</button></div></form>`);
  $('#bulkDeleteFoldersForm').querySelectorAll('[name="bulkFolderDeleteMode"]').forEach(option => option.addEventListener('change', () => {
    const deleteContents = $('#bulkDeleteFoldersForm').elements.bulkFolderDeleteMode.value === 'delete';
    $('#bulkDeleteDestinationField').classList.toggle('hidden', deleteContents || !canMoveContents);
    $('#confirmBulkFolderDelete').textContent = deleteContents ? '永久刪除所選資料夾與內容' : '移轉並刪除資料夾';
    $('#confirmBulkFolderDelete').classList.toggle('destructive-button', deleteContents);
    $('#confirmBulkFolderDelete').disabled = !deleteContents && !canMoveContents;
  }));
  $('#bulkDeleteFoldersForm').addEventListener('submit', async event => {
    event.preventDefault();
    const deleteContents = $('#bulkDeleteFoldersForm').elements.bulkFolderDeleteMode.value === 'delete';
    if (deleteContents && !window.confirm(`確定永久刪除「${selectedNames}」及其中 ${contentCount} 筆收藏與 ${childCount} 個子資料夾嗎？此操作無法還原。`)) return;
    const button = event.submitter;
    setBusy(button, true, deleteContents ? '刪除中…' : '移轉中…');
    try {
      if (deleteContents) await firebaseStore.deleteFoldersAndContents(ids);
      else await firebaseStore.deleteFolders(ids, $('#bulkDeleteDestination').value || null);
      clearSelection(true);
      await reload();
      closeModal();
      toastSynced(deleteContents ? `已永久刪除 ${ids.length} 個資料夾與 ${contentCount} 筆收藏` : `已移轉內容並刪除 ${ids.length} 個資料夾`);
    }
    catch (error) { setBusy(button, false); toast(error.message || '刪除資料夾失敗。', 'error'); }
  });
}

function confirmPermanentDelete(item) {
  showModal(`${modalHeader('PERMANENT DELETE', '立即永久刪除？', '這項操作無法復原。')}<p class="confirm-copy">「${esc(item.title)}」及其整理資訊將從你的 Firebase 收藏中永久移除。</p><div class="modal-actions"><button class="secondary-button" data-action="close">保留在回收桶</button><button class="primary-button destructive-button" data-action="confirm-permanent" data-id="${esc(item.id)}">永久刪除</button></div>`);
}

function openFolderTransferImport(initialFile = null) {
  const initialFolderId = state.folders.some(folder => folder.id === state.folderId) ? state.folderId : null;
  showModal(`${modalHeader('IMPORT SHIYE FILE', '匯入拾頁資料', '預覽後可選擇要匯入的資料夾、網頁與整理資訊。匯入採合併方式，相同網址會略過，不會覆寫現有收藏；封面不匯入。')}<label class="import-dropzone" for="folderTransferFile"><span class="upload-icon">⇄</span><strong>選擇拾頁搬移檔或完整備份</strong><small>支援資料夾匯出的 .json，或偏好設定下載的完整備份 .html</small><input id="folderTransferFile" type="file" accept=".json,.html,.htm,application/json,text/html"></label><div class="form-field import-target"><div class="folder-location-label-row"><label for="transferDestination">匯入位置</label><button type="button" class="small-button" id="toggleTransferDestinationSearch" aria-expanded="false">⌕ 搜尋資料夾</button></div><input id="transferDestinationSearch" class="hidden" type="search" aria-label="搜尋匯入位置" placeholder="搜尋資料夾名稱或路徑…" autocomplete="off"><select id="transferDestination"></select><small class="field-hint" id="transferDestinationHint">所選資料夾會放在此位置下；同名資料夾會沿用。</small></div><div class="transfer-content-options hidden" id="transferContentOptions"><strong>整理資訊</strong><label><input id="transferIncludeTags" type="checkbox" checked><span><strong>匯入標籤</strong><small>取消後，匯入的網頁不會帶入標籤。</small></span></label><label><input id="transferIncludeNotes" type="checkbox" checked><span><strong>匯入備註</strong><small>取消後，匯入的網頁不會帶入備註。</small></span></label></div><div class="transfer-backup-options hidden" id="transferBackupOptions"><label><input id="transferIncludeTrash" type="checkbox" checked><span><strong>匯入回收桶項目</strong><small>保留刪除時間與剩餘期限。</small></span></label><label><input id="transferApplyPreferences" type="checkbox"><span><strong>套用備份中的外觀與排序偏好</strong><small>只儲存在這個瀏覽器，不會同步到 Firebase。</small></span></label></div><div class="transfer-import-summary hidden" id="transferImportSummary"></div><div class="transfer-selection-toolbar hidden" id="transferSelectionToolbar"><span>勾選要匯入的內容</span><button type="button" class="small-button" id="transferSelectAll">全選</button><button type="button" class="small-button" id="transferSelectNone">清除選取</button></div><div class="transfer-import-tree hidden" id="transferImportTree"></div><p class="field-error hidden" id="transferImportError"></p><div class="import-progress hidden" id="transferImportProgress"><div class="progress-label"><span id="transferProgressText">準備匯入…</span><span id="transferProgressCounts"></span></div><progress id="transferProgressBar" max="100" value="0"></progress></div><div class="modal-actions"><button class="secondary-button" data-action="close">取消</button><button class="primary-button" id="confirmFolderTransferImport" disabled>確認匯入</button></div>`, true);

  let transfer = null;
  let folderByKey = new Map();
  let bookmarkByKey = new Map();
  let childrenByParent = new Map();
  let bookmarksByFolder = new Map();
  let selectedFolderKeys = new Set();
  let selectedBookmarkKeys = new Set();
  let trashedBookmarkKeys = new Set();
  let selectedDestinationId = initialFolderId;
  let invalidBookmarks = 0;

  const collectFolderKeys = key => {
    const output = [key];
    for (const child of childrenByParent.get(key) || []) output.push(...collectFolderKeys(child.key));
    return output;
  };
  const importSelection = () => {
    if (!transfer) return { folders: [], bookmarks: [] };
    const folderKeys = new Set(selectedFolderKeys);
    for (const selectedFolderKey of [...folderKeys]) {
      let folderKey = folderByKey.get(selectedFolderKey)?.parentKey || null;
      while (folderKey && folderByKey.has(folderKey) && !folderKeys.has(folderKey)) {
        folderKeys.add(folderKey);
        folderKey = folderByKey.get(folderKey).parentKey || null;
      }
    }
    const includeTrash = !transfer.accountBackup || $('#transferIncludeTrash').checked;
    const bookmarkKeys = new Set([...selectedBookmarkKeys].filter(key => includeTrash || !trashedBookmarkKeys.has(key)));
    for (const bookmarkKey of bookmarkKeys) {
      let folderKey = bookmarkByKey.get(bookmarkKey)?.folderKey || null;
      while (folderKey && folderByKey.has(folderKey) && !folderKeys.has(folderKey)) {
        folderKeys.add(folderKey);
        folderKey = folderByKey.get(folderKey).parentKey || null;
      }
    }
    return {
      folders: transfer.folders.filter(folder => folderKeys.has(folder.key)),
      bookmarks: transfer.bookmarks.filter(bookmark => bookmarkKeys.has(bookmark.key)),
    };
  };
  const currentCounts = () => {
    const { folders, bookmarks } = importSelection();
    const known = new Set(state.bookmarks.map(item => item.normalizedUrl).filter(Boolean));
    let duplicates = 0;
    let newBookmarks = 0;
    for (const bookmark of bookmarks) {
      if (known.has(bookmark.normalizedUrl)) duplicates += 1;
      else { known.add(bookmark.normalizedUrl); newBookmarks += 1; }
    }
    return { folders: folders.length, selectedBookmarks: bookmarks.length, newBookmarks, duplicates };
  };
  const maxSelectedFolderDepth = folders => {
    const folderDepths = new Map();
    let maximum = 0;
    for (const folder of folders) {
      const depth = (folder.parentKey ? folderDepths.get(folder.parentKey) || 0 : 0) + 1;
      folderDepths.set(folder.key, depth);
      maximum = Math.max(maximum, depth);
    }
    return maximum;
  };
  const destinationsForSelection = () => {
    const neededDepth = maxSelectedFolderDepth(importSelection().folders);
    return [{ id: null, label: '最上層' }, ...state.folders
      .filter(folder => folderDepth(folder.id, state.folders) + neededDepth <= MAX_FOLDERS)
      .map(folder => ({ id: folder.id, label: folderPath(folder.id, state.folders) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'zh-Hant'))];
  };
  const renderTransferDestinations = () => {
    const destinations = destinationsForSelection();
    if (!destinations.some(item => (item.id || '') === (selectedDestinationId || ''))) selectedDestinationId = null;
    const query = $('#transferDestinationSearch').value.trim().toLocaleLowerCase('zh-Hant');
    const matches = destinations.filter(item => item.label.toLocaleLowerCase('zh-Hant').includes(query));
    const select = $('#transferDestination');
    if (!matches.length) {
      select.innerHTML = '<option value="">找不到符合的資料夾</option>';
      select.disabled = true;
    } else {
      const currentMatches = matches.some(item => (item.id || '') === (selectedDestinationId || ''));
      const retained = !currentMatches && destinations.some(item => (item.id || '') === (selectedDestinationId || ''))
        ? destinations.filter(item => (item.id || '') === (selectedDestinationId || '')).map(item => `<option value="${esc(item.id || '')}" selected hidden>${esc(item.label)}</option>`).join('')
        : '';
      select.innerHTML = `${retained}${destinationOptions(matches, currentMatches ? selectedDestinationId : undefined)}`;
      select.value = selectedDestinationId || '';
      select.disabled = false;
    }
    $('#transferDestinationHint').textContent = maxSelectedFolderDepth(importSelection().folders)
      ? '所選資料夾會建立在此位置下；同名資料夾會沿用，最多兩層。'
      : '所選網頁會放在這個位置。';
  };
  const renderTree = () => {
    const tree = $('#transferImportTree');
    if (!transfer) { tree.classList.add('hidden'); return; }
    const renderBookmark = bookmark => `<label class="transfer-bookmark-item"><input type="checkbox" data-transfer-bookmark="${esc(bookmark.key)}" ${selectedBookmarkKeys.has(bookmark.key) ? 'checked' : ''} ${transfer.accountBackup && trashedBookmarkKeys.has(bookmark.key) && !$('#transferIncludeTrash').checked ? 'disabled' : ''}><span><strong>${esc(bookmark.title)}${trashedBookmarkKeys.has(bookmark.key) ? '　（回收桶）' : ''}</strong><small>${esc(bookmark.url)}${bookmark.tags.length ? ` · 標籤：${esc(bookmark.tags.join('、'))}` : ''}${bookmark.notes ? ` · 備註：${esc(bookmark.notes)}` : ''}</small></span></label>`;
    const renderFolder = folder => {
      const pages = (bookmarksByFolder.get(folder.key) || []).map(renderBookmark).join('');
      const children = (childrenByParent.get(folder.key) || []).map(renderFolder).join('');
      const subtree = collectFolderKeys(folder.key);
      const pageKeys = subtree.flatMap(key => (bookmarksByFolder.get(key) || []).map(item => item.key)).filter(key => !transfer.accountBackup || $('#transferIncludeTrash').checked || !trashedBookmarkKeys.has(key));
      const allSelected = subtree.every(key => selectedFolderKeys.has(key)) && pageKeys.every(key => selectedBookmarkKeys.has(key));
      const someSelected = subtree.some(key => selectedFolderKeys.has(key)) || pageKeys.some(key => selectedBookmarkKeys.has(key));
      const nestedCount = subtree.length - 1;
      return `<details class="transfer-folder-node" data-transfer-folder-node="${esc(folder.key)}" ${folder.parentKey ? '' : 'open'}><summary><span class="transfer-folder-check"><input type="checkbox" aria-label="選取資料夾 ${esc(folder.name)}" data-transfer-folder="${esc(folder.key)}" ${allSelected ? 'checked' : ''}><span class="transfer-folder-name">${esc(folder.name)}</span><small>${pageKeys.length} 網頁${nestedCount ? ` · ${nestedCount} 個子資料夾` : ''}</small></span></summary><div class="transfer-folder-contents" data-some-selected="${someSelected && !allSelected}">${pages}${children}</div></details>`;
    };
    const roots = (childrenByParent.get('') || []).map(renderFolder).join('');
    const unfiled = (bookmarksByFolder.get('') || []).map(renderBookmark).join('');
    tree.innerHTML = `${roots}${unfiled}`;
    tree.querySelectorAll('.transfer-folder-contents[data-some-selected="true"]').forEach(element => {
      const input = element.closest('.transfer-folder-node')?.querySelector(':scope > summary input[data-transfer-folder]');
      if (input) input.indeterminate = true;
    });
    tree.classList.toggle('hidden', !roots && !unfiled);
  };
  const renderSummary = () => {
    const counts = currentCounts();
    const summary = $('#transferImportSummary');
    if (!transfer) { summary.classList.add('hidden'); $('#transferSelectionToolbar').classList.add('hidden'); return; }
    summary.classList.remove('hidden');
    $('#transferSelectionToolbar').classList.remove('hidden');
    $('#transferContentOptions').classList.toggle('hidden', !transfer.bookmarks.length);
    const selectedTrashCount = [...selectedBookmarkKeys].filter(key => trashedBookmarkKeys.has(key)).length;
    summary.innerHTML = `<strong>${esc(transfer.fileName)} · 已選 ${counts.folders} 個資料夾、${counts.selectedBookmarks} 個網頁${selectedTrashCount ? `（含回收桶 ${selectedTrashCount} 筆）` : ''}</strong><small>${counts.newBookmarks} 個網頁可新增${counts.duplicates ? `，${counts.duplicates} 個重複網址會略過` : ''}${invalidBookmarks ? `，${invalidBookmarks} 筆無效網址已略過` : ''}。這次匯入會合併資料，不會覆寫現有收藏；封面不匯入。</small>`;
    const button = $('#confirmFolderTransferImport');
    const hasSelection = counts.folders + counts.selectedBookmarks > 0;
    button.disabled = !hasSelection || $('#transferDestination').disabled;
    button.textContent = hasSelection ? '匯入選取資料' : '請先選擇要匯入的資料';
    renderTransferDestinations();
  };
  const syncTreeSelection = () => {
    $('#transferImportTree').querySelectorAll('[data-transfer-bookmark]').forEach(input => { input.checked = selectedBookmarkKeys.has(input.dataset.transferBookmark); });
    $('#transferImportTree').querySelectorAll('[data-transfer-folder]').forEach(input => {
      const subtree = collectFolderKeys(input.dataset.transferFolder);
      const pageKeys = subtree.flatMap(key => (bookmarksByFolder.get(key) || []).map(item => item.key)).filter(key => !transfer.accountBackup || $('#transferIncludeTrash').checked || !trashedBookmarkKeys.has(key));
      const allSelected = subtree.every(key => selectedFolderKeys.has(key)) && pageKeys.every(key => selectedBookmarkKeys.has(key));
      const someSelected = subtree.some(key => selectedFolderKeys.has(key)) || pageKeys.some(key => selectedBookmarkKeys.has(key));
      input.checked = allSelected;
      input.indeterminate = someSelected && !allSelected;
    });
  };
  const refreshSelectionUi = () => { syncTreeSelection(); renderSummary(); };

  $('#toggleTransferDestinationSearch').addEventListener('click', event => {
    const input = $('#transferDestinationSearch');
    const open = input.classList.contains('hidden');
    input.classList.toggle('hidden', !open);
    event.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) input.focus(); else { input.value = ''; renderTransferDestinations(); }
  });
  $('#transferDestinationSearch').addEventListener('input', renderTransferDestinations);
  $('#transferDestination').addEventListener('change', event => { selectedDestinationId = event.target.value || null; renderSummary(); });
  $('#transferSelectAll').addEventListener('click', () => {
    selectedFolderKeys = new Set(transfer?.folders.map(folder => folder.key) || []);
    selectedBookmarkKeys = new Set((transfer?.bookmarks || []).filter(bookmark => $('#transferIncludeTrash').checked || !trashedBookmarkKeys.has(bookmark.key)).map(bookmark => bookmark.key));
    refreshSelectionUi();
  });
  $('#transferSelectNone').addEventListener('click', () => {
    selectedFolderKeys.clear();
    selectedBookmarkKeys.clear();
    refreshSelectionUi();
  });
  $('#transferIncludeTrash').addEventListener('change', event => {
    for (const key of trashedBookmarkKeys) {
      if (event.target.checked) selectedBookmarkKeys.add(key);
      else selectedBookmarkKeys.delete(key);
    }
    renderTree();
    refreshSelectionUi();
  });
  $('#transferImportTree').addEventListener('click', event => {
    const folderInput = event.target.closest('[data-transfer-folder]');
    if (!folderInput) return;
    event.preventDefault();
    event.stopPropagation();
    folderInput.checked = !folderInput.checked;
    folderInput.dispatchEvent(new Event('change', { bubbles: true }));
  });
  $('#transferImportTree').addEventListener('change', event => {
    const folderInput = event.target.closest('[data-transfer-folder]');
    if (folderInput) {
      const keys = collectFolderKeys(folderInput.dataset.transferFolder);
      const pageKeys = keys.flatMap(key => (bookmarksByFolder.get(key) || []).map(item => item.key)).filter(key => $('#transferIncludeTrash').checked || !trashedBookmarkKeys.has(key));
      for (const key of keys) folderInput.checked ? selectedFolderKeys.add(key) : selectedFolderKeys.delete(key);
      for (const key of pageKeys) folderInput.checked ? selectedBookmarkKeys.add(key) : selectedBookmarkKeys.delete(key);
      refreshSelectionUi();
      return;
    }
    const bookmarkInput = event.target.closest('[data-transfer-bookmark]');
    if (bookmarkInput) {
      if (bookmarkInput.checked) selectedBookmarkKeys.add(bookmarkInput.dataset.transferBookmark);
      else selectedBookmarkKeys.delete(bookmarkInput.dataset.transferBookmark);
      refreshSelectionUi();
    }
  });
  const processTransferFile = async file => {
    if (!file) return;
    const error = $('#transferImportError');
    transfer = null;
    $('#transferContentOptions').classList.add('hidden');
    error.classList.add('hidden');
    if (file.size > 20 * 1024 * 1024) {
      $('#transferBackupOptions').classList.add('hidden');
      $('#transferContentOptions').classList.add('hidden');
      $('#transferImportTree').classList.add('hidden');
      $('#transferImportSummary').classList.add('hidden');
      $('#transferSelectionToolbar').classList.add('hidden');
      $('#confirmFolderTransferImport').disabled = true;
      error.textContent = '檔案超過 20 MB，請選擇較小的拾頁資料檔。';
      error.classList.remove('hidden');
      return;
    }
    try {
      const fileText = await file.text();
      let parsed;
      try { parsed = JSON.parse(fileText); }
      catch {
        const document = new DOMParser().parseFromString(fileText, 'text/html');
        const payload = document.querySelector('#shiye-backup-data[type="application/json"]');
        if (!payload) throw new Error('找不到拾頁完整備份資料。請選擇偏好設定下載的完整備份 HTML。');
        try { parsed = JSON.parse(payload.textContent || ''); }
        catch { throw new Error('完整備份中的資料格式無法讀取。'); }
      }
      const isFolderTransfer = parsed?.format === 'shiye-folder-transfer' && parsed?.version === 1;
      const isAccountBackup = parsed?.format === 'shiye-account-backup' && parsed?.version === 1;
      if ((!isFolderTransfer && !isAccountBackup) || !Array.isArray(parsed?.data?.folders) || !Array.isArray(parsed?.data?.bookmarks)) throw new Error('這不是有效的拾頁搬移檔或完整備份。');
      const inputFolders = parsed.data.folders;
      const inputBookmarks = parsed.data.bookmarks;
      transfer = { fileName: file.name, folders: [], bookmarks: [], accountBackup: isAccountBackup, browserPreferences: isAccountBackup ? parsed.browserPreferences : null };
      folderByKey = new Map();
      bookmarkByKey = new Map();
      childrenByParent = new Map();
      bookmarksByFolder = new Map();
      selectedFolderKeys = new Set();
      selectedBookmarkKeys = new Set();
      trashedBookmarkKeys = new Set();
      invalidBookmarks = 0;
      const folderKeyById = new Map();
      const normalizedFolders = inputFolders.map((record, index) => ({ record, index, sourceId: String(isAccountBackup ? record?.id || '' : record?.key || ''), sourceParentId: String(isAccountBackup ? record?.parentId || '' : record?.parentKey || '') }));
      if (normalizedFolders.some(item => !item.sourceId) || new Set(normalizedFolders.map(item => item.sourceId)).size !== normalizedFolders.length) throw new Error('備份中的資料夾識別資料無效。');
      const folderBySourceId = new Map(normalizedFolders.map(item => [item.sourceId, item]));
      const sourceDepths = new Map();
      const getSourceDepth = (id, visiting = new Set()) => {
        if (!id) return 0;
        if (sourceDepths.has(id)) return sourceDepths.get(id);
        if (visiting.has(id)) throw new Error('備份中的資料夾層級有循環。');
        const folder = folderBySourceId.get(id);
        if (!folder) throw new Error('備份中的資料夾上層不存在。');
        visiting.add(id);
        const depth = getSourceDepth(folder.sourceParentId, visiting) + 1;
        visiting.delete(id);
        sourceDepths.set(id, depth);
        return depth;
      };
      normalizedFolders.sort((a, b) => getSourceDepth(a.sourceId) - getSourceDepth(b.sourceId)
        || a.sourceParentId.localeCompare(b.sourceParentId)
        || (Number.isFinite(Number(a.record?.sortOrder)) ? Number(a.record.sortOrder) : a.index) - (Number.isFinite(Number(b.record?.sortOrder)) ? Number(b.record.sortOrder) : b.index)
        || a.index - b.index);
      const pendingFolders = new Map(normalizedFolders.map(item => [item.sourceId, item]));
      while (pendingFolders.size) {
        let progressed = false;
        for (const item of [...pendingFolders.values()]) {
          if (item.sourceParentId && !folderKeyById.has(item.sourceParentId)) {
            if (!pendingFolders.has(item.sourceParentId)) throw new Error('備份中的資料夾上層不存在。');
            continue;
          }
          const key = isAccountBackup ? `f${item.index + 1}` : item.sourceId;
          const parentKey = item.sourceParentId ? folderKeyById.get(item.sourceParentId) : '';
          const name = String(item.record?.name || '').trim();
          const iconId = getFolderIcon(isAccountBackup ? getFolderIconId(item.record) : item.record?.iconId).id;
          if (!name || name.length > 100) throw new Error('搬移檔的資料夾名稱或層級無效。');
          const folder = { key, parentKey, name, iconId, isFavorite: isAccountBackup && item.record?.isFavorite === true, favoriteOrder: isAccountBackup && Number.isInteger(item.record?.favoriteOrder) ? item.record.favoriteOrder : null };
          folderKeyById.set(item.sourceId, key);
          folderByKey.set(key, folder);
          transfer.folders.push(folder);
          if (!childrenByParent.has(parentKey)) childrenByParent.set(parentKey, []);
          childrenByParent.get(parentKey).push(folder);
          selectedFolderKeys.add(key);
          pendingFolders.delete(item.sourceId);
          progressed = true;
        }
        if (!progressed) throw new Error('備份中的資料夾層級有循環或無法辨識。');
      }
      if (transfer.folders.some(folder => {
        let depth = 0;
        let current = folder;
        while (current) { depth += 1; current = current.parentKey ? folderByKey.get(current.parentKey) : null; }
        return depth > MAX_FOLDERS;
      })) throw new Error(`備份包含超過 ${MAX_FOLDERS} 層的資料夾。`);
      for (const [index, record] of inputBookmarks.entries()) {
        const sourceFolderId = String(isAccountBackup ? record?.folderId || '' : record?.folderKey || '');
        const sourceFolderKey = sourceFolderId ? folderKeyById.get(sourceFolderId) : '';
        if (sourceFolderId && !sourceFolderKey) throw new Error('搬移檔中的網頁資料夾路徑無效。');
        const normalized = normalizeUrlInput(record?.url);
        if (!normalized) { invalidBookmarks += 1; continue; }
        const bookmark = {
          key: `b${index + 1}`,
          folderKey: sourceFolderKey || '',
          title: String(record?.title || normalized.hostname).trim().slice(0, 200) || normalized.hostname,
          url: normalized.url,
          normalizedUrl: normalized.normalizedUrl,
          tags: [...new Set((Array.isArray(record?.tags) ? record.tags : []).map(tag => String(tag || '').trim()).filter(Boolean))].slice(0, 20).map(tag => tag.slice(0, 50)),
          notes: String(record?.notes || '').slice(0, 5000),
          ...(isAccountBackup ? { source: record?.source, isFavorite: Boolean(record?.isFavorite), favoriteOrder: record?.favoriteOrder, createdAt: record?.createdAt, lastOpenedAt: record?.lastOpenedAt, openCount: record?.openCount, deletedAt: record?.deletedAt, deleteExpiresAt: record?.deleteExpiresAt, preserveHistory: true } : {}),
        };
        transfer.bookmarks.push(bookmark);
        bookmarkByKey.set(bookmark.key, bookmark);
        if (isAccountBackup && record?.deletedAt) trashedBookmarkKeys.add(bookmark.key);
        const parentKey = sourceFolderKey || '';
        if (!bookmarksByFolder.has(parentKey)) bookmarksByFolder.set(parentKey, []);
        bookmarksByFolder.get(parentKey).push(bookmark);
        selectedBookmarkKeys.add(bookmark.key);
      }
      const backupOptions = $('#transferBackupOptions');
      backupOptions.classList.toggle('hidden', !isAccountBackup);
      $('#transferIncludeTrash').checked = true;
      $('#transferApplyPreferences').checked = false;
      $('#transferIncludeTags').checked = true;
      $('#transferIncludeNotes').checked = true;
      $('#transferApplyPreferences').disabled = !parsed.browserPreferences?.preferences || typeof parsed.browserPreferences.preferences !== 'object';
      renderTransferDestinations();
      renderTree();
      renderSummary();
    } catch (parseError) {
      transfer = null;
      $('#transferImportTree').classList.add('hidden');
      $('#transferImportSummary').classList.add('hidden');
      $('#transferSelectionToolbar').classList.add('hidden');
      $('#transferBackupOptions').classList.add('hidden');
      $('#transferContentOptions').classList.add('hidden');
      $('#transferApplyPreferences').disabled = false;
      error.textContent = parseError.message || '無法讀取這份拾頁資料。';
      error.classList.remove('hidden');
      $('#confirmFolderTransferImport').disabled = true;
    }
  };
  $('#folderTransferFile').addEventListener('change', event => { processTransferFile(event.target.files?.[0]); });
  if (initialFile) processTransferFile(initialFile);
  $('#confirmFolderTransferImport').addEventListener('click', async event => {
    const button = event.currentTarget;
    if (button.dataset.finished === 'true') { closeModal(); switchView('all', selectedDestinationId); return; }
    if (!transfer) return;
    const selection = importSelection();
    if (!selection.folders.length && !selection.bookmarks.length) return;
    button.disabled = true;
    $('#transferImportProgress').classList.remove('hidden');
    $('#transferProgressText').textContent = '正在同步選取的資料…';
    $('#transferProgressCounts').textContent = `${selection.folders.length} 個資料夾 · ${selection.bookmarks.length} 個網頁`;
    $('#transferProgressBar').value = 25;
    try {
      const bookmarksToImport = selection.bookmarks.map(bookmark => ({
        ...bookmark,
        tags: $('#transferIncludeTags').checked ? bookmark.tags : [],
        notes: $('#transferIncludeNotes').checked ? bookmark.notes : '',
      }));
      const result = await firebaseStore.importFolderTransfer({ targetFolderId: selectedDestinationId, folders: selection.folders, bookmarks: bookmarksToImport });
      if (transfer.accountBackup && $('#transferApplyPreferences').checked) {
        const importedPrefs = transfer.browserPreferences?.preferences || {};
        const allowed = {
          theme: ['light', 'dark'], palette: ['lavender', 'ocean', 'rose', 'amber', 'forest', 'slate', 'coral'], density: ['comfortable', 'compact'],
          homeDisplayMode: ['card', 'list'], displayMode: ['card', 'list'], bookmarkColumns: ['auto', '2', '3', '4', '5'], folderColumns: ['auto', '2', '3', '4', '5'],
          fontSize: ['small', 'normal', 'large'], reminderDays: [30, 60, 90, 180], reminderMode: ['oldest', 'random'], anniversaryYears: ['1', '3', '5', '10', 'all'],
        };
        preferences = { ...DEFAULT_PREFERENCES };
        for (const [key, values] of Object.entries(allowed)) if (values.includes(importedPrefs[key])) preferences[key] = importedPrefs[key];
        savePreferences();
        const folderSort = ['custom', 'name', 'newest', 'oldest'].includes(transfer.browserPreferences?.folderSortBy) ? transfer.browserPreferences.folderSortBy : 'custom';
        const bookmarkSort = ['tag', 'title', 'recent', 'opened'].includes(transfer.browserPreferences?.bookmarkSortBy) ? transfer.browserPreferences.bookmarkSortBy : 'tag';
        state.folderSortBy = folderSort;
        state.sortBy = bookmarkSort;
        try { localStorage.setItem(folderSortStorageKey(), folderSort); } catch { }
      }
      await reload();
      $('#transferProgressBar').value = 100;
      $('#transferProgressText').textContent = '匯入完成';
      button.textContent = '完成';
      button.disabled = false;
      button.dataset.finished = 'true';
      if (result.failed) toast(`匯入完成：新增 ${result.added} 個網頁、${result.foldersAdded} 個資料夾，${result.skipped} 個重複略過。`, 'error');
      else toastSynced(`匯入完成：新增 ${result.added} 個網頁、${result.foldersAdded} 個資料夾，略過 ${result.skipped} 個重複網址`);
    } catch (error) {
      $('#transferImportProgress').classList.add('hidden');
      button.disabled = false;
      toast(error.message || '搬移檔匯入失敗，請重試。', 'error');
    }
  });
  renderTransferDestinations();
}

function openImport() {
  const initialDestinationId = state.folders.some(folder => folder.id === state.folderId) ? state.folderId : null;
  showModal(`${modalHeader('BOOKMARK IMPORT', '匯入書籤或拾頁資料', '瀏覽器書籤會照原流程匯入；拾頁搬移檔與完整備份會開啟可勾選內容的還原預覽。')}<label class="import-dropzone" for="bookmarkFile"><span class="upload-icon">↥</span><strong>選擇書籤或拾頁資料檔</strong><small>瀏覽器書籤 HTML、拾頁搬移檔 JSON 與完整備份 HTML 都可從這裡選取。</small><input id="bookmarkFile" type="file" accept=".html,.htm,.json,text/html,application/json"></label><div class="form-field import-target"><div class="folder-location-label-row"><label for="importDestination">匯入位置</label><div class="bookmark-folder-actions"><button type="button" class="small-button" id="toggleImportDestinationSearch" aria-expanded="false">⌕ 搜尋資料夾</button><button type="button" class="small-button" id="toggleImportFolderCreate" aria-expanded="false">＋ 新增資料夾</button></div></div><input id="importDestinationSearch" class="hidden" type="search" aria-label="搜尋匯入位置" placeholder="搜尋資料夾名稱或路徑…" autocomplete="off"><select id="importDestination"></select><small class="field-hint" id="importDestinationHint">書籤檔內的資料夾會在選定位置下重建，同名資料夾會沿用；未分類網頁會直接放入此處。</small><div class="bookmark-folder-create-panel hidden" id="importFolderCreatePanel"><label for="importFolderNewName">新資料夾名稱</label><div><input id="importFolderNewName" maxlength="100" placeholder="例如：瀏覽器書籤"><small>確認匯入時建立在目前匯入位置內，並將網頁放入新資料夾。</small></div></div></div><div id="importPreview" class="import-preview"><p class="quiet-empty">選擇檔案後會顯示解析數量、來源資料夾路徑與重複項目。</p></div><div id="importProgress" class="import-progress hidden"><div class="progress-label"><span id="progressText">準備匯入…</span><span id="progressPercent">0%</span></div><progress id="progressBar" max="100" value="0"></progress></div><div class="modal-actions"><button class="secondary-button" data-action="close">取消</button><button class="primary-button" id="confirmImport" disabled>確認匯入</button></div>`, true);
  let parsed = null;
  let candidates = [];
  let selectedDestinationId = initialDestinationId;
  const importDestinations = () => [{ id: null, label: '最上層' }, ...state.folders.map(folder => ({ id: folder.id, label: folderPath(folder.id, state.folders) })).sort((a, b) => a.label.localeCompare(b.label, 'zh-Hant'))];
  const renderImportDestinations = () => {
    const all = importDestinations();
    const query = $('#importDestinationSearch').value.trim().toLocaleLowerCase('zh-Hant');
    const matches = all.filter(destination => destination.label.toLocaleLowerCase('zh-Hant').includes(query));
    const select = $('#importDestination');
    if (!matches.length) {
      select.innerHTML = '<option value="">找不到符合的資料夾</option>';
      select.disabled = true;
      return;
    }
    const selectionStillMatches = matches.some(destination => (destination.id || '') === (selectedDestinationId || ''));
    const retained = !selectionStillMatches && all.some(destination => (destination.id || '') === (selectedDestinationId || ''))
      ? all.filter(destination => (destination.id || '') === (selectedDestinationId || '')).map(destination => `<option value="${esc(destination.id || '')}" selected hidden>${esc(destination.label)}</option>`).join('')
      : '';
    select.innerHTML = `${retained}${destinationOptions(matches, selectionStillMatches ? selectedDestinationId : undefined)}`;
    select.value = selectedDestinationId || '';
    select.disabled = false;
  };
  const updateDestinationHint = () => {
    const creating = !$('#importFolderCreatePanel').classList.contains('hidden') && $('#importFolderNewName').value.trim();
    const targetDepth = (selectedDestinationId ? folderDepth(selectedDestinationId, state.folders) : 0) + Number(Boolean(creating));
    const availableLevels = Math.max(0, MAX_FOLDERS - targetDepth);
    const hasFolderPaths = candidates.some(record => record.folderNames.length || record.deepTag);
    let hint = '書籤檔內的資料夾會在選定位置下重建，同名資料夾會沿用；未分類網頁會直接放入此處。';
    if (creating && targetDepth > MAX_FOLDERS) hint = '目前位置已達兩層上限，無法在此新增資料夾；請改選最上層或第一層資料夾。';
    else if (hasFolderPaths && availableLevels === 0) hint = '此位置已達資料夾層級上限；書籤檔中的資料夾路徑會併入標籤，網頁會放在此位置。';
    else if (hasFolderPaths && availableLevels === 1) hint = '此位置最多還能保留一層匯入資料夾；更深的來源路徑會併入標籤。';
    else if (hasFolderPaths && availableLevels < MAX_FOLDERS) hint = `此位置最多還能保留 ${availableLevels} 層匯入資料夾；更深的來源路徑會併入標籤。`;
    $('#importDestinationHint').textContent = hint;
  };
  renderImportDestinations();
  $('#importDestination').addEventListener('change', event => {
    selectedDestinationId = event.target.value || null;
    updateDestinationHint();
  });
  $('#importDestinationSearch').addEventListener('input', renderImportDestinations);
  $('#toggleImportDestinationSearch').addEventListener('click', event => {
    const input = $('#importDestinationSearch');
    const open = input.classList.contains('hidden');
    input.classList.toggle('hidden', !open);
    event.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) input.focus(); else { input.value = ''; renderImportDestinations(); }
  });
  $('#toggleImportFolderCreate').addEventListener('click', event => {
    const panel = $('#importFolderCreatePanel');
    const open = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !open);
    event.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) $('#importFolderNewName').focus();
    updateDestinationHint();
  });
  $('#importFolderNewName').addEventListener('input', updateDestinationHint);
  $('#bookmarkFile').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { $('#importPreview').innerHTML = '<p class="field-error">檔案超過 20 MB，請選擇較小的書籤檔案。</p>'; $('#confirmImport').disabled = true; return; }
    try {
      const fileText = await file.text();
      let isShiyeImportFile = fileText.includes('id="shiye-backup-data"');
      if (!isShiyeImportFile) {
        try { isShiyeImportFile = ['shiye-folder-transfer', 'shiye-account-backup'].includes(JSON.parse(fileText)?.format); } catch { }
      }
      if (isShiyeImportFile) {
        closeModal();
        openFolderTransferImport(file);
        return;
      }
      const result = parseBookmarkHtml(fileText);
      parsed = result;
      const known = new Set(state.bookmarks.map(item => item.normalizedUrl));
      const seen = new Set();
      let duplicates = 0;
      candidates = result.records.map(record => {
        const duplicate = known.has(record.normalizedUrl) || seen.has(record.normalizedUrl);
        if (duplicate) duplicates += 1;
        seen.add(record.normalizedUrl);
        const { folderNames, deepTag } = splitImportedPath(record.path);
        return { ...record, folderNames, deepTag, duplicate };
      });
      const uniqueFolders = [...new Set(candidates.filter(item => !item.duplicate && item.folderNames.length).map(item => item.folderNames.join(' / ')))];
      const visible = candidates.slice(0, 8);
      const rows = visible.map(record => `<div class="import-preview-row"><strong>${esc(record.title)}</strong><span>${esc(record.path.join(' / ') || '未分類')}</span><small>${record.duplicate ? '重複 · 略過' : record.deepTag ? `新增 · 標籤：${esc(record.deepTag)}` : '新增'}</small></div>`).join('');
      $('#importPreview').innerHTML = `<div class="import-summary"><div><strong>${result.records.length}</strong><span>有效網址</span></div><div><strong>${duplicates}</strong><span>重複略過</span></div><div><strong>${result.invalid}</strong><span>無效網址</span></div></div><p class="import-file-name">${esc(file.name)} · ${uniqueFolders.length} 個來源資料夾路徑</p>${rows ? `<div class="import-preview-list"><div class="preview-heading">解析預覽 · 最多顯示 8 筆</div>${rows}</div>` : '<p class="quiet-empty">檔案中沒有可匯入的 HTTP 或 HTTPS 書籤。</p>'}${result.records.length > 8 ? `<p class="field-hint">另有 ${result.records.length - 8} 筆已解析書籤。</p>` : ''}`;
      $('#confirmImport').disabled = !candidates.some(record => !record.duplicate);
      $('#confirmImport').textContent = `確認匯入 ${candidates.filter(record => !record.duplicate).length} 筆`;
      $('#confirmImport').dataset.invalid = String(result.invalid);
      $('#confirmImport').dataset.duplicates = String(duplicates);
      updateDestinationHint();
    } catch {
      $('#importPreview').innerHTML = '<p class="field-error">無法解析此檔案。請確認它是瀏覽器匯出的書籤 HTML。</p>';
      $('#confirmImport').disabled = true;
    }
  });
  $('#confirmImport').addEventListener('click', async event => {
    const button = event.currentTarget;
    if (button.dataset.finished === 'true') { closeModal(); switchView('all'); return; }
    if (!parsed) return;
    const summary = { added: 0, skipped: Number(button.dataset.duplicates || 0), failed: Number(button.dataset.invalid || 0) };
    const pending = candidates.filter(record => !record.duplicate);
    if (!pending.length) return toast('沒有新的書籤可以匯入。', 'error');
    const createFolder = !$('#importFolderCreatePanel').classList.contains('hidden');
    const newFolderName = createFolder ? $('#importFolderNewName').value.trim() : '';
    if (createFolder && !newFolderName) return toast('請輸入要新增的資料夾名稱。', 'error');
    if (createFolder && selectedDestinationId && folderDepth(selectedDestinationId, state.folders) >= MAX_FOLDERS) return toast('此位置已達兩層上限，不能再新增子資料夾。', 'error');
    const finalFolderName = createFolder ? resolveFolderName(newFolderName, selectedDestinationId) : null;
    if (createFolder && finalFolderName === null) return;
    button.disabled = true;
    $('#importProgress').classList.remove('hidden');
    const progress = $('#progressBar');
    let completed = 0;
    let targetFolderId = selectedDestinationId;
    try {
      if (createFolder) {
        $('#progressText').textContent = '正在建立匯入資料夾…';
        await firebaseStore.saveFolder({ name: finalFolderName, parentId: selectedDestinationId });
        await reload();
        const created = state.folders.find(folder => folder.parentId === (selectedDestinationId || null) && folder.name.toLocaleLowerCase() === newFolderName.toLocaleLowerCase());
        if (!created) throw new Error('資料夾已建立，請重新整理後再匯入。');
        targetFolderId = created.id;
        selectedDestinationId = created.id;
        renderImportDestinations();
        $('#importFolderCreatePanel').classList.add('hidden');
        $('#toggleImportFolderCreate').setAttribute('aria-expanded', 'false');
        $('#importFolderNewName').value = '';
        updateDestinationHint();
      }
      const records = pending.map(record => ({ ...record, targetFolderId }));
      const batches = [];
      for (let index = 0; index < records.length; index += 400) batches.push(records.slice(index, index + 400));
      for (const batch of batches) {
        $('#progressText').textContent = `正在匯入 ${Math.min(completed + batch.length, records.length)} / ${records.length} 筆…`;
        const result = await firebaseStore.importBatch(batch);
        summary.added += result.added;
        summary.skipped += result.skipped;
        summary.failed += result.failed;
        completed += batch.length;
        progress.value = Math.round(completed / records.length * 100);
        $('#progressPercent').textContent = `${progress.value}%`;
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      await reload();
      $('#progressText').textContent = '匯入完成';
      $('#confirmImport').textContent = '完成';
      $('#confirmImport').disabled = false;
      $('#confirmImport').dataset.finished = 'true';
      if (summary.failed) toast(`匯入完成：新增 ${summary.added}、略過 ${summary.skipped}、失敗 ${summary.failed} 筆。`, 'error');
      else toastSynced(`匯入完成：新增 ${summary.added}、略過 ${summary.skipped} 筆`);
    } catch (error) {
      button.disabled = false;
      toast(`${error.message || '匯入失敗'} 已完成 ${summary.added} 筆，請確認後重試。`, 'error');
    }
  });
}

async function openBookmark(id) {
  const item = getBookmark(id);
  if (!item || item.deletedAt) return;
  window.open(item.url, '_blank', 'noopener,noreferrer');
  try {
    await firebaseStore.openBookmark(id);
    await reload();
  } catch (error) {
    toast(error.message || '開啟記錄失敗，請重試。', 'error');
  }
}

async function moveToTrash(id) {
  const item = getBookmark(id);
  if (!item || !window.confirm(`將「${item.title}」移至回收桶？可在 30 天內還原。`)) return;
  const previousState = [bookmarkTrashSnapshot(item)];
  try {
    const deletedAt = await firebaseStore.moveToTrash(id);
    await reload();
    toastSyncedWithUndo('收藏已移至回收桶', async () => {
      await firebaseStore.undoBookmarksToTrash(previousState, deletedAt);
      await reload();
    });
  }
  catch (error) { toast(error.message || '移至回收桶失敗。', 'error'); }
}

async function restoreBookmark(id) {
  const item = getBookmark(id);
  if (!item) return;
  let target = item.folderId;
  if (target && !getFolder(target)) {
    const chooseRoot = window.confirm(`原資料夾已不存在。要將「${item.title}」還原至未分類嗎？`);
    if (!chooseRoot) return;
    target = null;
  }
  try { await firebaseStore.restoreBookmark(id, target); await reload(); toastSynced(target ? '收藏已還原至原資料夾' : '收藏已還原至未分類'); }
  catch (error) { toast(error.message || '還原失敗，請重試。', 'error'); }
}

async function toggleFavorite(id) {
  try { await firebaseStore.toggleFavorite(id); await reload(); toastSynced(getBookmark(id)?.isFavorite ? '已加入首頁常用清單' : '已從常用清單移除'); }
  catch (error) { toast(error.message, 'error'); }
}

async function toggleFavoriteFolder(id) {
  const wasFavorite = getFolder(id)?.isFavorite === true;
  try {
    await firebaseStore.toggleFavoriteFolder(id);
    await reload();
    toastSynced(wasFavorite ? '已從首頁常用資料夾移除' : '已加入首頁常用資料夾');
  } catch (error) { toast(error.message, 'error'); }
}

async function reorderFavorite(id, direction) {
  const items = favoriteBookmarks();
  const index = items.findIndex(item => item.id === id);
  const target = items[index + direction];
  if (!target) return;
  [items[index], items[index + direction]] = [items[index + direction], items[index]];
  try { await firebaseStore.reorderFavorites(items.map(item => item.id)); await reload(); toastSynced('常用收藏排序已更新'); }
  catch (error) { toast(error.message, 'error'); }
}

async function performAction(action, id, button) {
  switch (action) {
    case 'home': switchView('home'); break;
    case 'toggle-theme': preferences.theme = preferences.theme === 'dark' ? 'light' : 'dark'; savePreferences(); render(); break;
    case 'add': closeMobileAddMenu(); openBookmarkForm(); break;
    case 'add-unified': openBookmarkForm('', true); break;
    case 'mobile-add-menu': openMobileAddMenu(); break;
    case 'mobile-create-folder': closeMobileAddMenu(); openCreateFolderDialog(id || null); break;
    case 'weather-location': openWeatherLocationDialog(); break;
    case 'weather-search': await searchWeatherCities(); break;
    case 'weather-select-city': selectWeatherCity(id); break;
    case 'weather-complete': completeWeatherLocation(); break;
    case 'weather-remove-location': removeWeatherCity(); break;
    case 'import': openImport(); break;
    case 'manage-folders': openFolderManager(); break;
    case 'download-account-backup': await downloadAccountBackup(); break;
    case 'search-filters': openSearchFilters(); break;
    case 'folder-manager': openFolderManager(); break;
    case 'folder-edit': openFolderEditDialog(id); break;
    case 'folder-favorite': await toggleFavoriteFolder(id); break;
    case 'folder-export': openFolderExportDialog(id); break;
    case 'folder-export-share': await downloadFolderExport(id, 'share', folderExportOptions()); break;
    case 'folder-export-bookmarks': await downloadFolderExport(id, 'bookmarks', folderExportOptions()); break;
    case 'folder-export-transfer': downloadFolderTransfer(id, folderExportOptions()); break;
    case 'import-folder-transfer': openFolderTransferImport(); break;
    case 'folder-back': {
      const parentId = getFolder(state.folderId)?.parentId || null;
      switchView('all', parentId);
      break;
    }
    case 'toggle-reorder': state.reorderingFavorites = !state.reorderingFavorites; render(); break;
    case 'help': showModal(`<div class="modal-header"><div><span class="modal-kicker">QUICK GUIDE</span><h2 id="modalTitle">拾頁使用小提醒</h2><p>把收藏收好，需要時再快速找回來。</p></div><button class="close-modal" data-action="close" aria-label="關閉">×</button></div><div class="help-list"><p><strong>新增收藏</strong><span>貼上網址，選擇資料夾並補上標籤或備註。</span></p><p><strong>快速搜尋</strong><span>搜尋網頁名稱、網址、資料夾、標籤或備註；搜尋結果可以勾選要搜尋的欄位。按 ⌘ K 或 Ctrl K 可直接搜尋。</span></p><p><strong>整理常用清單</strong><span>將收藏加入常用，最多 10 筆；可用「調整排序」更改順序。</span></p><p><strong>資料儲存</strong><span>登入 Google 後，收藏與資料夾會保存到 Firebase，並依帳號 UID 隔離。</span></p></div><div class="help-modal-actions"><button class="secondary-button" data-action="site-tour">查看網站導覽　↗</button><button class="secondary-button faq-help-link" data-view="faq">查看常見問題　↗</button></div>`, false); break;
    case 'site-tour': showSiteTour(); break;
    case 'tour-next':
      if (siteTourStep >= activeSiteTourSteps.length - 1) closeSiteTour();
      else { siteTourStep += 1; updateSiteTour(); }
      break;
    case 'tour-previous':
      if (siteTourStep > 0) { siteTourStep -= 1; updateSiteTour(); }
      break;
    case 'tour-close': closeSiteTour(); break;
    case 'close': closeModal(); break;
    case 'edit': openBookmarkForm(id); break;
    case 'copy-link': await copyBookmarkLink(id); break;
    case 'favorite': await toggleFavorite(id); break;
    case 'favorite-up': await reorderFavorite(id, -1); break;
    case 'favorite-down': await reorderFavorite(id, 1); break;
    case 'trash': await moveToTrash(id); break;
    case 'restore': await restoreBookmark(id); break;
    case 'permanent': { const item = getBookmark(id); if (item) confirmPermanentDelete(item); break; }
    case 'confirm-permanent': {
      setBusy(button, true, '刪除中…');
      try { await firebaseStore.permanentlyDelete(id); await reload(); closeModal(); toastSynced('收藏已永久刪除'); }
      catch (error) { setBusy(button, false); toast(error.message || '永久刪除失敗。', 'error'); }
      break;
    }
    case 'folder-delete': openFolderDelete(id); break;
    case 'toggle-selection':
      if (state.selectionMode) clearSelection(true);
      else { clearSelection(); state.selectionMode = true; }
      render();
      break;
    case 'clear-selection': clearSelection(); render(); break;
    case 'bulk-move-bookmarks': openBulkMoveBookmarks(); break;
    case 'bulk-trash-bookmarks': openBulkTrashBookmarks(); break;
    case 'bulk-delete-folders': openBulkDeleteFolders(); break;
    case 'confirm-bulk-trash': {
      const ids = [...state.selectedBookmarkIds];
      const previousStates = ids.map(id => getBookmark(id)).filter(Boolean).map(bookmarkTrashSnapshot);
      setBusy(button, true, '移動中…');
      try {
        const deletedAt = await firebaseStore.moveBookmarksToTrash(ids);
        clearSelection(true);
        await reload();
        closeModal();
        toastSyncedWithUndo(`已將 ${ids.length} 個網頁移至回收桶`, async () => {
          await firebaseStore.undoBookmarksToTrash(previousStates, deletedAt);
          await reload();
        });
      }
      catch (error) { setBusy(button, false); toast(error.message || '移至回收桶失敗。', 'error'); }
      break;
    }
    case 'sign-out':
      if (!window.confirm('要登出 Google 帳號嗎？雲端收藏會保留在你的 Firebase 帳號中。')) break;
      await signOut(auth);
      break;
    case 'clear-search': {
      const previousNavigation = appNavigationSnapshot();
      state.query = '';
      resetSearchFilters();
      $('#searchInput').value = '';
      recordAppNavigation(previousNavigation, appNavigationSnapshot(0));
      render();
      $('#searchInput').focus();
      break;
    }
    default: break;
  }
}

$('#googleSignIn').addEventListener('click', async event => {
  const button = event.currentTarget;
  if (embeddedBrowser) {
    showAuthBrowserNotice(embeddedBrowser);
    toast('請先從右上角選擇「在瀏覽器開啟」，再使用 Google 登入。', 'error');
    return;
  }
  setBusy(button, true, '正在連線 Google…');
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    const errorText = `${error.code || ''} ${error.message || ''}`;
    const storageStateError = /missing initial state|sessionstorage|storage-partitioned|web-storage-unsupported|initial state/i.test(errorText);
    const popupBlocked = error.code === 'auth/popup-blocked';
    if (storageStateError || popupBlocked) showAuthBrowserNotice('其他 App');
    const message = error.code === 'auth/unauthorized-domain'
      ? '這個網站網域尚未加入 Firebase Authentication 的授權網域。'
      : error.code === 'auth/operation-not-allowed'
        ? 'Firebase 專案尚未啟用 Google 登入。'
        : error.code === 'auth/popup-closed-by-user'
          ? '你已關閉 Google 登入視窗。'
          : popupBlocked
            ? '瀏覽器封鎖了 Google 登入視窗。請改用 Safari 或 Chrome，或從 App 選擇「在瀏覽器開啟」。'
            : storageStateError
              ? '目前的瀏覽器無法保留 Google 登入所需的暫存資料。請改用 Safari 或 Chrome，或從 App 選擇「在瀏覽器開啟」。'
              : 'Google 登入暫時無法完成，請確認網路連線後再試；若你是從 LINE 開啟，請選「在瀏覽器開啟」。';
    toast(message, 'error');
  } finally {
    setBusy(button, false);
  }
});

let authChangeVersion = 0;
$('#authLoadingRetry').addEventListener('click', () => window.location.reload());
onAuthStateChanged(auth, async user => {
  const version = ++authChangeVersion;
  try {
    if (!user) {
      await firebaseStore.setUser(null);
      if (version !== authChangeVersion) return;
      state.user = null; state.folders = []; state.bookmarks = []; state.query = ''; resetSearchFilters(); state.folderId = null; state.view = 'home'; state.folderSortBy = 'custom';
      $('#workspace').classList.add('hidden'); $('#mobileBottomNav').classList.add('hidden'); $('#authLoadingScreen').classList.add('hidden'); $('#authScreen').classList.remove('hidden'); $('#searchInput').value = '';
      return;
    }
    $('#authScreen').classList.add('hidden');
    $('#authLoadingScreen').classList.remove('hidden');
    $('#authLoadingRetry').classList.add('hidden');
    $('#authLoadingMessage').textContent = '正在載入你的收藏…';
    const snapshot = await firebaseStore.setUser(user);
    if (version !== authChangeVersion || !snapshot) return;
    refresh(snapshot);
    await loadLocalFolderCovers(snapshot.user.uid);
    state.folderSortBy = loadFolderSort();
    loadPreferences();
    const initialScrollY = initializeAppNavigation();
    const profileName = snapshot.user.displayName || 'Google 使用者';
    const profileEmail = snapshot.user.email || 'Google 帳號';
    const profileInitial = (snapshot.user.displayName || snapshot.user.email || 'G').trim().charAt(0).toUpperCase();
    $('#profileName').textContent = profileName;
    $('#profileEmail').textContent = profileEmail;
    $('#profileAvatar').textContent = profileInitial;
    document.querySelector('.mobile-profile-copy strong').textContent = profileName;
    document.querySelector('.mobile-profile-copy span').textContent = profileEmail;
    document.querySelector('.mobile-profile-avatar').textContent = profileInitial;
    $('#authLoadingScreen').classList.add('hidden'); $('#authScreen').classList.add('hidden');
    $('#workspace').classList.remove('hidden');
    $('#mobileBottomNav').classList.remove('hidden');
    render();
    window.scrollTo({ top: initialScrollY, behavior: 'instant' });
    if (!hasSeenSiteTour(snapshot.user.uid)) {
      window.clearTimeout(siteTourOpenTimer);
      siteTourOpenTimer = window.setTimeout(() => {
        if (state.user?.uid === snapshot.user.uid && !hasSeenSiteTour(snapshot.user.uid) && !$('#workspace').classList.contains('hidden')) showSiteTour();
      }, 350);
    }
  } catch (error) {
    if (version === authChangeVersion) {
      $('#authLoadingMessage').textContent = '暫時無法載入資料，請重新整理後再試。';
      $('#authLoadingRetry').classList.remove('hidden');
      toast(`無法載入 Firebase 雲端資料：${error.message}`, 'error');
    }
  }
});

function closeFolderCardMenus() {
  document.querySelectorAll('.drive-folder.menu-open').forEach(folder => folder.classList.remove('menu-open'));
  document.querySelectorAll('.folder-card-menu').forEach(menu => menu.classList.add('hidden'));
  document.querySelectorAll('[data-folder-menu-toggle]').forEach(button => button.setAttribute('aria-expanded', 'false'));
}

document.addEventListener('click', event => {
  const mobileAddMenu = $('#mobileAddMenu');
  if (mobileAddMenu && !mobileAddMenu.contains(event.target) && !event.target.closest('#mobileAddToggle')) closeMobileAddMenu();
  const menuToggle = event.target.closest('[data-folder-menu-toggle]');
  if (menuToggle) {
    const folder = menuToggle.closest('.drive-folder');
    const menu = folder.querySelector('.folder-card-menu');
    const shouldOpen = menu.classList.contains('hidden');
    closeFolderCardMenus();
    if (shouldOpen) {
      folder.classList.add('menu-open');
      menu.classList.remove('hidden');
      menuToggle.setAttribute('aria-expanded', 'true');
    }
    return;
  }
  const clickedFolderMenu = event.target.closest('.folder-card-menu');
  if (!clickedFolderMenu) closeFolderCardMenus();
  const viewButton = event.target.closest('[data-view]');
  if (viewButton) { if (viewButton.closest('#modal')) closeModal(); switchView(viewButton.dataset.view); return; }
  const folderButton = event.target.closest('[data-folder]');
  if (folderButton) { switchView('all', folderButton.dataset.folder); return; }
  const actionButton = event.target.closest('[data-action]');
  if (actionButton) { closeFolderCardMenus(); void performAction(actionButton.dataset.action, actionButton.dataset.id, actionButton); return; }
  const selectedFolder = event.target.closest('[data-select-folder]');
  if (selectedFolder) {
    const folder = getFolder(selectedFolder.dataset.selectFolder);
    if (!folder) return;
    const firstSelected = [...state.selectedFolderIds].map(getFolder).find(Boolean);
    if (firstSelected && firstSelected.parentId !== folder.parentId) return toast('請在相同層級選取資料夾。', 'error');
    if (state.selectedFolderIds.has(folder.id)) state.selectedFolderIds.delete(folder.id);
    else state.selectedFolderIds.add(folder.id);
    render();
    return;
  }
  const selectedBookmark = event.target.closest('[data-select-bookmark]');
  if (selectedBookmark) {
    const bookmarkId = selectedBookmark.dataset.selectBookmark;
    if (state.selectedBookmarkIds.has(bookmarkId)) state.selectedBookmarkIds.delete(bookmarkId);
    else state.selectedBookmarkIds.add(bookmarkId);
    render();
    return;
  }
  const openTarget = event.target.closest('[data-open]');
  const clickedButton = event.target.closest('button');
  if (openTarget && (!clickedButton || clickedButton === openTarget)) void openBookmark(openTarget.dataset.open);
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#mobileAddMenu').classList.contains('hidden')) { closeMobileAddMenu(); return; }
  if (event.key === 'Escape' && document.querySelector('.drive-folder.menu-open')) { closeFolderCardMenus(); return; }
  const selectedBookmark = event.target.closest?.('[data-select-bookmark]');
  if (selectedBookmark && (event.key === 'Enter' || event.key === ' ') && !event.target.closest('button')) {
    event.preventDefault();
    const bookmarkId = selectedBookmark.dataset.selectBookmark;
    if (state.selectedBookmarkIds.has(bookmarkId)) state.selectedBookmarkIds.delete(bookmarkId);
    else state.selectedBookmarkIds.add(bookmarkId);
    render();
    return;
  }
  const card = event.target.closest?.('[data-open]');
  if (card && (event.key === 'Enter' || event.key === ' ') && !event.target.closest('button')) { event.preventDefault(); void openBookmark(card.dataset.open); }
  if (event.key === 'Escape' && !$('#modalBackdrop').classList.contains('hidden')) {
    if ($('#modal').classList.contains('site-tour-modal')) closeSiteTour();
    else closeModal();
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !$('#workspace').classList.contains('hidden')) { event.preventDefault(); $('#searchInput').focus(); }
});

$('#searchInput').addEventListener('input', event => {
  const previousNavigation = appNavigationSnapshot();
  const previousQuery = state.query;
  state.query = event.target.value.trim();
  if (!state.query) resetSearchFilters();
  clearSelection();
  if (state.query && ['trash', 'memories', 'settings', 'faq'].includes(state.view)) state.view = 'all';
  if (previousQuery !== state.query) {
    const method = previousQuery && state.query ? 'replace' : 'push';
    recordAppNavigation(previousNavigation, appNavigationSnapshot(state.query ? 0 : window.scrollY), method);
  }
  render();
});
document.addEventListener('change', event => {
  const control = event.target.closest('[data-pref]');
  if (!control) return;
  const key = control.dataset.pref;
  preferences[key] = control.type === 'checkbox' ? control.checked : key === 'reminderDays' ? Number(control.value) : control.value;
  savePreferences();
  render();
  if (key === 'reminderDays') toast(`回憶提醒已調整為 ${preferences.reminderDays} 天。`);
  if (key === 'reminderMode') toast(`久未開啟網頁已改為${preferences.reminderMode === 'random' ? '隨機挑選' : '依最久未開啟排序'}。`);
});
$('#clearSearch').addEventListener('click', () => performAction('clear-search'));
$('#mobileMenu').addEventListener('click', () => setMobileMenuOpen(!$('#sidebar').classList.contains('open')));
$('#mobileMenuBackdrop').addEventListener('click', () => setMobileMenuOpen(false));
$('#modalBackdrop').addEventListener('click', event => {
  if (event.target !== $('#modalBackdrop')) return;
  if ($('#modal').classList.contains('site-tour-modal')) closeSiteTour();
  else closeModal();
});
window.addEventListener('resize', () => {
  if (!$('#modalBackdrop').classList.contains('hidden') && $('#modal').classList.contains('site-tour-modal')) {
    positionSiteTour();
    scrollSiteTourTargetIntoView();
    positionSiteTour();
  }
});
window.addEventListener('offline', () => $('#offlineBanner').classList.remove('hidden'));
window.addEventListener('online', () => $('#offlineBanner').classList.add('hidden'));
if (!navigator.onLine) $('#offlineBanner').classList.remove('hidden');
