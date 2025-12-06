// ===================== 상수 설정 =====================

const CATEGORIES = [
  "가격",
  "대기시간",
  "만족도",
  "맛",
  "메뉴",
  "목적",
  "배달",
  "분위기",
  "서비스",
  "위치",
  "음식량",
  "주차",
  "청결도",
  "AHP점수"
];

const INDUSTRY_OPTIONS = [
  { value: "ALL", label: "전체 업종 보기" },
  { value: "간이 음식 포장 판매전문점", label: "간이 음식 포장 판매전문점" },
  { value: "비알코올 음료점업", label: "비알코올 음료점업" },
  { value: "외국식 음식점업", label: "외국식 음식점업" },
  { value: "김밥 및 기타 간이 음식점업", label: "김밥 및 기타 간이 음식점업" },
  { value: "생맥주 전문점", label: "생맥주 전문점" },
  { value: "서양식 음식점업", label: "서양식 음식점업" },
  { value: "일식 음식점업", label: "일식 음식점업" },
  { value: "제과점업", label: "제과점업" },
  { value: "중식 음식점업", label: "중식 음식점업" },
  { value: "치킨 전문점", label: "치킨 전문점" },
  { value: "푸드코트", label: "푸드코트" },
  { value: "한국 면 요리 전문점", label: "한국 면 요리 전문점" },
  { value: "한식 육류 요리 전문점", label: "한식 육류 요리 전문점" },
  { value: "한식 일반 음식점업", label: "한식 일반 음식점업" },
  { value: "한식 해산물 요리 전문점", label: "한식 해산물 요리 전문점" },
  {
    value: "피자, 햄버거, 샌드위치 및 유사 음식점업",
    label: "피자, 햄버거, 샌드위치 및 유사 음식점업"
  }
];

const GRADE_LABELS = {
  bad: "열등",
  mid: "보통",
  good: "우수",
  none: "정보없음"
};

const GRADE_COLORS = {
  bad: "#ef4444",
  mid: "#eab308",
  good: "#22c55e",
  none: "#6b7280"
};

// ===================== 상태 변수 =====================

let currentCategory = "AHP점수";
let storeMarkers = []; // [{store, marker}]
let storeIndex = [];   // [{name, marker, store}]
let activeMarker = null;

let industryFilter = "ALL";
let statsByIndustry = {}; // {업종: {카테고리: {mean, std, valuesSorted}}}

let mapInstance = null;
let industrySelectElement = null;

// ===================== 유틸 함수 =====================

function toNumericOrNull(x) {
  if (x === null || x === undefined) return null;
  if (typeof x === "string") {
    if (x.trim().toUpperCase() === "NULL") return null;
    const parsed = parseFloat(x);
    return isNaN(parsed) ? null : parsed;
  }
  if (typeof x === "number") {
    return isNaN(x) ? null : x;
  }
  return null;
}

