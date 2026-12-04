/**
 * ============================================================
 *  microCMS 連携スクリプト
 *  一橋大学体育会ハンドボール部 HP
 * ============================================================
 *
 *  【設定方法】
 *  1. microCMS (https://microcms.io/) で無料アカウントを作成
 *  2. サービスを作成（例: hitotsubashi-handball）
 *  3. 「blog」というAPI（リスト形式）を作成し、以下のフィールドを追加:
 *       - title       : テキストフィールド（記事タイトル）
 *       - category    : テキストフィールド（MATCH / BLOG / NEWS）
 *       - thumbnail   : 画像フィールド（サムネイル画像）
 *       - body        : リッチエディタ（本文）
 *  4. APIキーをコピーして下の MICROCMS_API_KEY に貼り付け
 *  5. サービスIDを下の MICROCMS_SERVICE_ID に貼り付け
 *
 *  ⚠️ セキュリティ: microCMS管理画面でAPIキーに
 *     「参照のみ」権限 + ドメイン制限を設定してください
 * ============================================================
 */

const MICROCMS_CONFIG = window.MICROCMS_CONFIG || {};
const MICROCMS_SERVICE_ID = MICROCMS_CONFIG.serviceId || '';
const MICROCMS_API_KEY = MICROCMS_CONFIG.apiKey || '';
const MICROCMS_API_NAME   = 'blog';             // microCMSで作成したAPI名
const MICROCMS_CALENDAR_API_NAME = 'calendar';
const MICROCMS_SITE_SETTINGS_API_NAME = 'site-settings';
const MICROCMS_MEMBERS_API_NAME = 'members';
const MICROCMS_GALLERY_API_NAME = 'gallery';
const MICROCMS_HISTORY_API_NAME = 'history';
const PUBLIC_SITE_SETTINGS_FIELDS = Object.freeze([
  'heroImage', 'heroVideo', 'heroImageAlt', 'aboutPageImage', 'membersPageImage',
  'matchesPageImage', 'mediaPageImage', 'recruitPageImage', 'obogPageImage',
  'leagueName', 'playerCount', 'managerCount', 'activityDays', 'activityLocation',
  'presidentName', 'presidentPhoto', 'presidentMessage', 'captainName', 'captainPhoto', 'captainMessage',
  'recruitMessageTitle', 'recruitMessageBody',
  'visionMessage',
  'contactUrl', 'privacyPolicyUrl', 'legacyArchiveUrl',
  'beginnerRate', 'weeklyPracticeDays',
]);
const PUBLIC_MEMBER_FIELDS = Object.freeze([
  'id', 'name', 'romanizedName', 'grade', 'photo', 'faculty', 'highSchool',
  'comment', 'position', 'height', 'status',
]);
const CALENDAR_TYPE_CLASSES = Object.freeze({
  '通常練習': 'practice',
  '練習試合': 'scrimmage',
  '公式戦': 'official',
  'その他': 'other',
});

function toJstDateString(value) {
  if (value === undefined || value === null || value === '') return '';
  const source = String(value).trim();
  const dateOnly = source.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const validationDate = new Date(Date.UTC(year, month - 1, day));
    if (validationDate.getUTCFullYear() !== year
      || validationDate.getUTCMonth() !== month - 1
      || validationDate.getUTCDate() !== day) return '';
    // 日付だけの値は「その日」を指すため、タイムゾーン変換せず保持する。
    return source;
  }

  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(source);
  const isoDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/i.test(source);
  const parseValue = !hasTimezone && isoDateTime ? `${source}+09:00` : source;
  const date = new Date(parseValue);
  if (!Number.isFinite(date.getTime())) return '';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function normalizeCalendarEvent(item = {}) {
  const sourceDate = String(item.data || item.date || '');
  const rawType = (Array.isArray(item.type) ? item.type[0] : item.type) || '';
  const rawMatchResult = (Array.isArray(item.matchResult) ? item.matchResult[0] : item.matchResult) || '';
  const normalizedType = String(rawType).trim();
  const type = Object.hasOwn(CALENDAR_TYPE_CLASSES, normalizedType) ? normalizedType : 'その他';

  return {
    ...item,
    dateKey: toJstDateString(sourceDate),
    repeatEndDateKey: toJstDateString(item.repeatEndDate),
    startTime: String(item.startTime || '').trim(),
    endTime: String(item.endTime || '').trim(),
    type,
    matchResult: String(rawMatchResult).trim(),
  };
}

function getCalendarEventTimestamp(event) {
  const normalizedEvent = normalizeCalendarEvent(event);
  if (!normalizedEvent.dateKey) return Number.NaN;

  const time = /^\d{2}:\d{2}$/.test(normalizedEvent.startTime)
    ? normalizedEvent.startTime
    : '00:00';
  return new Date(`${normalizedEvent.dateKey}T${time}:00+09:00`).getTime();
}

function formatCalendarEventTime(event) {
  const normalizedEvent = normalizeCalendarEvent(event);
  if (normalizedEvent.startTime && normalizedEvent.endTime) {
    return `${normalizedEvent.startTime} - ${normalizedEvent.endTime}`;
  }
  return normalizedEvent.startTime || normalizedEvent.endTime || '時間未定';
}

function setHomeScheduleEmpty(message) {
  const title = document.getElementById('home-event-title');
  const type = document.getElementById('home-event-type');
  const opponent = document.getElementById('home-event-opponent');
  const countdown = document.getElementById('countdown');
  const date = document.getElementById('home-event-date');
  const location = document.getElementById('home-event-location');

  if (title) {
    title.textContent = message;
    title.classList.add('is-empty');
  }
  if (type) type.hidden = true;
  if (opponent) opponent.hidden = true;
  if (countdown) countdown.hidden = true;
  if (date) date.textContent = '';
  if (location) location.textContent = '';
  window.handballNextMatchTimestamp = 0;
}

