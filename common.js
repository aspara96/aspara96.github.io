// common.js
// index.html / add.html / list.html / detail.html / categories.html すべてから読み込む共通処理です。
// 保存データの読み書き、日付・期間の判定、地図ピンのアイコン生成、地名検索(Nominatim)などをまとめています。

var STORAGE_KEY = 'ikitai_places_v1';
var CATEGORIES_STORAGE_KEY = 'ikitai_categories_v1';

// ---------- 保存データ（行き先） ----------

function loadPlaces() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('読み込みエラー', e);
    return [];
  }
}

function savePlaces(places) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(places));
    return true;
  } catch (e) {
    console.error('保存エラー', e);
    return false;
  }
}

// ---------- 保存データ（カテゴリー） ----------
// カテゴリーは { id, icon, name } の配列。行き先(Place)側は categoryId でこれを参照する。

function loadCategories() {
  try {
    var raw = localStorage.getItem(CATEGORIES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('読み込みエラー', e);
    return [];
  }
}

function saveCategories(categories) {
  try {
    localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
    return true;
  } catch (e) {
    console.error('保存エラー', e);
    return false;
  }
}

function findCategoryById(categories, id) {
  if (!id) return null;
  for (var i = 0; i < categories.length; i++) {
    if (categories[i].id === id) return categories[i];
  }
  return null;
}

// ---------- カテゴリー絞り込み ----------
// index.html / list.html のカテゴリー絞り込みセレクトで使う値の意味づけ。
// セレクトの value は以下の3パターンのいずれかを取る:
//   ''（空文字）                    → すべてのカテゴリーを対象にする（絞り込みなし）
//   UNSET_CATEGORY_FILTER_VALUE    → カテゴリーが未設定の行き先のみを対象にする
//   それ以外（実際のカテゴリーID）    → そのカテゴリーが設定された行き先のみを対象にする
// 実際のカテゴリーIDは Date.now().toString(36) + Math.random()... で生成される文字列のため、
// この固定文字列と衝突することはない。
var UNSET_CATEGORY_FILTER_VALUE = '__none__';

// categoryFilterValue: カテゴリー絞り込みセレクトの現在値
// placeCategoryId: 行き先の categoryId（未設定の場合は空文字）
function matchesCategoryFilter(categoryFilterValue, placeCategoryId) {
  if (!categoryFilterValue) return true; // すべて
  if (categoryFilterValue === UNSET_CATEGORY_FILTER_VALUE) return !placeCategoryId;
  return placeCategoryId === categoryFilterValue;
}

// ---------- 場所（住所）の設定有無 ----------
// 住所は任意項目のため、行き先は「住所が設定済み（地図表示・Googleマップ連携が可能）」
// 「住所が未設定（場所が決まっていない/決めにくいやりたいこと）」のいずれかの状態を取る。
// 未設定の行き先は lat / lng が null（またはインポート等で未定義）になる。

function hasLocation(place) {
  return typeof place.lat === 'number' && typeof place.lng === 'number';
}

// ---------- 住所の設定有無での絞り込み（list.html） ----------
// list.html の住所絞り込みセレクトで使う値の意味づけ。カテゴリー絞り込み
// （UNSET_CATEGORY_FILTER_VALUE / matchesCategoryFilter）と同じ考え方。
//   ''（空文字）                  → すべての行き先を対象にする（絞り込みなし）
//   LOCATION_FILTER_SET_VALUE    → 住所が設定済みの行き先のみを対象にする
//   LOCATION_FILTER_UNSET_VALUE  → 住所が未設定の行き先のみを対象にする
var LOCATION_FILTER_SET_VALUE = 'set';
var LOCATION_FILTER_UNSET_VALUE = 'unset';

// locationFilterValue: 住所絞り込みセレクトの現在値
// placeHasLocation: hasLocation(place) の結果
function matchesLocationFilter(locationFilterValue, placeHasLocation) {
  if (!locationFilterValue) return true; // すべて
  if (locationFilterValue === LOCATION_FILTER_UNSET_VALUE) return !placeHasLocation;
  if (locationFilterValue === LOCATION_FILTER_SET_VALUE) return placeHasLocation;
  return true;
}

// ---------- 日付 ----------

function formatDate(d) {
  var y = d.getFullYear();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function formatDateShort(isoDate) {
  var parts = isoDate.split('-');
  return parts[0] + '/' + parts[1] + '/' + parts[2];
}

// dateStr (YYYY-MM-DD) に n ヶ月加算した日付文字列を返す
function addMonths(dateStr, n) {
  var parts = dateStr.split('-');
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10) - 1;
  var d = parseInt(parts[2], 10);
  var date = new Date(y, m, d);
  date.setMonth(date.getMonth() + n);
  return formatDate(date);
}

// ---------- 期間の判定 ----------
// 場所は「開始日と終了日の両方」「どちらか一方」「どちらも設定しない（期限なし）」のいずれかで登録できる。

// 期間に関する情報が何かしら設定されているか（両方なしの場合のみ false）
function hasPeriod(place) {
  return !!(place.startDate || place.endDate);
}

// ---------- 営業時間 ----------
// openTime / closeTime は "HH:MM"。未設定は空文字、または項目なし。表示専用で、絞り込みには使わない。
// 深夜営業（例: 18:00 〜 02:00）があるため、前後関係はチェックしない。

function formatHoursLabel(place) {
  if (place.openTime && place.closeTime) return place.openTime + ' 〜 ' + place.closeTime;
  if (place.openTime) return place.openTime + ' から';
  if (place.closeTime) return place.closeTime + ' まで';
  return '';
}

// ---------- 定休日 ----------
// closedDays は曜日番号の配列（0=日曜 〜 6=土曜）。未設定の場合は空配列、または項目なし。

var WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];