function computeStats(values) {
  if (!values || values.length === 0) {
    return { mean: NaN, std: NaN, valuesSorted: [] };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((a, b) => a + b, 0) / n;
  const variance = sorted.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
  const std = Math.sqrt(variance);
  return { mean, std, valuesSorted: sorted };
}

function getTopPercentile(value, stats) {
  if (
    value === null ||
    value === undefined ||
    isNaN(value) ||
    !stats ||
    !stats.valuesSorted ||
    stats.valuesSorted.length === 0
  ) {
    return null;
  }
  const arr = stats.valuesSorted;
  const n = arr.length;
  let lowerOrEqual = 0;
  for (let i = 0; i < n; i++) {
    if (arr[i] <= value) lowerOrEqual++;
  }
  const p = 1 - (lowerOrEqual - 0.5) / n;
  let top = Math.round(p * 100);
  if (top < 1) top = 1;
  if (top > 100) top = 100;
  return top;
}

function getGradeKey(value, stats) {
  if (value === null || value === undefined || isNaN(value)) {
    return "none";
  }
  if (!stats || isNaN(stats.mean) || isNaN(stats.std) || stats.std === 0) {
    return "mid";
  }
  const m = stats.mean;
  const s = stats.std;
  if (value >= m + s) return "good";
  if (value <= m - s) return "bad";
  return "mid";
}

function getGradeLabel(value, stats) {
  const key = getGradeKey(value, stats);
  return GRADE_LABELS[key];
}

function getGradeClass(value, stats) {
  const key = getGradeKey(value, stats);
  if (key === "bad") return "popup-grade-bad";
  if (key === "mid") return "popup-grade-mid";
  if (key === "good") return "popup-grade-good";
  return "popup-grade-none";
}

function getStatsFor(industry, category) {
  const ind = industry || "업종미정";
  if (!statsByIndustry[ind]) return null;
  return statsByIndustry[ind][category] || null;
}

// ===================== 커스텀 드롭다운 =====================

function initCustomSelect(cfg) {
  const hidden = document.getElementById(cfg.hiddenId);
  const toggle = document.getElementById(cfg.toggleId);
  const optionsList = document.getElementById(cfg.optionsId);
  const labelSpan = document.getElementById(cfg.labelId);

  if (!hidden || !toggle || !optionsList || !labelSpan) return;

  hidden.innerHTML = "";
  cfg.options.forEach((opt) => {
    const o = document.createElement("option");
    o.value = opt.value;
    o.textContent = opt.label;
    if (opt.value === cfg.defaultValue) {
      o.selected = true;
      labelSpan.textContent = opt.label;
    }
    hidden.appendChild(o);
  });

  optionsList.innerHTML = "";
  cfg.options.forEach((opt) => {
    const li = document.createElement("li");
    li.textContent = opt.label;
    li.addEventListener("click", () => {
      hidden.value = opt.value;
      labelSpan.textContent = opt.label;
      hidden.dispatchEvent(new Event("change"));
      optionsList.classList.remove("show");
    });
    optionsList.appendChild(li);
  });

  toggle.addEventListener("click", (e) => {
    e.stopPropagation();
    optionsList.classList.toggle("show");
  });

  document.addEventListener("click", (e) => {
    if (!toggle.parentElement.contains(e.target)) {
      optionsList.classList.remove("show");
    }
  });

  hidden.addEventListener("change", (e) => {
    if (typeof cfg.onChange === "function") {
      cfg.onChange(e.target.value);
    }
  });

  if (cfg.defaultValue !== undefined && cfg.onChange) {
    cfg.onChange(cfg.defaultValue);
  }
}

// ===================== 지도 / 마커 =====================

function recolorMarkers(category) {
  storeMarkers.forEach(({ store, marker }) => {
    const industry = store["업종"] || "업종미정";
    const stats = getStatsFor(industry, category);
    const v = toNumericOrNull(store[category]);
    const key = getGradeKey(v, stats);
    const color = GRADE_COLORS[key] || GRADE_COLORS.none;
    marker.setStyle({
      radius: 8,
      weight: 1.5,
      color: color,
      fillColor: color,
      fillOpacity: 0.9
    });
  });
}

function highlightMarker(marker) {
  recolorMarkers(currentCategory);
  marker.setStyle({
    radius: 11,
    weight: 3,
    color: "#020617",
    fillColor: marker.options.fillColor,
    fillOpacity: 0.98
  });
  activeMarker = marker;
}

function updateCategoryPill(category) {
  const pill = document.getElementById("info-category-pill");
  if (!pill) return;
  pill.textContent = `${category} 기준 · 같은 업종 내 상대 위치`;
}

function updateMainInfoForStore(store) {
  const mainEl = document.getElementById("info-main");
  const extraEl = document.getElementById("info-extra");
  if (!mainEl || !extraEl) return;

  const name = store["가게이름"];
  const industry = store["업종"] || "업종 미정";
  const ahp = toNumericOrNull(store["AHP점수"]);
  const finalScoreOld = toNumericOrNull(store["최종점수"]);
  const cls = store["분류"] || "";

  const currVal = toNumericOrNull(store[currentCategory]);
  const currStats = getStatsFor(industry, currentCategory);
  const gradeLabel = getGradeLabel(currVal, currStats);
  const gradeKey = getGradeKey(currVal, currStats);
  const color = GRADE_COLORS[gradeKey] || GRADE_COLORS.none;
  const topPctCurr = getTopPercentile(currVal, currStats);

  mainEl.innerHTML = `
    <div class="info-name">${name}</div>
    <div class="info-meta">
      업종: ${industry}${cls ? " · " + cls : ""}<br />
      같은 업종 내에서 카테고리별 상대 위치를 기준으로 분석합니다.
    </div>
    <div class="info-chip-row">
      <div class="info-chip">
        <span class="info-chip-dot" style="background:${color};"></span>
        <span>
          ${currentCategory} 등급(같은 업종):
          ${gradeLabel}${topPctCurr ? ` · 상위 ${topPctCurr}%` : ""}
        </span>
      </div>
      <div class="info-chip">
        AHP 종합점수: ${ahp !== null ? ahp.toFixed(1) : "-"}
      </div>
      <div class="info-chip">
        기존 최종점수: ${finalScoreOld !== null ? finalScoreOld.toFixed(1) : "-"}
      </div>
    </div>
  `;

  let rowsHtml = "";
  CATEGORIES.forEach((cat) => {
    const rawVal = store[cat];
    const val = toNumericOrNull(rawVal);
    const stats = getStatsFor(industry, cat);
    const gLabel = getGradeLabel(val, stats);
    const gClass = getGradeClass(val, stats);
    const valText = val === null ? "-" : val.toFixed(1);
    const topPct = getTopPercentile(val, stats);
    const topText = topPct === null ? "-" : `상위 ${topPct}%`;
    rowsHtml += `
      <tr>
        <td>${cat}</td>
        <td>${valText}</td>
        <td class="${gClass}">${gLabel}</td>
        <td>${topText}</td>
      </tr>
    `;
  });

  extraEl.innerHTML = `
    <div class="info-section-title">
      카테고리별 점수 · 등급 · 상위% (업종: ${industry})
      <span>같은 업종 내 분포를 기준으로 상·중·하 및 상위%를 계산했습니다.</span>
    </div>
    <table class="info-table">
      <thead>
        <tr>
          <th>카테고리</th>
          <th>점수</th>
          <th>등급</th>
          <th>상위%</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  `;
}

function applyIndustryFilter() {
  storeMarkers.forEach(({ store, marker }) => {
    const ind = store["업종"] || "업종미정";
    if (industryFilter === "ALL" || ind === industryFilter) {
      if (!mapInstance.hasLayer(marker)) marker.addTo(mapInstance);
    } else {
      if (mapInstance.hasLayer(marker)) mapInstance.removeLayer(marker);
    }
  });
}

function searchStore(keyword) {
  const kw = keyword.trim();
  if (!kw) {
    alert("가게 이름을 입력하세요.");
    return;
  }

  let target = storeIndex.find((s) => s.name === kw);
  if (!target) {
    target = storeIndex.find((s) => s.name.includes(kw));
  }

  if (!target) {
    alert("해당 이름의 가게를 찾을 수 없습니다.");
    return;
  }

  const storeIndustry = target.store["업종"] || "업종미정";
  if (industryFilter !== "ALL" && storeIndustry !== industryFilter) {
    industryFilter = "ALL";
    if (industrySelectElement) {
      industrySelectElement.value = "ALL";
      industrySelectElement.dispatchEvent(new Event("change"));
    }
  }

  const latLng = target.marker.getLatLng();
  if (!mapInstance.hasLayer(target.marker)) {
    target.marker.addTo(mapInstance);
  }

  mapInstance.setView(latLng, 17, { animate: true });
  highlightMarker(target.marker);
  updateMainInfoForStore(target.store);
}

// ===================== 초기화 =====================

function init() {
  mapInstance = L.map("map", {
    zoomControl: true
  }).setView([37.25, 127.075], 14);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(mapInstance);

  const searchInput = document.getElementById("store-search-input");
  const searchBtn = document.getElementById("store-search-btn");

  const categoryOptionsForSelect = CATEGORIES.map((cat) => ({
    value: cat,
    label: cat
  }));

  initCustomSelect({
    hiddenId: "category-select",
    toggleId: "category-select-toggle",
    optionsId: "category-options",
    labelId: "category-select-current",
    options: categoryOptionsForSelect,
    defaultValue: currentCategory,
    onChange: (val) => {
      currentCategory = val;
      recolorMarkers(currentCategory);
      updateCategoryPill(currentCategory);
      if (activeMarker) {
        highlightMarker(activeMarker);
      }
    }
  });

  industrySelectElement = document.getElementById("industry-select");
  initCustomSelect({
    hiddenId: "industry-select",
    toggleId: "industry-select-toggle",
    optionsId: "industry-options",
    labelId: "industry-select-current",
    options: INDUSTRY_OPTIONS,
    defaultValue: "ALL",
    onChange: (val) => {
      industryFilter = val;
      applyIndustryFilter();
    }
  });

  if (searchBtn) {
    searchBtn.addEventListener("click", () => {
      searchStore(searchInput.value);
    });
  }
  if (searchInput) {
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        searchStore(searchInput.value);
      }
    });
  }

  fetch("stores.json")
    .then((res) => res.json())
    .then((stores) => {
      const bounds = [];
      const valuesByIndustry = {};

      stores.forEach((store) => {
        const ind = store["업종"] || "업종미정";
        if (!valuesByIndustry[ind]) {
          valuesByIndustry[ind] = {};
          CATEGORIES.forEach((cat) => {
            valuesByIndustry[ind][cat] = [];
          });
        }
        CATEGORIES.forEach((cat) => {
          const v = toNumericOrNull(store[cat]);
          if (v !== null) {
            valuesByIndustry[ind][cat].push(v);
          }
        });
      });

      Object.keys(valuesByIndustry).forEach((industry) => {
        statsByIndustry[industry] = {};
        CATEGORIES.forEach((cat) => {
          statsByIndustry[industry][cat] = computeStats(
            valuesByIndustry[industry][cat]
          );
        });
      });

      stores.forEach((store) => {
        const lat = toNumericOrNull(store["위도"]);
        const lng = toNumericOrNull(store["경도"]);
        const name = store["가게이름"];
        if (lat == null || lng == null) return;

        const industry = store["업종"] || "업종미정";
        const statsForCurrent = getStatsFor(industry, currentCategory);
        const currVal = toNumericOrNull(store[currentCategory]);
        const gradeKey = getGradeKey(currVal, statsForCurrent);
        const color = GRADE_COLORS[gradeKey] || GRADE_COLORS.none;

        const marker = L.circleMarker([lat, lng], {
          radius: 8,
          color: color,
          fillColor: color,
          fillOpacity: 0.9,
          weight: 1.5
        }).addTo(mapInstance);

        marker.on("click", () => {
          highlightMarker(marker);
          updateMainInfoForStore(store);
        });

        bounds.push([lat, lng]);
        storeMarkers.push({ store, marker });
        storeIndex.push({ name, marker, store });
      });

      if (bounds.length > 0) {
        mapInstance.fitBounds(bounds, { padding: [40, 40] });
      }

      applyIndustryFilter();
    })
    .catch((err) => console.error("stores.json 로드 실패:", err));
}

document.addEventListener("DOMContentLoaded", init);