async function renderHomeSchedule() {
  const title = document.getElementById('home-event-title');
  const typeBadge = document.getElementById('home-event-type');
  if (!title || !typeBadge) return;

  if (!isConfigured()) {
    setHomeScheduleEmpty('予定を準備中です。');
    return;
  }

  try {
    const now = Date.now();
    const events = (await fetchCMSList(MICROCMS_CALENDAR_API_NAME, 100))
      .map(normalizeCalendarEvent)
      .map((event) => ({ ...event, timestamp: getCalendarEventTimestamp(event) }))
      .filter((event) => event.type === '公式戦' && Number.isFinite(event.timestamp) && event.timestamp >= now)
      .sort((first, second) => first.timestamp - second.timestamp);
    const event = events[0];

    if (!event) {
      setHomeScheduleEmpty('現在、公開中の予定はありません。');
      return;
    }

    title.textContent = String(event.title || event.type || '予定');
    title.classList.remove('is-empty');
    typeBadge.hidden = false;
    typeBadge.textContent = event.type;
    typeBadge.className = `match-label calendar-badge ${CALENDAR_TYPE_CLASSES[event.type]}`;

    const opponent = document.getElementById('home-event-opponent');
    if (opponent) {
      opponent.textContent = event.opponent ? `対戦相手：${event.opponent}` : '';
      opponent.hidden = !event.opponent;
    }

    const date = document.getElementById('home-event-date');
    const location = document.getElementById('home-event-location');
    const dateLabel = event.dateKey.replaceAll('-', '.');
    const timeLabel = formatCalendarEventTime(event);
    if (date) date.textContent = `${dateLabel} / ${timeLabel}`;
    if (location) location.textContent = event.location || '場所未定';

    const countdown = document.getElementById('countdown');
    if (countdown) countdown.hidden = false;
    window.handballNextMatchTimestamp = event.timestamp;
  } catch (error) {
    console.error('[microCMS schedule]', error);
    setHomeScheduleEmpty('予定を読み込めませんでした。');
  }
}

// ----------------------------------------------------------------
// カテゴリ別CSSクラス
// ----------------------------------------------------------------
const CATEGORY_CLASS = {
  MATCH : 'is-match',
  BLOG  : 'is-blog',
  NEWS  : 'is-news',
};

// ----------------------------------------------------------------
// 日付フォーマット  "2026-07-06T10:00:00.000Z" → "2026.07.06"
// ----------------------------------------------------------------
function formatMicroCMSDate(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

// ----------------------------------------------------------------
// microCMS からブログ一覧を取得
// ----------------------------------------------------------------
async function fetchCMSList(apiName, limit = 10, queryParams = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const query = new URLSearchParams({ limit: String(safeLimit), ...queryParams });
  const url = `https://${MICROCMS_SERVICE_ID}.microcms.io/api/v1/${encodeURIComponent(apiName)}?${query}`;
  const res = await fetch(url, {
    headers: { 'X-MICROCMS-API-KEY': MICROCMS_API_KEY },
  });
  if (!res.ok) throw new Error(`microCMS API error: ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data.contents)) throw new Error('Invalid microCMS response');
  return data.contents;
}

async function fetchCMSObject(apiName, fields = []) {
  const query = fields.length ? `?fields=${encodeURIComponent(fields.join(','))}` : '';
  const url = `https://${MICROCMS_SERVICE_ID}.microcms.io/api/v1/${encodeURIComponent(apiName)}${query}`;
  const res = await fetch(url, {
    headers: { 'X-MICROCMS-API-KEY': MICROCMS_API_KEY },
  });
  if (!res.ok) throw new Error(`microCMS API error: ${res.status}`);
  const data = await res.json();
  if (data && Array.isArray(data.contents)) return data.contents[0] || {};
  return data && typeof data === 'object' ? data : {};
}

function getCMSSelectValue(value) {
  return Array.isArray(value) ? String(value[0] || '') : String(value || '');
}

function getCMSImageURL(value) {
  const src = typeof value === 'string' ? value : value?.url;
  return safeContentURL(src);
}

async function copyShareURL(param, id, button) {
  const url = new URL(`${window.location.origin}${window.location.pathname}`);
  url.searchParams.set(param, String(id));
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url.href);
    } else {
      const input = document.createElement('textarea');
      input.value = url.href;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      const copied = document.execCommand('copy');
      input.remove();
      if (!copied) throw new Error('Clipboard copy failed');
    }
    if (button) {
      const original = button.dataset.originalLabel || button.textContent;
      button.dataset.originalLabel = original;
      button.textContent = button.dataset.copySuccessText || 'コピーしました！';
      window.setTimeout(() => { button.textContent = original; }, 1600);
    }
  } catch (error) {
    console.error('[share link]', error);
    if (button) button.textContent = 'コピーできませんでした';
  }
}

function renderMonthlyScheduleImage(value, source = 'site-settings') {
  const section = document.getElementById('monthly-schedule-section');
  const image = document.getElementById('monthly-schedule-image');
  if (!section || !image) return;

  const imageURL = getCMSImageURL(value);
  if (!imageURL) return;

  const sourcePriority = { calendar: 1, 'site-settings': 2 };
  const currentSource = section.dataset.source || '';
  if ((sourcePriority[currentSource] || 0) > (sourcePriority[source] || 0)) return;

  image.src = imageURL;
  image.alt = '今月のスケジュール';
  section.dataset.source = source;
  section.hidden = false;
}

function setCMSLink(id, value, fallbackURL = '') {
  const link = document.getElementById(id);
  if (!link) return;
  const href = safeContentURL(value) || safeContentURL(fallbackURL);
  if (!href) {
    link.hidden = true;
    link.closest('li')?.setAttribute('hidden', '');
    return;
  }
  link.href = href;
  link.hidden = false;
  link.closest('li')?.removeAttribute('hidden');
}