// 0〜6の整数だけを重複なく取り出し、月曜始まり（日曜は最後）で並べる
function normalizeClosedDays(value) {
  if (!Array.isArray(value)) return [];
  return [1, 2, 3, 4, 5, 6, 0].filter(function (day) {
    return value.indexOf(day) !== -1;
  });
}

function isClosedOn(place, dateStr) {
  var parts = dateStr.split('-');
  var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return normalizeClosedDays(place.closedDays).indexOf(date.getDay()) !== -1;
}

function formatClosedDays(place) {
  var days = normalizeClosedDays(place.closedDays);
  if (days.length === 0) return '';
  return '毎週' + days.map(function (day) { return WEEKDAY_LABELS[day] + '曜'; }).join('・');
}

// dateStr が place の表示対象期間に含まれるかどうか
function isActiveOn(place, dateStr) {
  if (isClosedOn(place, dateStr)) return false; // 定休日は期間内でも対象外

  var hasStart = !!place.startDate;
  var hasEnd = !!place.endDate;

  if (!hasStart && !hasEnd) return true; // 期限なし → 常に対象
  if (hasStart && hasEnd) return place.startDate <= dateStr && dateStr <= place.endDate;
  if (hasStart) return dateStr >= place.startDate; // 開始日のみ → 開始日以降ずっと対象
  return dateStr <= place.endDate; // 終了日のみ → 終了日以前はずっと対象
}

// 一覧・詳細で使う「期間」の表示用ラベル
function formatPeriodLabel(place) {
  var hasStart = !!place.startDate;
  var hasEnd = !!place.endDate;

  if (!hasStart && !hasEnd) return '期限なし';
  if (hasStart && hasEnd) return formatDateShort(place.startDate) + ' 〜 ' + formatDateShort(place.endDate);
  if (hasStart) return formatDateShort(place.startDate) + ' から';
  return formatDateShort(place.endDate) + ' まで';
}

// 終了日が referenceDate から1ヶ月先までの間に含まれるかどうか（地図ピンの色分けに使用）
function isEndingSoon(place, referenceDate) {
  if (!place.endDate) return false;
  var rangeEnd = addMonths(referenceDate, 1);
  return place.endDate >= referenceDate && place.endDate <= rangeEnd;
}

// 終了日が「今日」より前かどうか（表示基準日ではなく、実際の今日の日付で判定する）
function isPastDeadline(place) {
  if (!place.endDate) return false;
  return place.endDate < formatDate(new Date());
}

// 地図ピンの色分けクラスを決定する（優先順位: 終了日超過(黒) > 終了日が近い(赤) > それ以外(青)）
function getPinColorClass(place, referenceDate) {
  if (isPastDeadline(place)) return 'marker-black';
  if (isEndingSoon(place, referenceDate)) return 'marker-red';
  return 'marker-blue';
}

// 行き先の並び替え（一覧画面・地図画面下部リストで共通）
// 1. 終了日の昇順（未設定は下） 2. 開始日の昇順（未設定は下）
function comparePlaces(a, b) {
  var byEnd = compareDateAscEmptyLast(a.endDate, b.endDate);
  if (byEnd !== 0) return byEnd;
  return compareDateAscEmptyLast(a.startDate, b.startDate);
}

function compareDateAscEmptyLast(dateA, dateB) {
  var hasA = !!dateA;
  var hasB = !!dateB;
  if (hasA && hasB) return dateA < dateB ? -1 : (dateA > dateB ? 1 : 0);
  if (hasA && !hasB) return -1; // 設定されている方が先
  if (!hasA && hasB) return 1;
  return 0; // どちらも未設定
}

// ---------- 並び替えプルダウン（地図画面の下部リスト・行き先一覧で共通） ----------
// いずれも昇順で、値が未設定の行き先は最後。同じ値の場合は終了日→開始日の順。

function getSortValue(p, key, categories) {
  if (key === 'category') {
    // カテゴリー設定画面で並べた順
    var index = categories.indexOf(findCategoryById(categories, p.categoryId));
    return index === -1 ? '' : String(1000 + index);
  }
  var value = p[key] || '';
  // 閉店時間が開店時間より前の場合は翌日扱い（例: 18:00〜02:00 の閉店は 26:00）
  if (key === 'closeTime' && value && p.openTime && value < p.openTime) {
    return (Number(value.slice(0, 2)) + 24) + value.slice(2);
  }
  return value;
}