function applyContactNavigation(contactURL) {
  const href = safeContentURL(contactURL) || 'recruit.html#contact';
  document.querySelectorAll('.contact-nav-link').forEach((link) => {
    link.href = href;
  });
}

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderCMSGreeting(container, role, name, photo, message) {
  // 写真だけでは挨拶として表示せず、名前か本文がある場合にカードを作る。
  if (!name && !message) return false;
  const card = createElement('article', 'greeting-card');
  if (photo) {
    const imageWrap = createElement('div', 'greeting-img');
    const image = createElement('img', '', '');
    image.src = photo;
    image.alt = name || role;
    image.loading = 'lazy';
    image.addEventListener('error', () => imageWrap.remove(), { once: true });
    imageWrap.appendChild(image);
    card.appendChild(imageWrap);
  }
  const content = createElement('div', 'greeting-content');
  content.appendChild(createElement('div', 'greeting-role', role));
  if (name) content.appendChild(createElement('h4', 'greeting-name', name));
  if (message) content.appendChild(createElement('p', 'greeting-text', message));
  card.appendChild(content);
  container.appendChild(card);
  return true;
}

function applySiteSettings(settings) {
  renderMonthlyScheduleImage(settings.monthlyScheduleImage, 'site-settings');
  const heroImage = document.querySelector('.hero-image');
  const heroVideo = document.querySelector('.hero-video');
  const heroURL = getCMSImageURL(settings.heroImage);
  const heroVideoURL = getCMSImageURL(settings.heroVideo);
  if (heroImage && heroURL) heroImage.src = heroURL;
  if (heroImage && settings.heroImageAlt) heroImage.alt = String(settings.heroImageAlt);

  if (heroVideo) {
    if (heroVideoURL) {
      heroVideo.autoplay = true;
      heroVideo.loop = true;
      heroVideo.muted = true;
      heroVideo.playsInline = true;
      heroVideo.setAttribute('autoplay', '');
      heroVideo.setAttribute('muted', '');
      heroVideo.setAttribute('loop', '');
      heroVideo.setAttribute('playsinline', '');
      heroVideo.src = heroVideoURL;
      heroVideo.hidden = false;
      if (heroImage) heroImage.hidden = true;
      heroVideo.onerror = () => {
        heroVideo.hidden = true;
        if (heroImage) heroImage.hidden = false;
      };
      heroVideo.load();
      heroVideo.play().catch(() => {});
    } else {
      heroVideo.pause();
      heroVideo.removeAttribute('src');
      heroVideo.load();
      heroVideo.hidden = true;
      heroVideo.onerror = null;
      if (heroImage) heroImage.hidden = false;
    }
  }

  const pageName = location.pathname.split('/').pop().replace(/\.html?$/i, '') || 'index';
  const pageImageField = {
    about: 'aboutPageImage',
    members: 'membersPageImage',
    matches: 'matchesPageImage',
    media: 'mediaPageImage',
    recruit: 'recruitPageImage',
    obog: 'obogPageImage',
  }[pageName];
  const pageHeader = document.querySelector('.page-header');
  const pageImage = pageImageField ? getCMSImageURL(settings[pageImageField]) : '';
  if (pageHeader && pageImage) {
    pageHeader.style.backgroundImage = `linear-gradient(rgba(0, 0, 0, 0.66), rgba(0, 0, 0, 0.66)), url("${pageImage}")`;
    pageHeader.style.backgroundPosition = 'center';
    pageHeader.style.backgroundSize = 'cover';
  }

  const recruitImage = getCMSImageURL(settings.recruitPageImage);
  const obogImage = getCMSImageURL(settings.obogPageImage);
  const recruitCardImage = document.querySelector('.recruit-card .target-img-wrap img');
  const obogCardImage = document.querySelector('.obog-card .target-img-wrap img');
  const recruitBannerImage = document.querySelector('.banner-img');
  if (recruitImage && recruitCardImage) recruitCardImage.src = recruitImage;
  if (obogImage && obogCardImage) obogCardImage.src = obogImage;
  if (recruitImage && recruitBannerImage) recruitBannerImage.src = recruitImage;

  const aboutValues = [
    String(settings.activityDays || '').trim(),
    String(settings.activityLocation || '').trim(),
    settings.playerCount !== undefined && settings.playerCount !== ''
      ? `選手 ${settings.playerCount}名${settings.managerCount !== undefined && settings.managerCount !== '' ? ` / マネージャー ${settings.managerCount}名` : ''}`
      : '',
    String(settings.leagueName || '').trim(),
  ];
  aboutValues.forEach((value, index) => {
    const cell = document.getElementById(`about-info-value-${index + 1}`);
    if (!cell || !value) return;
    cell.textContent = value;
    cell.style.whiteSpace = 'pre-line';
    cell.closest('tr')?.removeAttribute('hidden');
  });

  const greetings = document.getElementById('cms-greetings');
  const greetingsSection = document.getElementById('cms-greetings-section');
  if (greetings && greetingsSection) {
    greetings.replaceChildren();
    greetingsSection.hidden = true;
    const presidentVisible = renderCMSGreeting(
      greetings,
      '部長 / PRESIDENT',
      String(settings.presidentName || '').trim(),
      getCMSImageURL(settings.presidentPhoto),
      String(settings.presidentMessage || '').trim(),
    );
    const captainVisible = renderCMSGreeting(
      greetings,
      '主将 / CAPTAIN',
      String(settings.captainName || '').trim(),
      getCMSImageURL(settings.captainPhoto),
      String(settings.captainMessage || '').trim(),
    );
    greetingsSection.hidden = !presidentVisible && !captainVisible;
  }

  const recruitMessageTitle = document.getElementById('recruit-message-title');
  const recruitMessageBody = document.getElementById('recruit-message-body');
  const cmsRecruitTitle = String(settings.recruitMessageTitle || '').trim();
  const cmsRecruitBody = String(settings.recruitMessageBody || '').trim();
  if (recruitMessageTitle && cmsRecruitTitle) recruitMessageTitle.textContent = cmsRecruitTitle;
  if (recruitMessageBody && cmsRecruitBody) recruitMessageBody.textContent = cmsRecruitBody;

  const visionMessage = document.getElementById('about-vision-message');
  const cmsVisionMessage = String(settings.visionMessage || '').trim();
  if (visionMessage && cmsVisionMessage) visionMessage.textContent = cmsVisionMessage;

  setCMSLink('footer-contact-link', settings.contactUrl, 'recruit.html#contact');
  applyContactNavigation(settings.contactUrl);
  setCMSLink('footer-privacy-link', settings.privacyPolicyUrl);
  setCMSLink('legacy-hp-link', settings.legacyArchiveUrl, 'https://www.hit-u-handball.com/blog_top/');
  setCMSLink('recruit-contact-link', settings.contactUrl);
  const recruitContactPending = document.getElementById('recruit-contact-pending');
  if (recruitContactPending) recruitContactPending.hidden = Boolean(safeContentURL(settings.contactUrl));

  const recruitNumbers = document.getElementById('cms-recruit-numbers');
  const beginnerRate = document.getElementById('recruit-beginner-rate');
  const weeklyPracticeDays = document.getElementById('recruit-practice-days');
  const beginnerRateBox = document.getElementById('recruit-beginner-box');
  const practiceDaysBox = document.getElementById('recruit-practice-box');
  let hasRecruitNumbers = false;
  if (beginnerRate && settings.beginnerRate !== undefined && settings.beginnerRate !== '') {
    beginnerRate.textContent = `${settings.beginnerRate}%`;
    hasRecruitNumbers = true;
    if (beginnerRateBox) beginnerRateBox.hidden = false;
  }
  if (weeklyPracticeDays && settings.weeklyPracticeDays !== undefined && settings.weeklyPracticeDays !== '') {
    weeklyPracticeDays.textContent = String(settings.weeklyPracticeDays);
    hasRecruitNumbers = true;
    if (practiceDaysBox) practiceDaysBox.hidden = false;
  }
  if (recruitNumbers) recruitNumbers.hidden = !hasRecruitNumbers;

  const numbersSection = document.getElementById('cms-recruit-numbers')?.closest('section');
  if (numbersSection) numbersSection.hidden = !hasRecruitNumbers;

  const legacyBanner = document.getElementById('legacy-hp-banner');
  if (legacyBanner) legacyBanner.hidden = !safeContentURL(settings.legacyArchiveUrl)
    && !safeContentURL('https://www.hit-u-handball.com/blog_top/');
}

async function renderSiteSettings() {
  if (!isConfigured()) return;
  try {
    const settings = await fetchCMSObject(MICROCMS_SITE_SETTINGS_API_NAME, PUBLIC_SITE_SETTINGS_FIELDS);
    applySiteSettings(settings);
  } catch (error) {
    console.error('[microCMS site-settings]', error);
  }
}

function getCMSFieldText(value) {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value)) return value.map(getCMSFieldText).filter(Boolean).join('、');
  if (typeof value === 'object') return String(value.name || value.text || value.label || '').trim();
  return String(value).trim();
}

function normalizeMemberGrade(value) {
  const grade = getCMSSelectValue(value).normalize('NFKC').trim().toUpperCase();
  const gradeMap = {
    '1年': '1年',
    '2年': '2年',
    '3年': '3年',
    '4年': '4年',
    STAFF: 'STAFF',
  };
  return gradeMap[grade] || 'その他';
}

function appendMemberProfileField(container, label, value) {
  const text = getCMSFieldText(value);
  if (!text) return;
  const row = createElement('div', 'member-profile-row');
  row.appendChild(createElement('dt', '', label));
  row.appendChild(createElement('dd', '', text));
  container.appendChild(row);
}

function openMemberProfile(member, trigger) {
  const dialog = document.getElementById('member-profile-dialog');
  const image = document.getElementById('member-profile-photo');
  const imageWrap = document.getElementById('member-profile-photo-wrap');
  const name = document.getElementById('member-profile-name-text');
  const romanizedName = document.getElementById('member-profile-romanized-name');
  const fields = document.getElementById('member-profile-fields');
  if (!dialog || !image || !imageWrap || !name || !romanizedName || !fields) return;

  const memberName = getCMSFieldText(member.name) || '氏名未登録';
  const photoURL = getCMSImageURL(member.photo);
  name.textContent = memberName;
  romanizedName.textContent = getCMSFieldText(member.romanizedName);
  romanizedName.hidden = !romanizedName.textContent;
  imageWrap.hidden = !photoURL;
  if (photoURL) {
    image.src = photoURL;
    image.alt = `${memberName}さんのプロフィール写真`;
  } else {
    image.removeAttribute('src');
    image.alt = '';
  }

  fields.replaceChildren();
  const normalizedGrade = normalizeMemberGrade(member.grade);
  const knownFields = [
    ['会員区分', member.status],
    ['学年', normalizedGrade === 'その他' ? member.grade : normalizedGrade],
    ['学部', member.faculty],
    ['ポジション', member.position],
    ['身長', member.height],
    ['出身高校', member.highSchool],
    ['一言コメント', member.comment],
  ];
  knownFields.forEach(([label, value]) => appendMemberProfileField(fields, label, value));

  const knownKeys = new Set([
    'id', 'createdAt', 'updatedAt', 'publishedAt', 'revisedAt',
    'name', 'romanizedName', 'grade', 'photo', 'faculty', 'position', 'height', 'highSchool', 'comment', 'status',
  ]);
  Object.entries(member).forEach(([key, value]) => {
    if (!knownKeys.has(key)) appendMemberProfileField(fields, key, value);
  });

  dialog.onclose = () => trigger?.focus();
  dialog.showModal();
  dialog.querySelector('[data-member-dialog-close]')?.focus();
}