function comparePlacesByKey(a, b, key, categories) {
  // compareDateAscEmptyLast は文字列の昇順（空は最後）の比較なので、日付以外にも使える
  return compareDateAscEmptyLast(getSortValue(a, key, categories), getSortValue(b, key, categories)) || comparePlaces(a, b);
}

// ---------- 地図ピン ----------

// 保存済みの場所用ピン（涙型）。colorClass には getPinColorClass() の戻り値を渡す。
function createPlaceIcon(colorClass) {
  return L.divIcon({
    className: 'place-marker',
    html: '<div class="place-marker-inner ' + colorClass + '"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 22],
    popupAnchor: [0, -22],
  });
}

// 追加画面で選択中の座標を示すピン（金色の丸）
function createSelectionIcon() {
  return L.divIcon({
    className: 'selection-marker',
    html: '<div class="selection-marker-inner"></div>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

// ---------- 地名検索 (OpenStreetMap Nominatim) ----------

function geocodeSearch(query) {
  var url = 'https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=ja&q=' + encodeURIComponent(query);
  return fetch(url).then(function (res) {
    if (!res.ok) throw new Error('geocode request failed');
    return res.json();
  });
}

// 住所文字列から座標を検索する。日本の住所（丁目・番地など）は Nominatim だけでは
// 見つからないことが多いため、まず国土地理院の住所検索APIを試し、
// 結果が得られない場合のみ Nominatim にフォールバックする。
// どちらの結果も { display_name, lat, lon } の形式に揃えて返す。
function addressSearch(query) {
  var gsiUrl = 'https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(query);

  return fetch(gsiUrl)
    .then(function (res) {
      if (!res.ok) throw new Error('gsi request failed');
      return res.json();
    })
    .then(function (data) {
      if (Array.isArray(data) && data.length > 0) {
        return data.map(function (item) {
          return {
            display_name: (item.properties && item.properties.title) ? item.properties.title : query,
            lat: item.geometry.coordinates[1],
            lon: item.geometry.coordinates[0],
          };
        });
      }
      return geocodeSearch(query); // 国土地理院で見つからない場合のフォールバック
    })
    .catch(function () {
      return geocodeSearch(query); // 国土地理院API自体が失敗した場合のフォールバック
    });
}

// 緯度経度から住所を取得する（地図タップ時の住所自動入力に使用）
function reverseGeocode(lat, lng) {
  var url = 'https://nominatim.openstreetmap.org/reverse?format=json&lat=' + lat + '&lon=' + lng + '&accept-language=ja&zoom=18';
  return fetch(url).then(function (res) {
    if (!res.ok) throw new Error('reverse geocode request failed');
    return res.json();
  });
}

// 緯度経度からGoogleマップでその地点を開くためのURLを作る（詳細画面の住所リンクに使用）
function buildGoogleMapsUrl(lat, lng) {
  return 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng;
}

function showSearchLoading(resultsEl) {
  resultsEl.innerHTML = '';
  var li = document.createElement('li');
  li.className = 'search-loading';
  li.textContent = '検索中...';
  resultsEl.appendChild(li);
}

function showSearchError(resultsEl, message) {
  resultsEl.innerHTML = '';
  var li = document.createElement('li');
  li.className = 'search-error';
  li.textContent = message;
  resultsEl.appendChild(li);
}

// results: Nominatim の検索結果配列 / onSelect(result) はクリックされた項目を受け取るコールバック
function renderSearchResultsList(resultsEl, results, onSelect) {
  resultsEl.innerHTML = '';

  if (!results || results.length === 0) {
    var emptyLi = document.createElement('li');
    emptyLi.className = 'search-empty';
    emptyLi.textContent = '見つかりませんでした';
    resultsEl.appendChild(emptyLi);
    return;
  }

  results.forEach(function (r) {
    var li = document.createElement('li');
    li.textContent = r.display_name;
    li.addEventListener('click', function () {
      onSelect(r);
    });
    resultsEl.appendChild(li);
  });
}

// ---------- ナビゲーションメニュー（全画面共通のハンバーガーメニュー） ----------
// #navMenuBtn / #navMenu が存在するページでのみ動作する。各ページのJSを個別に
// 変更しなくて済むよう、common.js の読み込み時に自動的に初期化される。
(function () {
  function initNavMenu() {
    var btn = document.getElementById('navMenuBtn');
    var menu = document.getElementById('navMenu');
    if (!btn || !menu) return;

    // 現在のページに対応するリンクを強調表示する
    var currentPage = window.location.pathname.split('/').pop();
    if (!currentPage) currentPage = 'index.html';
    var links = menu.querySelectorAll('a');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('href') === currentPage) {
        links[i].classList.add('current-page');
      }
    }

    function closeMenu() {
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var willOpen = menu.hidden;
      menu.hidden = !willOpen;
      btn.setAttribute('aria-expanded', String(willOpen));
    });

    // メニューの外側をタップしたら閉じる
    document.addEventListener('click', function (e) {
      if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) {
        closeMenu();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNavMenu);
  } else {
    initNavMenu();
  }
})();