function renderMembers(members) {
  const container = document.getElementById('cms-members');
  if (!container) return;
  const safeMembers = Array.isArray(members)
    ? members.filter((member) => {
      if (!member || typeof member !== 'object') return false;
      const status = getCMSSelectValue(member.status).normalize('NFKC').trim();
      return !status || status === '現役';
    })
    : [];
  if (!safeMembers.length) {
    container.replaceChildren(createElement('p', 'members-status', 'メンバー情報は準備中です。'));
    return;
  }

  const gradeOrder = ['4年', '3年', '2年', '1年', 'STAFF', 'その他'];
  const cardsById = new Map();
  const fragments = gradeOrder.map((grade) => {
    const group = safeMembers.filter((member) => normalizeMemberGrade(member.grade) === grade);
    if (!group.length) return null;
    const section = createElement('section', 'year-section');
    const gradeTitles = { '1年': '1st Year', '2年': '2nd Year', '3年': '3rd Year', '4年': '4th Year', STAFF: 'STAFF', 'その他': 'MEMBERS' };
    section.appendChild(createElement('h3', 'year-title', gradeTitles[grade]));
    const grid = createElement('div', 'member-grid');

    group.forEach((member) => {
      const card = createElement('button', 'member-card', '');
      card.type = 'button';
      card.setAttribute('aria-haspopup', 'dialog');
      if (member.id) card.dataset.memberId = String(member.id);
      const photoURL = getCMSImageURL(member.photo);
      if (photoURL) {
        const photo = createElement('span', 'member-img');
        const image = createElement('img', '', '');
        image.src = photoURL;
        image.alt = `${getCMSFieldText(member.name) || '部員'}さんのプロフィール写真`;
        image.loading = 'lazy';
        image.addEventListener('error', () => photo.remove(), { once: true });
        photo.appendChild(image);
        card.appendChild(photo);
      }

      const info = createElement('span', 'member-info');
      const memberName = getCMSFieldText(member.name) || '氏名未登録';
      const name = createElement('span', 'member-name', memberName);
      info.appendChild(name);
      const faculty = getCMSFieldText(member.faculty);
      const position = getCMSFieldText(member.position);
      const basics = createElement('span', 'member-basics');
      basics.textContent = [faculty, position].filter(Boolean).join(' ・ ');
      card.setAttribute('aria-label', `${memberName}。${basics.textContent}。詳細を見る`);
      info.appendChild(basics);
      info.appendChild(createElement('span', 'member-card-hint', '詳細を見る →'));
      card.appendChild(info);
      card.addEventListener('click', () => openMemberProfile(member, card));
      if (member.id) cardsById.set(String(member.id), { member, card });
      grid.appendChild(card);
    });

    section.appendChild(grid);
    return section;
  }).filter(Boolean);

  container.replaceChildren(...fragments);

  const requestedId = new URLSearchParams(window.location.search).get('id');
  const requestedMember = requestedId ? cardsById.get(requestedId) : null;
  if (requestedMember) {
    requestAnimationFrame(() => openMemberProfile(requestedMember.member, requestedMember.card));
  }
}

async function renderCMSMembers() {
  const container = document.getElementById('cms-members');
  if (!container || !isConfigured()) return;
  try {
    const fields = PUBLIC_MEMBER_FIELDS.join(',');
    const [currentMembers, legacyMembers] = await Promise.all([
      fetchCMSList(MICROCMS_MEMBERS_API_NAME, 100, {
        filters: 'status[contains]現役',
        orders: 'createdAt',
        fields,
      }),
      fetchCMSList(MICROCMS_MEMBERS_API_NAME, 100, {
        filters: 'status[not_exists]',
        orders: 'createdAt',
        fields,
      }),
    ]);
    const uniqueMembers = new Map();
    [...currentMembers, ...legacyMembers].forEach((member) => {
      if (member?.id) uniqueMembers.set(String(member.id), member);
    });
    renderMembers([...uniqueMembers.values()]);
  } catch (error) {
    console.error('[microCMS members]', error);
    container.replaceChildren(createElement('p', 'members-status', 'メンバー情報を読み込めませんでした。'));
  }
}

function renderGalleryItems(items) {
  const grid = document.getElementById('microcms-gallery-grid');
  const isHome = pageIsHome();
  if (!grid && !isHome) return;
  if (grid && !isHome) {
    renderGalleryAlbums(items);
    return;
  }
  if (!items.length && grid) {
    grid.replaceChildren(createElement('p', 'gallery-status', 'ギャラリーは準備中です。'));
    if (isHome) document.querySelector('.freshmen-banner-section')?.setAttribute('hidden', '');
    return;
  }

  const sortedItems = [...items].sort((first, second) => Number(first.displayOrder || 0) - Number(second.displayOrder || 0));
  const cards = sortedItems.map((item) => {
    const imageURL = getCMSImageURL(item.image);
    if (!imageURL) return null;
    const figure = createElement('figure', 'gallery-item');
    const image = createElement('img', '', '');
    image.src = imageURL;
    image.alt = String(item.title || 'ギャラリー写真');
    image.loading = 'lazy';
    figure.appendChild(image);
    const category = getCMSSelectValue(item.category);
    if (category) figure.appendChild(createElement('span', 'gallery-category', category));
    if (item.title) figure.appendChild(createElement('figcaption', 'gallery-caption', String(item.title)));
    return figure;
  }).filter(Boolean);

  if (grid) grid.replaceChildren(...cards);
  if (isHome) {
    const recruitPoster = sortedItems.find((item) => getCMSSelectValue(item.category) === '新歓');
    const bannerImage = document.querySelector('.banner-img');
    const bannerSection = document.querySelector('.freshmen-banner-section');
    const recruitURL = getCMSImageURL(recruitPoster?.image);
    if (bannerImage && recruitURL) {
      bannerImage.src = recruitURL;
      bannerImage.alt = String(recruitPoster.title || '新歓ポスター');
      if (bannerSection) bannerSection.hidden = false;
    } else if (bannerSection) {
      bannerSection.hidden = true;
    }
  }
}

function getGalleryImages(item) {
  const values = Array.isArray(item?.images) ? item.images : (item?.image ? [item.image] : []);
  return values.map((image) => ({ url: getCMSImageURL(image), alt: String(image?.alt || item?.title || 'アルバム写真') }))
    .filter((image) => image.url);
}

function renderGalleryAlbums(items) {
  const grid = document.getElementById('microcms-gallery-grid');
  if (!grid) return;
  const albumsByKey = new Map();
  (Array.isArray(items) ? items : []).forEach((item) => {
    const title = getCMSFieldText(item?.title);
    const category = getCMSSelectValue(item?.category).trim();
    const images = getGalleryImages(item);
    if (!images.length) return;
    const key = `${title}\u0000${category}`;
    if (!albumsByKey.has(key)) albumsByKey.set(key, { id: String(item?.id || `album-${albumsByKey.size + 1}`), title: title || '行事アルバム', category, images: [] });
    const album = albumsByKey.get(key);
    if (!album.id && item?.id) album.id = String(item.id);
    album.images.push(...images);
  });
  const albums = [...albumsByKey.values()];
  if (!albums.length) {
    grid.replaceChildren(createElement('p', 'gallery-status', '現在アルバムを準備中です'));
    return;
  }
  const albumDialog = document.getElementById('album-dialog');
  const photoGrid = document.getElementById('album-photo-grid');
  const lightbox = document.getElementById('photo-lightbox');
  const lightboxImage = document.getElementById('photo-lightbox-image');
  const openLightbox = (photo) => {
    if (!lightbox || !lightboxImage) return;
    lightboxImage.src = photo.url;
    lightboxImage.alt = photo.alt;
    lightbox.showModal();
  };
  const albumCards = new Map();
  grid.replaceChildren(...albums.map((album) => {
    const card = createElement('button', 'album-card');
    card.type = 'button';
    albumCards.set(album.id, card);
    card.setAttribute('aria-label', `${album.title}、写真${album.images.length}枚を見る`);
    const cover = document.createElement('img');
    cover.className = 'album-cover';
    cover.src = album.images[0].url;
    cover.alt = album.images[0].alt;
    cover.loading = 'lazy';
    const copy = createElement('span', 'album-card-copy');
    if (album.category) copy.appendChild(createElement('span', 'album-category', album.category));
    copy.appendChild(createElement('span', 'album-title', album.title));
    copy.appendChild(createElement('span', 'album-count', `写真 ${album.images.length}枚`));
    card.append(cover, copy);
    const openAlbum = () => {
      const title = document.getElementById('album-dialog-title');
      const category = document.getElementById('album-dialog-category');
      if (!albumDialog || !photoGrid) return;
      title.textContent = album.title;
      category.textContent = album.category;
      category.hidden = !album.category;
      photoGrid.replaceChildren(...album.images.map((photo) => {
        const button = createElement('button', 'album-photo-button');
        button.type = 'button';
        button.setAttribute('aria-label', '写真を拡大');
        const image = document.createElement('img');
        image.src = photo.url;
        image.alt = photo.alt;
        image.loading = 'lazy';
        button.appendChild(image);
        button.addEventListener('click', () => openLightbox(photo));
        return button;
      }));
      albumDialog.showModal();
      const copyButton = document.getElementById('album-copy-link');
      if (copyButton) {
        copyButton.dataset.param = 'album';
        copyButton.dataset.id = album.id;
      }
    };
    card.addEventListener('click', openAlbum);
    return card;
  }));
  albumDialog?.querySelector('.album-dialog-close')?.addEventListener('click', () => albumDialog.close());
  albumDialog?.addEventListener('click', (event) => { if (event.target === albumDialog) albumDialog.close(); });
  lightbox?.querySelector('.photo-lightbox-close')?.addEventListener('click', () => lightbox.close());
  lightbox?.addEventListener('click', (event) => { if (event.target === lightbox) lightbox.close(); });
  document.getElementById('album-copy-link')?.addEventListener('click', (event) => {
    const button = event.currentTarget;
    copyShareURL(button.dataset.param || 'album', button.dataset.id || '', button);
  });
  const requestedAlbumId = new URLSearchParams(window.location.search).get('album');
  if (requestedAlbumId && albumCards.has(requestedAlbumId)) {
    requestAnimationFrame(() => {
      albumCards.get(requestedAlbumId).scrollIntoView({ behavior: 'smooth', block: 'center' });
      albumCards.get(requestedAlbumId).click();
    });
  }
}

function pageIsHome() {
  return !location.pathname.split('/').pop() || location.pathname.split('/').pop() === 'index.html';
}

async function renderCMSGallery() {
  const grid = document.getElementById('microcms-gallery-grid');
  if ((!grid && !pageIsHome()) || !isConfigured()) return;
  try {
    renderGalleryItems(await fetchCMSList(MICROCMS_GALLERY_API_NAME, 100));
  } catch (error) {
    console.error('[microCMS gallery]', error);
    if (grid) grid.replaceChildren(createElement('p', 'gallery-status', 'ギャラリーを読み込めませんでした。'));
    if (pageIsHome()) document.querySelector('.freshmen-banner-section')?.setAttribute('hidden', '');
  }
}

function renderHistoryItems(items) {
  const historySection = document.getElementById('cms-history-section');
  const resultsContainer = document.getElementById('history-recent-results');
  const timelineContainer = document.getElementById('history-timeline');
  const resultsCard = document.getElementById('history-results-card');
  const timelineCard = document.getElementById('history-timeline-card');
  if (!historySection || !resultsContainer || !timelineContainer) return;

  const sortedItems = [...items].sort((first, second) => Number(first.displayOrder || 0) - Number(second.displayOrder || 0));
  const results = sortedItems.filter((item) => getCMSSelectValue(item.type) === '実績');
  const timeline = sortedItems.filter((item) => getCMSSelectValue(item.type) === '沿革');

  resultsContainer.replaceChildren(...results.map((item) => {
    const chartItem = createElement('article', 'history-chart-item');
    chartItem.appendChild(createElement('div', 'history-chart-year', String(item.year || '')));
    const content = createElement('div', 'history-chart-content');
    content.appendChild(createElement('span', '', String(item.content || '')));
    chartItem.appendChild(content);
    return chartItem;
  }));

  timelineContainer.replaceChildren(...timeline.map((item) => {
    const timelineItem = createElement('article', 'timeline-item');
    timelineItem.appendChild(createElement('div', 'timeline-year', String(item.year || '')));
    timelineItem.appendChild(createElement('div', 'timeline-content', String(item.content || '')));
    return timelineItem;
  }));

  if (resultsCard) resultsCard.hidden = !results.length;
  if (timelineCard) timelineCard.hidden = !timeline.length;
  historySection.hidden = !results.length && !timeline.length;
}

async function renderCMSHistory() {
  const historySection = document.getElementById('cms-history-section');
  if (!historySection || !isConfigured()) return;
  try {
    renderHistoryItems(await fetchCMSList(MICROCMS_HISTORY_API_NAME, 100));
  } catch (error) {
    console.error('[microCMS history]', error);
    historySection.hidden = true;
  }
}

async function fetchBlogs(limit = 10) {
  return fetchCMSList(MICROCMS_API_NAME, limit);
}

function escapeMicroCMSHTML(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

const RICH_TEXT_TAGS = new Set([
  'a', 'blockquote', 'br', 'em', 'h2', 'h3', 'h4', 'hr', 'img', 'li',
  'ol', 'p', 'strong', 'ul'
]);
const VOID_RICH_TEXT_TAGS = new Set(['br', 'hr', 'img']);

function safeContentURL(value, allowMailto = false) {
  try {
    const url = new URL(String(value || ''), window.location.href);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
    if (allowMailto && url.protocol === 'mailto:') return url.href;
  } catch {
    return '';
  }
  return '';
}

function appendSanitizedNode(parent, node) {
  if (node.nodeType === Node.TEXT_NODE) {
    parent.appendChild(document.createTextNode(node.textContent || ''));
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const tagName = node.tagName.toLowerCase();
  if (['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template'].includes(tagName)) return;

  if (!RICH_TEXT_TAGS.has(tagName)) {
    node.childNodes.forEach((child) => appendSanitizedNode(parent, child));
    return;
  }

  const safeElement = document.createElement(tagName);
  if (tagName === 'a') {
    const href = safeContentURL(node.getAttribute('href'), true);
    if (href) {
      safeElement.href = href;
      if (new URL(href).origin !== window.location.origin) {
        safeElement.target = '_blank';
        safeElement.rel = 'noopener noreferrer';
      }
    }
  }
  if (tagName === 'img') {
    const src = safeContentURL(node.getAttribute('src'));
    if (!src) return;
    safeElement.src = src;
    safeElement.alt = node.getAttribute('alt') || '';
    safeElement.loading = 'lazy';
  }

  parent.appendChild(safeElement);
  if (!VOID_RICH_TEXT_TAGS.has(tagName)) {
    node.childNodes.forEach((child) => appendSanitizedNode(safeElement, child));
  }
}

function sanitizeRichHTML(value) {
  const parsed = new DOMParser().parseFromString(String(value || ''), 'text/html');
  const fragment = document.createDocumentFragment();
  parsed.body.childNodes.forEach((node) => appendSanitizedNode(fragment, node));
  return fragment;
}

// ----------------------------------------------------------------
function getNewsExcerpt(value, maxLength = 120) {
  const source = String(value || '').replace(/<\/(?:p|div|li|h[1-6]|blockquote)\s*>|<br\s*\/?\s*>/gi, ' ');
  const plainText = new DOMParser().parseFromString(source, 'text/html')
    .body.textContent.replace(/\s+/g, ' ').trim();
  if (plainText.length <= maxLength) return plainText;
  return `${plainText.slice(0, maxLength).trimEnd()}…`;
}

function getCMSPostElementId(id) {
  return `cms-post-${String(id || '').replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

function focusCMSPostFromURL(posts) {
  const params = new URLSearchParams(window.location.search);
  const postId = params.get('blog') || params.get('id');
  if (!postId) return;
  const post = posts.find((item) => String(item.id || '') === postId);
  if (!post) return;

  const article = document.getElementById(getCMSPostElementId(post.id));
  if (!article) return;
  const details = article.querySelector('.news-details');
  if (details) details.open = true;
  requestAnimationFrame(() => {
    article.scrollIntoView({ behavior: 'smooth', block: 'start' });
    article.focus({ preventScroll: true });
  });
}

// 1枚のニュースカードをDOM APIで生成
// ----------------------------------------------------------------
function buildNewsCard(post, mode = 'full') {
  const article = document.createElement('article');
  article.className = 'news-card';
  if (mode === 'full' && post.id) {
    article.id = getCMSPostElementId(post.id);
    article.tabIndex = -1;
  }

  const thumbnail = document.createElement('div');
  thumbnail.className = 'news-thumb';
  const image = document.createElement('img');
  image.src = safeContentURL(post.thumbnail?.url) || 'images/IMG_1641.JPG';
  image.alt = String(post.title || '');
  image.loading = 'lazy';
  thumbnail.appendChild(image);

  const rawCategory = Array.isArray(post.category) ? post.category[0] : post.category;
  const category = ['BLOG', 'NEWS', 'MATCH'].includes(rawCategory) ? rawCategory : 'NEWS';
  const badge = document.createElement('span');
  badge.className = `category ${CATEGORY_CLASS[category]}`;
  badge.textContent = category;
  thumbnail.appendChild(badge);

  const body = document.createElement('div');
  body.className = 'news-body';
  const time = document.createElement('time');
  const publishedAt = post.publishedAt || post.createdAt;
  time.textContent = formatMicroCMSDate(publishedAt);
  if (publishedAt) time.dateTime = publishedAt;
  const title = document.createElement('h4');
  title.textContent = String(post.title || '（タイトルなし）');
  body.append(time, title);

  if (mode === 'preview') {
    const excerpt = createElement('p', 'news-excerpt', getNewsExcerpt(post.body) || '記事の概要はありません。');
    const readLabel = createElement('span', 'news-read-link', '記事を読む →');
    body.append(excerpt, readLabel);
  } else {
    const author = post.author && typeof post.author === 'object' ? post.author : null;
    const authorId = String(author?.id || '');
    const authorName = getCMSFieldText(author?.name || author?.title || author?.content?.name);
    if (authorId && authorName) {
      const authorLine = createElement('p', 'news-author');
      authorLine.appendChild(document.createTextNode('Written by '));
      const authorLink = createElement('a', '', authorName);
      authorLink.href = `members.html?id=${encodeURIComponent(authorId)}`;
      authorLine.appendChild(authorLink);
      body.appendChild(authorLine);
    }
    const details = document.createElement('details');
    details.className = 'news-details';
    const summary = createElement('summary', '', '記事を読む →');
    const content = document.createElement('div');
    content.className = 'news-content';
    content.appendChild(sanitizeRichHTML(post.body));
    details.append(summary, content);
    body.appendChild(details);
    if (post.id) {
      const copyButton = createElement('button', 'share-link-button', 'リンクをコピー');
      copyButton.type = 'button';
      copyButton.addEventListener('click', () => copyShareURL('blog', post.id, copyButton));
      body.appendChild(copyButton);
    }
  }

  article.append(thumbnail, body);

  if (mode === 'preview') {
    const link = document.createElement('a');
    link.className = 'news-card-link';
    link.href = post.id
      ? `media.html?id=${encodeURIComponent(post.id)}`
      : 'media.html';
    link.setAttribute('aria-label', `${String(post.title || '記事')}をメディアページで読む`);
    link.appendChild(article);
    return link;
  }
  return article;
}

// ----------------------------------------------------------------
// UI ヘルパー
// ----------------------------------------------------------------
function loadingHTML() {
  return `<div class="microcms-loading"><div class="spinner"></div><p>記事を読み込み中…</p></div>`;
}
function errorHTML() {
  return '<div class="microcms-error"><p>記事を読み込めませんでした。時間をおいて再度ご確認ください。</p></div>';
}
function notConfiguredHTML() {
  return `
    <div class="microcms-notice">
      <p>📝 microCMS の設定後、ブログ記事がここに自動で表示されます。</p>
      <p><small>microCMSの読み込み設定後に記事が表示されます。</small></p>
    </div>`;
}

function isConfigured() {
  return Boolean(MICROCMS_SERVICE_ID && MICROCMS_API_KEY && MICROCMS_API_KEY !== 'YOUR_READ_ONLY_API_KEY');
}

function renderPostList(container, posts, mode = 'full') {
  if (!posts.length) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'no-posts';
    emptyMessage.textContent = '現在、記事はありません。';
    container.replaceChildren(emptyMessage);
    return;
  }
  container.replaceChildren(...posts.map((post) => buildNewsCard(post, mode)));
}

// ----------------------------------------------------------------
// [media.html 用] ブログセクション全件レンダリング
// 対象要素: id="microcms-blog-grid"
// ----------------------------------------------------------------
async function renderBlogGrid() {
  const container = document.getElementById('microcms-blog-grid');
  const tabsContainer = document.getElementById('blog-year-tabs');
  if (!container) return;

  if (!isConfigured()) {
    container.innerHTML = notConfiguredHTML();
    return;
  }
    container.innerHTML = loadingHTML();
  try {
    const posts = await fetchBlogs(100);
    const years = [...new Set(posts.map((post) => {
      const value = getCMSSelectValue(post.year).normalize('NFKC').trim();
      const match = value.match(/(\d{4})/);
      return match ? `${match[1]}年度` : '';
    }).filter(Boolean))].sort((first, second) => Number(second.slice(0, 4)) - Number(first.slice(0, 4)));
    const latestYear = years[0] || '2026年度';
    const params = new URLSearchParams(window.location.search);
    const requestedPostId = params.get('blog') || params.get('id');
    const requestedPost = requestedPostId ? posts.find((post) => String(post.id || '') === requestedPostId) : null;
    const requestedYearValue = getCMSSelectValue(requestedPost?.year).normalize('NFKC').match(/(\d{4})/);
    const requestedYear = requestedYearValue ? `${requestedYearValue[1]}年度` : '';
    const defaultYear = requestedYear && years.includes(requestedYear) ? requestedYear : latestYear;
    const renderYear = (year) => {
      const visible = posts.filter((post) => {
        const match = getCMSSelectValue(post.year).normalize('NFKC').match(/(\d{4})/);
        const postYear = match ? `${match[1]}年度` : '';
        return postYear === year || (!postYear && year === latestYear);
      });
      renderPostList(container, visible, 'full');
      focusCMSPostFromURL(visible);
    };
    if (tabsContainer) {
      tabsContainer.replaceChildren(...years.map((year) => {
        const button = createElement('button', 'year-tab', year);
        button.type = 'button';
        button.role = 'tab';
        button.setAttribute('aria-selected', String(year === defaultYear));
        button.addEventListener('click', () => {
          tabsContainer.querySelectorAll('.year-tab').forEach((tab) => tab.setAttribute('aria-selected', 'false'));
          button.setAttribute('aria-selected', 'true');
          renderYear(year);
        });
        return button;
      }));
    }
    renderYear(defaultYear);
  } catch (err) {
    console.error('[microCMS]', err);
    container.innerHTML = errorHTML();
  }
}

// ----------------------------------------------------------------
// [index.html 用] トップページ最新3件レンダリング
// 対象要素: id="microcms-news-grid"
// ----------------------------------------------------------------
async function renderNewsGrid() {
  const container = document.getElementById('microcms-news-grid');
  if (!container) return;

  if (!isConfigured()) {
    container.innerHTML = notConfiguredHTML();
    return;
  }
  container.innerHTML = loadingHTML();
  try {
    const posts = await fetchBlogs(3);
    renderPostList(container, posts, 'preview');
  } catch (err) {
    console.error('[microCMS]', err);
    container.innerHTML = errorHTML();
  }
}

// ----------------------------------------------------------------
// ページ判定して自動実行
// ----------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  const memberDialog = document.getElementById('member-profile-dialog');
  memberDialog?.querySelector('[data-member-dialog-close]')?.addEventListener('click', () => memberDialog.close());
  memberDialog?.addEventListener('click', (event) => {
    if (event.target === memberDialog) memberDialog.close();
  });
  if (document.querySelector('.hero-image, .page-header, #about-info-value-1')) renderSiteSettings();
  if (document.getElementById('cms-members')) renderCMSMembers();
  if (document.getElementById('microcms-gallery-grid') || pageIsHome()) renderCMSGallery();
  if (document.getElementById('cms-history-section')) renderCMSHistory();
  if (document.getElementById('microcms-blog-grid')) renderBlogGrid();
  if (document.getElementById('microcms-news-grid')) renderNewsGrid();
  if (document.getElementById('home-event-title')) renderHomeSchedule();
});
