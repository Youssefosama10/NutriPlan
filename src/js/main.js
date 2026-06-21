const VIEWS = {
  meals: {
    sections: [
      "search-filters-section",
      "meal-categories-section",
      "all-recipes-section",
    ],
    title: "Meals & Recipes",
    subtitle: "Discover delicious and nutritious recipes tailored for you",
  },
  products: {
    sections: ["products-section"],
    title: "Product Scanner",
    subtitle:
      "Search for packaged food products to view nutrition information",
  },
  foodlog: {
    sections: ["foodlog-section"],
    title: "Food Log",
    subtitle: "Track and monitor your daily nutrition intake",
  },
};

const ALL_SECTION_IDS = [
  ...new Set(
    Object.values(VIEWS).flatMap((view) => view.sections).concat("meal-details")
  ),
];

const NAV_ACTIVE_CLASSES = ["bg-emerald-50", "text-emerald-700"];
const NAV_INACTIVE_CLASSES = ["text-gray-600", "hover:bg-gray-50"];

function switchView(viewId) {
  const view = VIEWS[viewId];
  if (!view) return;

  ALL_SECTION_IDS.forEach((id) => {
    const section = document.getElementById(id);
    if (!section) return;

    if (view.sections.includes(id)) {
      section.classList.remove("hidden");
    } else {
      section.classList.add("hidden");
    }
  });

  document.querySelectorAll(".nav-link[data-view]").forEach((link) => {
    const isActive = link.dataset.view === viewId;
    const label = link.querySelector("span");

    NAV_ACTIVE_CLASSES.forEach((cls) => link.classList.toggle(cls, isActive));
    NAV_INACTIVE_CLASSES.forEach((cls) =>
      link.classList.toggle(cls, !isActive)
    );

    if (label) {
      label.classList.toggle("font-semibold", isActive);
      label.classList.toggle("font-medium", !isActive);
    }
  });

  const headerTitle = document.querySelector("#header h1");
  const headerSubtitle = document.querySelector("#header p.text-sm");

  if (headerTitle) headerTitle.textContent = view.title;
  if (headerSubtitle) headerSubtitle.textContent = view.subtitle;

  if (isMobileLayout()) {
    closeMobileSidebar();
  }

  window.scrollTo(0, 0);
}

const MOBILE_BREAKPOINT = "(max-width: 1023px)";

function isMobileLayout() {
  return window.matchMedia(MOBILE_BREAKPOINT).matches;
}

function openMobileSidebar() {
  if (!isMobileLayout()) return;
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  if (sidebar) sidebar.classList.add("is-open");
  if (overlay) overlay.classList.add("is-visible");
  document.body.classList.add("sidebar-open");
}

function closeMobileSidebar() {
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  if (sidebar) sidebar.classList.remove("is-open");
  if (overlay) overlay.classList.remove("is-visible");
  document.body.classList.remove("sidebar-open");
}

function initMobileSidebar() {
  const openBtn = document.getElementById("header-menu-btn");
  const closeBtn = document.getElementById("sidebar-close-btn");
  const overlay = document.getElementById("sidebar-overlay");

  openBtn?.addEventListener("click", () => {
    if (isMobileLayout()) openMobileSidebar();
  });
  closeBtn?.addEventListener("click", closeMobileSidebar);
  overlay?.addEventListener("click", closeMobileSidebar);

  window.addEventListener("resize", () => {
    if (!isMobileLayout()) {
      closeMobileSidebar();
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-link[data-view]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      switchView(link.dataset.view);
    });
  });

  initMobileSidebar();

  foodLogMeals = getFoodLogMeals();
  ProductList = foodLogMeals;
  updateFoodLogDate();
  renderFoodLog();
  initQuickLogButtons();

  switchView("meals");
});

let resposeAllBtnOne;
let resposeAllBtnTow;
let resposeCards;
let resposeSeacthProduct;
const closebtn = document.getElementById("close-btn")


let ProductList = []

const NUTRITION_API_URL =
  "https://nutriplan-api.vercel.app/api/nutrition/analyze";
const PRODUCTS_SEARCH_URL =
  "https://nutriplan-api.vercel.app/api/products/search";
const USDA_API_KEY_DEFAULT = "DEMO_KEY";
const USDA_API_KEY_STORAGE = "nutriplan_usda_api_key";
const FOOD_LOG_STORAGE_KEY = " ProductConatiner";
const ANALYZE_MAX_RETRIES = 3;
const PRODUCTS_FALLBACK_MAX_INGREDIENTS = 8;

const NUTRITION_TARGETS = {
  calories: 2000,
  protein: 50,
  carbs: 250,
  fat: 65,
};

const MACRO_COLORS = {
  calories: {
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
    text: "text-emerald-600",
  },
  protein: {
    bar: "bg-blue-500",
    dot: "bg-blue-500",
    text: "text-blue-600",
  },
  carbs: {
    bar: "bg-orange-500",
    dot: "bg-orange-500",
    text: "text-orange-600",
  },
  fat: {
    bar: "bg-purple-500",
    dot: "bg-purple-500",
    text: "text-purple-600",
  },
};

const MAIN_MACROS = ["protein", "carbs", "fat"];

let currentMealIndex = null;
let currentNutritionData = null;
let foodLogMeals = [];
let modalServingsCount = 1;
let analyzeRequestId = 0;
let selectedFoodLogDate = startOfDay(new Date());

function escapeHtml(text) {
  if (text == null) return "";
  const div = document.createElement("div");
  div.textContent = String(text);
  return div.innerHTML;
}

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function calcProgress(current, target) {
  if (!target || target <= 0) return 0;
  return Math.min(100, (current / target) * 100);
}

function formatMacro(key, value) {
  const n = Math.round(toNumber(value));
  if (key === "calories") return `${n} kcal`;
  return `${n}g`;
}

function getUsdaApiKey() {
  try {
    const saved = localStorage.getItem(USDA_API_KEY_STORAGE);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    /* ignore */
  }
  return USDA_API_KEY_DEFAULT;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeIngredientLine(line) {
  let text = String(line || "").trim();
  if (!text) return null;

  if (/^to\s+serve\b/i.test(text)) return null;

  if (/^to\s+taste\b/i.test(text)) {
    text = text.replace(/^to\s+taste\s*/i, "1 pinch ");
  }

  return text.replace(/\s+/g, " ");
}

function buildIngredientStrings(meal) {
  if (!meal?.ingredients?.length) return [];
  return meal.ingredients
    .filter((item) => item.ingredient && item.ingredient.trim())
    .map((item) =>
      `${(item.measure || "").trim()} ${item.ingredient.trim()}`.trim()
    )
    .map(sanitizeIngredientLine)
    .filter(Boolean);
}

function extractProductSearchQuery(ingredientLine) {
  let q = ingredientLine
    .replace(/^to\s+taste\s+/i, "")
    .replace(/^to\s+serve\s+/i, "")
    .trim();

  q = q.replace(
    /^[\d./\s]+(cup|cups|tbsp|tbs|tsp|lb|lbs|oz|g|kg|ml|l|pinch|medium|large|small|cloves?|tablespoons?|teaspoons?)?\s*/i,
    ""
  );

  return q.trim() || ingredientLine.trim();
}

function buildAnalyzePayload(meal) {
  return {
    recipeName: meal.name,
    ingredients: buildIngredientStrings(meal),
  };
}

async function fetchProductNutrients(query) {
  const url = `${PRODUCTS_SEARCH_URL}?q=${encodeURIComponent(query)}&page=1&limit=1`;
  const response = await fetch(url);

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  return data.results?.[0]?.nutrients || null;
}

function sumNutrientObjects(items) {
  const totals = {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    sugar: 0,
  };

  for (const n of items) {
    if (!n) continue;
    totals.calories += toNumber(n.calories);
    totals.protein += toNumber(n.protein);
    totals.carbs += toNumber(n.carbs);
    totals.fat += toNumber(n.fat);
    totals.fiber += toNumber(n.fiber);
    totals.sugar += toNumber(n.sugar);
  }

  return totals;
}

function buildNutritionDataFromTotals(meal, totals, servings, source) {
  const safeServings = Math.max(1, servings || 4);
  const perServing = {
    calories: totals.calories / safeServings,
    protein: totals.protein / safeServings,
    carbs: totals.carbs / safeServings,
    fat: totals.fat / safeServings,
    fiber: totals.fiber / safeServings,
    sugar: totals.sugar / safeServings,
  };

  return {
    recipeName: meal.name,
    servings: safeServings,
    totals: { ...totals },
    perServing,
    source,
  };
}

async function analyzeRecipeNutritionViaProducts(meal) {
  const ingredientLines = buildIngredientStrings(meal).slice(
    0,
    PRODUCTS_FALLBACK_MAX_INGREDIENTS
  );

  if (!ingredientLines.length) {
    throw new Error("This recipe has no ingredients to analyze.");
  }

  const matchedNutrients = [];

  for (const line of ingredientLines) {
    const query = extractProductSearchQuery(line);
    const nutrients = await fetchProductNutrients(query);
    if (nutrients) {
      matchedNutrients.push(nutrients);
    }
    await delay(200);
  }

  if (!matchedNutrients.length) {
    throw new Error(
      "Nutrition analyze is temporarily unavailable. Try again in a moment."
    );
  }

  const totals = sumNutrientObjects(matchedNutrients);
  return buildNutritionDataFromTotals(
    meal,
    totals,
    4,
    "products-search"
  );
}

async function requestNutritionAnalyze(payload) {
  const response = await fetch(NUTRITION_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": getUsdaApiKey(),
    },
    body: JSON.stringify(payload),
  });

  const errBody = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(
      errBody.error || `Nutrition API error (${response.status})`
    );
    err.status = response.status;
    throw err;
  }

  if (!errBody.success || !errBody.data) {
    throw new Error(errBody.error || "Failed to analyze nutrition.");
  }

  errBody.data.source = "analyze";
  return errBody.data;
}

async function analyzeRecipeNutrition(meal) {
  const payload = buildAnalyzePayload(meal);
  if (!payload.ingredients.length) {
    throw new Error("This recipe has no ingredients to analyze.");
  }

  let lastError = null;

  for (let attempt = 1; attempt <= ANALYZE_MAX_RETRIES; attempt++) {
    try {
      return await requestNutritionAnalyze(payload);
    } catch (error) {
      lastError = error;
      const retryable =
        error.status >= 500 || error.status === 429 || !error.status;

      if (retryable && attempt < ANALYZE_MAX_RETRIES) {
        await delay(800 * attempt);
        continue;
      }
      break;
    }
  }

  try {
    return await analyzeRecipeNutritionViaProducts(meal);
  } catch (fallbackError) {
    const hint =
      lastError?.status === 500
        ? " The analyze server returned 500. Add your own USDA key: localStorage.setItem('nutriplan_usda_api_key', 'YOUR_KEY') — get one free at fdc.nal.usda.gov/api-key-signup.html"
        : "";
    throw new Error((fallbackError.message || lastError?.message) + hint);
  }
}

function setNutritionLoading(container) {
  if (!container) return;
  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-12">
      <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      <p class="text-gray-500 mt-4 text-sm">Analyzing nutrition...</p>
    </div>
  `;
}

function setNutritionError(container, message, onRetry) {
  if (!container) return;
  container.innerHTML = `
    <div class="text-center py-8">
      <i class="fa-solid fa-circle-exclamation text-red-500 text-3xl mb-3"></i>
      <p class="text-gray-700 font-medium mb-2">Could not load nutrition</p>
      <p class="text-sm text-gray-500 mb-4">${escapeHtml(message)}</p>
      <p class="text-xs text-gray-400 mb-4 max-w-xs mx-auto">
        Uses POST /api/nutrition/analyze first, then OpenFoodFacts product search as backup.
        For analyze only: add a USDA key via
        <code class="text-emerald-700">localStorage.setItem('nutriplan_usda_api_key','YOUR_KEY')</code>
      </p>
      <button
        type="button"
        id="nutrition-retry-btn"
        class="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700"
      >
        Retry
      </button>
    </div>
  `;
  const retryBtn = container.querySelector("#nutrition-retry-btn");
  if (retryBtn && onRetry) {
    retryBtn.addEventListener("click", onRetry);
  }
}

function renderMacroRow(key, label, value, goal) {
  const colors = MACRO_COLORS[key];
  const pct = calcProgress(toNumber(value), goal);
  return `
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <div class="w-3 h-3 rounded-full ${colors.dot}"></div>
        <span class="text-gray-700">${label}</span>
      </div>
      <span class="font-bold text-gray-900">${formatMacro(key, value)}</span>
    </div>
    <div class="w-full bg-gray-100 rounded-full h-2">
      <div
        class="${colors.bar} h-2 rounded-full transition-all duration-300"
        style="width: ${pct}%"
      ></div>
    </div>
  `;
}

function renderNutritionPanel(container, perServing, opts = {}) {
  if (!container || !perServing) return;

  const goals = opts.goals || NUTRITION_TARGETS;
  const totals = opts.totals;
  const calories = toNumber(perServing.calories);

  let extrasHtml = "";
  if (toNumber(perServing.fiber) > 0) {
    extrasHtml += `
      <div class="flex items-center justify-between pt-2">
        <div class="flex items-center gap-2">
          <div class="w-3 h-3 rounded-full bg-gray-400"></div>
          <span class="text-gray-700">Fiber</span>
        </div>
        <span class="font-bold text-gray-900">${Math.round(toNumber(perServing.fiber))}g</span>
      </div>
    `;
  }
  if (toNumber(perServing.sugar) > 0) {
    extrasHtml += `
      <div class="flex items-center justify-between pt-2">
        <div class="flex items-center gap-2">
          <div class="w-3 h-3 rounded-full bg-pink-500"></div>
          <span class="text-gray-700">Sugar</span>
        </div>
        <span class="font-bold text-gray-900">${Math.round(toNumber(perServing.sugar))}g</span>
      </div>
    `;
  }

  const totalCalLine = totals
    ? `<p class="text-xs text-gray-500 mt-1">Total recipe: ${Math.round(toNumber(totals.calories))} kcal</p>`
    : "";

  const sourceNote =
    opts.source === "products-search"
      ? `<p class="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mb-3">
          Estimate from OpenFoodFacts product search (analyze API was unavailable).
        </p>`
      : "";

  container.innerHTML = `
    ${sourceNote}
    <p class="text-sm text-gray-500 mb-4">Per serving</p>
    <div class="text-center py-4 mb-4 bg-linear-to-br from-emerald-50 to-teal-50 rounded-xl">
      <p class="text-sm text-gray-600">Calories per serving</p>
      <p class="text-4xl font-bold ${MACRO_COLORS.calories.text}">${Math.round(calories)}</p>
      ${totalCalLine}
    </div>
    <div class="space-y-4">
      ${renderMacroRow("protein", "Protein", perServing.protein, goals.protein)}
      ${renderMacroRow("carbs", "Carbs", perServing.carbs, goals.carbs)}
      ${renderMacroRow("fat", "Fat", perServing.fat, goals.fat)}
      ${extrasHtml}
    </div>
  `;
}

function getInstructionsList(meal) {
  const instr = meal.instructions;
  if (Array.isArray(instr)) return instr.filter(Boolean);
  if (typeof instr === "string" && instr.trim()) return [instr];
  return [];
}

function getInstructionPreview(meal, maxLen = 120) {
  const text = getInstructionsList(meal).join(" ").trim();
  if (!text) return "No description available.";
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen)}...`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toDateKey(date) {
  const d = startOfDay(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isSameDay(a, b) {
  return toDateKey(a) === toDateKey(b);
}

function getLast7Days(anchor = new Date()) {
  const end = startOfDay(anchor);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(end);
    date.setDate(end.getDate() - i);
    days.push({
      date,
      dateKey: toDateKey(date),
      dayName: date.toLocaleDateString(undefined, { weekday: "short" }),
      dayNum: date.getDate(),
    });
  }
  return days;
}

function getMealsForDate(meals, date) {
  return meals.filter((meal) => {
    if (!meal.loggedAt) return false;
    return isSameDay(new Date(meal.loggedAt), date);
  });
}

function getDayCalories(mealsForDay) {
  return Math.round(sumLoggedNutrition(mealsForDay).calories);
}

function updateFoodLogDate(date = selectedFoodLogDate) {
  const el = document.getElementById("foodlog-date");
  if (!el) return;
  el.textContent = startOfDay(date).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

function renderWeeklyOverview() {
  const container = document.getElementById("weekly-overview");
  if (!container) return;

  const allMeals = getFoodLogMeals();
  const days = getLast7Days(new Date());
  const selectedKey = toDateKey(selectedFoodLogDate);

  container.innerHTML = days
    .map((day) => {
      const dayMeals = getMealsForDate(allMeals, day.date);
      const kcal = getDayCalories(dayMeals);
      const isActive = day.dateKey === selectedKey;
      return `
        <button
          type="button"
          class="weekly-day${isActive ? " weekly-day--active" : ""}"
          data-date-key="${day.dateKey}"
          role="tab"
          aria-selected="${isActive}"
        >
          <span class="weekly-day-name">${day.dayName}</span>
          <span class="weekly-day-num">${day.dayNum}</span>
          <span class="weekly-day-kcal">${kcal} kcal</span>
        </button>
      `;
    })
    .join("");

  container.querySelectorAll(".weekly-day").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.dateKey;
      if (!key) return;
      const [y, m, d] = key.split("-").map(Number);
      selectedFoodLogDate = startOfDay(new Date(y, m - 1, d));
      renderFoodLog();
    });
  });
}

function initQuickLogButtons() {
  const buttons = document.querySelectorAll(".quick-log-btn");
  if (!buttons.length) return;

  buttons[0]?.addEventListener("click", () => switchView("meals"));
  buttons[1]?.addEventListener("click", () => switchView("products"));
  buttons[2]?.addEventListener("click", () => {
    Swal.fire({
      title: "Coming soon",
      text: "Custom food entry is not available yet.",
      icon: "info",
      timer: 2000,
      showConfirmButton: false,
    });
  });
}

function getYoutubeEmbedUrl(url) {
  if (!url) return "";
  return url.replace("watch?v=", "embed/");
}

function formatLogTime(isoString) {
  if (!isoString) return "";
  try {
    return new Date(isoString).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function getFoodLogMeals() {
  try {
    const raw = localStorage.getItem(FOOD_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFoodLogMeals(meals) {
  foodLogMeals = meals;
  ProductList = meals;
  localStorage.setItem(FOOD_LOG_STORAGE_KEY, JSON.stringify(meals));
}

function sumLoggedNutrition(meals) {
  const totals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const meal of meals) {
    const n = meal.nutrition || {};
    const s = meal.servings || 1;
    totals.calories += toNumber(n.calories) * s;
    totals.protein += toNumber(n.protein) * s;
    totals.carbs += toNumber(n.carbs) * s;
    totals.fat += toNumber(n.fat) * s;
  }
  return totals;
}

function updateTodayNutrition(meals = getMealsForDate(getFoodLogMeals(), selectedFoodLogDate)) {
  const totals = sumLoggedNutrition(meals);
  const unitLabels = {
    calories: "kcal",
    protein: "g",
    carbs: "g",
    fat: "g",
  };

  Object.keys(NUTRITION_TARGETS).forEach((key) => {
    const card = document.querySelector(`[data-nutrition-card="${key}"]`);
    if (!card) return;

    const current = totals[key];
    const target = NUTRITION_TARGETS[key];
    const pct = Math.round(calcProgress(current, target));
    const unit = unitLabels[key];

    const labelEl = card.querySelector("[data-nutrition-label]");
    const percentEl = card.querySelector("[data-nutrition-percent]");
    const barEl = card.querySelector("[data-nutrition-bar]");

    if (labelEl) {
      const currentDisplay =
        key === "calories"
          ? Math.round(current)
          : Math.round(current * 10) / 10;
      labelEl.textContent = `${currentDisplay} / ${target} ${unit}`;
    }
    if (percentEl) percentEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
  });
}

function scaleNutrition(perServing, servings) {
  const s = servings || 1;
  return {
    calories: toNumber(perServing.calories) * s,
    protein: toNumber(perServing.protein) * s,
    carbs: toNumber(perServing.carbs) * s,
    fat: toNumber(perServing.fat) * s,
  };
}

GetAllBtnTow() 
GetAllBtn()
GetCards("Beef")
const loading = document.getElementById("loading")
//  GetAllBtn => id , name , description
async function GetAllBtn()
{
  let request = await fetch("https://nutriplan-api.vercel.app/api/meals/categories")

  if( request.ok )
  {

     resposeAllBtnOne = await request.json()

    // console.log('resposeAllBtnOne' , resposeAllBtnOne);

    // GetResposeAllBtnOne = resposeAllBtnOne.results
    disPlayBtn() 
    
  }

}


function disPlayBtn() 
{
  
  let cartona = ""
    for( let i = 0 ; i < resposeAllBtnOne.results.length ; i++ )
    {
      cartona+= ` 
 <div
              class="category-card  ${resposeAllBtnOne.results[i].name} rounded-xl p-3 border border-emerald-200 hover:border-emerald-400 hover:shadow-md cursor-pointer transition-all group"
              data-category="Beef"
            >
              <div class="flex items-center gap-2.5">
                <div
                  class="text-white w-9 h-9 bg-gradient-to-br from-emerald-400 to-green-500 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm"
                >
                  <i class="fa-solid fa-drumstick-bite"></i>
                </div>
                <div>
                <h3 
  onclick="GetCards(this.innerHTML)" 
  class="text-sm font-bold text-gray-900">
  ${resposeAllBtnOne.results[i].name}
</h3>
                </div>
              </div>
            </div>
      `
    }
    document.getElementById("categories-grid").innerHTML = cartona
  }



async function GetAllBtnTow() 
{
 try {
  let respose = await fetch("https://nutriplan-api.vercel.app/api/meals/areas")

  if( respose.ok )
  {
    resposeAllBtnTow = await respose.json()
  //  console.log('resposeAllBtnTow' , resposeAllBtnTow);
   disPlayAllBtnTow()


  
let buttons = document.querySelectorAll(".area-btn");

for(let i = 0; i < buttons.length; i++)
{
  buttons[i].addEventListener("click", function()
  {

    // امسح الكلاس من الكل
    for(let j = 0; j < buttons.length; j++)
    {
      buttons[j].classList.remove("bg-emerald-600");
      buttons[j].classList.remove("text-white");

      buttons[j].classList.add("bg-gray-200");
      buttons[j].classList.add("text-gray-700");
    }

    // ضيفه للزرار الحالي
    this.classList.remove("bg-gray-200");
    this.classList.remove("text-gray-700");

    this.classList.add("bg-emerald-600");
    this.classList.add("text-white");

  });
}

  }

 } catch (error) {
  console.log("error" , error);
  
 }   
}



function disPlayAllBtnTow()
{
  const MAX_AREA_BUTTONS = 12;
  const areas = resposeAllBtnTow.results.slice(0, MAX_AREA_BUTTONS);

  let cartona = ""

  for( let i = 0 ; i < areas.length ; i++ )
  {
    cartona+= `

     <button class=" px-4 area-btn py-2 rounded-full font-medium text-sm whitespace-nowrap transition-all

  ${i == 0
    ? "bg-emerald-600 text-white"
    : "bg-gray-200 text-gray-700"}
  "

>
  ${areas[i].name}
</button>
    `
  }
  document.getElementById("btns").innerHTML = cartona
}




 async function GetCards(x)
{
    x = x.trim();

  //  console.log("category =", x);
let request = await fetch(`https://nutriplan-api.vercel.app/api/meals/filter?category=${encodeURIComponent(x)}&page=1&limit=25`) 

  if( request.ok )
  {
    resposeCards = await request.json()
  //  console.log( "resposeCards" , resposeCards);
   disPlatAllCards()
   
  }

}



function disPlatAllCards()
{
  let cartona = ""

  for( let i = 0 ; i < resposeCards.results.length ; i++ )
  {
    cartona+= `
    
    
    
     <div
              class="recipe-card bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all cursor-pointer group"
              data-meal-id="52772"
              onclick=" getCardDetails(${i}) "
            >
              <div class="relative h-48 overflow-hidden">
                <img
                  class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  src=${resposeCards.results[i].thumbnail}
                  alt="Teriyaki Chicken Casserole"
                  loading="lazy"
                />
                <div class="absolute bottom-3 left-3 flex gap-2">
                  <span
                    class="px-2 py-1 bg-white/90 backdrop-blur-sm text-xs font-semibold rounded-full text-gray-700"
                  >
                    ${resposeCards.results[i].category}
                  </span>
                  <span
                    class="px-2 py-1 bg-emerald-500 text-xs font-semibold rounded-full text-white"
                  >
                    ${resposeCards.results[i].area}
                  </span>
                </div>
              </div>
              <div class="p-4">
                <h3
                  class="text-base font-bold text-gray-900 mb-1 group-hover:text-emerald-600 transition-colors line-clamp-1"
                >
                 ${resposeCards.results[i].name}
                </h3>
                <p class="text-xs text-gray-600 mb-3 line-clamp-2">
                 ${escapeHtml(getInstructionPreview(resposeCards.results[i]))}
                </p>
                <div class="flex items-center justify-between text-xs">
                  <span class="font-semibold text-gray-900">
                    <i class="fa-solid fa-utensils text-emerald-600 mr-1"></i>
                   ${escapeHtml(resposeCards.results[i].category)}
                  </span>
                  <span class="font-semibold text-gray-500">
                    <i class="fa-solid fa-globe text-blue-500 mr-1"></i>
                    ${escapeHtml(resposeCards.results[i].area)}
                  </span>
                </div>
              </div>
            </div>
    
    
    `
  }

  document.getElementById("recipes-grid").innerHTML = cartona

}



function SearchCards()
{
  let Input = document.getElementById("search-input").value

  // console.log(Input);
  

  let cartona = ""

  for( let i = 0 ; i < resposeCards.results.length ; i++)
  {
    if(resposeCards.results[i].name.toLocaleLowerCase().includes(Input.toLocaleLowerCase()))
    {
      cartona += `
    
    
    
     <div
              class="recipe-card bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all cursor-pointer group"
              data-meal-id="52772"
              onclick="getCardDetails(${i})"
            >
              <div class="relative h-48 overflow-hidden">
                <img
                  class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  src=${resposeCards.results[i].thumbnail}
                  alt="Teriyaki Chicken Casserole"
                  loading="lazy"
                />
                <div class="absolute bottom-3 left-3 flex gap-2">
                  <span
                    class="px-2 py-1 bg-white/90 backdrop-blur-sm text-xs font-semibold rounded-full text-gray-700"
                  >
                    ${resposeCards.results[i].category}
                  </span>
                  <span
                    class="px-2 py-1 bg-emerald-500 text-xs font-semibold rounded-full text-white"
                  >
                    ${resposeCards.results[i].area}
                  </span>
                </div>
              </div>
              <div class="p-4">
                <h3
                  class="text-base font-bold text-gray-900 mb-1 group-hover:text-emerald-600 transition-colors line-clamp-1"
                >
                 ${resposeCards.results[i].name}
                </h3>
                <p class="text-xs text-gray-600 mb-3 line-clamp-2">
                 ${escapeHtml(getInstructionPreview(resposeCards.results[i]))}
                </p>
                <div class="flex items-center justify-between text-xs">
                  <span class="font-semibold text-gray-900">
                    <i class="fa-solid fa-utensils text-emerald-600 mr-1"></i>
                   ${escapeHtml(resposeCards.results[i].category)}
                  </span>
                  <span class="font-semibold text-gray-500">
                    <i class="fa-solid fa-globe text-blue-500 mr-1"></i>
                    ${escapeHtml(resposeCards.results[i].area)}
                  </span>
                </div>
              </div>
            </div>
    
    
    `
    }
  }
  document.getElementById("recipes-grid").innerHTML = cartona

}


function buildMealDetailsHTML(CardDetails, x) {
  const ingredients = buildIngredientStrings(CardDetails);
  const ingredientsHtml = ingredients
    .map(
      (line) => `
      <div class="flex items-center gap-3 p-3 bg-gray-50 rounded-xl hover:bg-emerald-50 transition-colors">
        <input type="checkbox" class="ingredient-checkbox w-5 h-5 text-emerald-600 rounded border-gray-300" />
        <span class="text-gray-700">${escapeHtml(line)}</span>
      </div>
    `
    )
    .join("");

  const steps = getInstructionsList(CardDetails);
  const instructionsHtml = steps
    .map(
      (step, idx) => `
      <div class="flex gap-4 p-4 rounded-xl hover:bg-gray-50 transition-colors">
        <div class="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0">
          ${idx + 1}
        </div>
        <p class="text-gray-700 leading-relaxed pt-2">${step}</p>
      </div>
    `
    )
    .join("");

  const youtubeEmbed = getYoutubeEmbedUrl(CardDetails.youtube);
  const videoSection = youtubeEmbed
    ? `
      <div class="bg-white rounded-2xl shadow-lg p-6">
        <h2 class="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <i class="fa-solid fa-video text-red-500"></i>
          Video Tutorial
        </h2>
        <div class="relative aspect-video rounded-xl overflow-hidden bg-gray-100">
          <iframe
            src="${youtubeEmbed}"
            class="absolute inset-0 w-full h-full"
            frameborder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
          ></iframe>
        </div>
      </div>
    `
    : "";

  return `
    <div class="max-w-7xl mx-auto">
      <button
        id="back-to-meals-btn"
        class="flex items-center gap-2 text-gray-600 hover:text-emerald-600 font-medium mb-6 transition-colors"
        onclick="BackSections()"
      >
        <i class="fa-solid fa-arrow-left"></i>
        <span>Back to Recipes</span>
      </button>

      <div class="bg-white rounded-2xl shadow-lg overflow-hidden mb-8">
        <div class="relative h-80 md:h-96">
          <img src="${CardDetails.thumbnail}" alt="${CardDetails.name}" class="w-full h-full object-cover" />
          <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent"></div>
          <div class="absolute bottom-0 left-0 right-0 p-8">
            <div class="flex items-center gap-3 mb-3 flex-wrap">
              <span class="px-3 py-1 bg-emerald-500 text-white text-sm font-semibold rounded-full">${CardDetails.category}</span>
              <span class="px-3 py-1 bg-blue-500 text-white text-sm font-semibold rounded-full">${CardDetails.area}</span>
            </div>
            <h1 class="text-3xl md:text-4xl font-bold text-white mb-2">${CardDetails.name}</h1>
            <div class="flex items-center gap-6 text-white/90 flex-wrap">
              <span class="flex items-center gap-2">
                <i class="fa-solid fa-utensils"></i>
                <span id="hero-servings">— servings</span>
              </span>
              <span class="flex items-center gap-2">
                <i class="fa-solid fa-fire"></i>
                <span id="hero-calories">Analyzing...</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap gap-3 mb-8">
        <button
          id="log-meal-btn"
          class="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-all opacity-50 cursor-not-allowed"
          disabled
          onclick="ShowModal(${x})"
        >
          <i class="fa-solid fa-clipboard-list"></i>
          <span>Log This Meal</span>
        </button>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div class="lg:col-span-2 space-y-8">
          <div class="bg-white rounded-2xl shadow-lg p-6">
            <h2 class="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <i class="fa-solid fa-list-check text-emerald-600"></i>
              Ingredients
              <span class="text-sm font-normal text-gray-500 ml-auto">${ingredients.length} items</span>
            </h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              ${ingredientsHtml || '<p class="text-gray-500 text-sm">No ingredients listed.</p>'}
            </div>
          </div>

          <div class="bg-white rounded-2xl shadow-lg p-6">
            <h2 class="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <i class="fa-solid fa-shoe-prints text-emerald-600"></i>
              Instructions
            </h2>
            <div class="space-y-4">
              ${instructionsHtml || '<p class="text-gray-500 text-sm">No instructions available.</p>'}
            </div>
          </div>

          ${videoSection}
        </div>

        <div class="space-y-6">
          <div class="bg-white rounded-2xl shadow-lg p-6 sticky top-24">
            <h2 class="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <i class="fa-solid fa-chart-pie text-emerald-600"></i>
              Nutrition Facts
            </h2>
            <div id="nutrition-facts-container"></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function getCardDetails(x) {
  if (!resposeCards?.results?.[x]) return;

  const CardDetails = resposeCards.results[x];
  currentMealIndex = x;
  currentNutritionData = null;

  document.getElementById("search-filters-section").classList.add("hidden");
  document.getElementById("meal-categories-section").classList.add("hidden");
  document.getElementById("all-recipes-section").classList.add("hidden");
  document.getElementById("meal-details").classList.remove("hidden");

  document.getElementById("meal-details").innerHTML = buildMealDetailsHTML(
    CardDetails,
    x
  );

  const container = document.getElementById("nutrition-facts-container");
  setNutritionLoading(container);

  const logBtn = document.getElementById("log-meal-btn");

  try {
    const data = await analyzeRecipeNutrition(CardDetails);
    currentNutritionData = data;

    renderNutritionPanel(container, data.perServing, {
      totals: data.totals,
      goals: NUTRITION_TARGETS,
      source: data.source,
    });

    const heroCal = document.getElementById("hero-calories");
    if (heroCal) {
      heroCal.textContent = `${Math.round(toNumber(data.perServing.calories))} cal/serving`;
    }

    const heroServ = document.getElementById("hero-servings");
    if (heroServ) {
      heroServ.textContent = `${data.servings || 1} servings`;
    }

    if (logBtn) {
      logBtn.disabled = false;
      logBtn.classList.remove("opacity-50", "cursor-not-allowed");
    }
  } catch (error) {
    setNutritionError(container, error.message, () => getCardDetails(x));
    if (logBtn) {
      logBtn.disabled = true;
      logBtn.classList.add("opacity-50", "cursor-not-allowed");
    }
  }
}


function BackSections()
{
    document.getElementById("search-filters-section").classList.remove("hidden")
    document.getElementById("meal-categories-section").classList.remove("hidden")
    document.getElementById("all-recipes-section").classList.remove("hidden")
  document.getElementById("meal-details").classList.add("hidden");
  
}



 async function GetSeacrhProduct()
 {
 let InputValue =  document.getElementById("product-search-input").value
 console.log("InputValue" , InputValue);
 loading.classList.remove("hidden")

  try {
    let request = await fetch(`https://nutriplan-api.vercel.app/api/products/search?q=${InputValue}&page=1&limit=24`)


    if( request.ok )
    {
      resposeSeacthProduct = await request.json()
disPlayProducts()
      console.log( "resposeSeacthProduct" , resposeSeacthProduct );
        document.getElementById("Noproducts").classList.add("hidden")
    }else {
      throw new Error("error")
    }

  } catch (error) {
    
    console.log( "error" , error );
    
  }finally {
    loading.classList.add("hidden")
  }
}



function disPlayProducts()
{
  let cartona = ""

  for( let i = 0 ; i < resposeSeacthProduct.results.length ; i++ )
  {
    cartona+= `
    
    
     <div
                class="product-card bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all cursor-pointer group"
                data-barcode="7613034626844"
                onclick = "ProductDetails(${i})"
              >
                <div
                  class="relative h-40 bg-gray-100 flex items-center justify-center overflow-hidden"
                >
                  <img
                    class="w-full h-full object-contain group-hover:scale-110 transition-transform duration-300"
                    src=${resposeSeacthProduct.results[i].image ? resposeSeacthProduct.results[i].image  :  "src/images/NoProduct.png"}
                    alt=${resposeSeacthProduct.results[i].name}
                    loading="lazy"
                  />

                  <!-- Nutri-Score Badge -->
                  <div
                    class="absolute top-2 left-2 bg-green-500 text-white text-xs font-bold px-2 py-1 rounded uppercase"
                  >
                       ${resposeSeacthProduct.results[i].name.split(" ").slice(0,2).join(" ")}
                  </div>

                  <!-- NOVA Badge -->
                  <div
                    class="absolute top-2 right-2 bg-lime-500 text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center"
                    title="NOVA 2"
                  >
                    ${resposeSeacthProduct.results[i].novaGroup  ? resposeSeacthProduct.results[i].novaGroup    :  4 }
                  </div>
                </div>

                <div class="p-4">
                  <p
                    class="text-xs text-emerald-600 font-semibold mb-1 truncate"
                  >
                    ${resposeSeacthProduct.results[i].brand}
                  </p>
                  <h3
                    class="font-bold text-gray-900 mb-2 line-clamp-2 group-hover:text-emerald-600 transition-colors"
                  >
                   ${resposeSeacthProduct.results[i].name}
                  </h3>

                  <div
                    class="flex items-center gap-3 text-xs text-gray-500 mb-3"
                  >
                    <span
                      ><i class="fa-solid fa-weight-scale mr-1"></i>${resposeSeacthProduct.results[i].nutrients.calories} kcal/</span
                    >
                    <span
                      ><i class="fa-solid fa-fire mr-1"></i>350 kcal/100g</span
                    >
                  </div>

                  <!-- Mini Nutrition -->
                  <div class="grid grid-cols-4 gap-1 text-center">
                    <div class="bg-emerald-50 rounded p-1.5">
                      <p class="text-xs font-bold text-emerald-700">${resposeSeacthProduct.results[i].nutrients.protein}</p>
                      <p class="text-[10px] text-gray-500">Protein</p>
                    </div>
                    <div class="bg-blue-50 rounded p-1.5">
                      <p class="text-xs font-bold text-blue-700">${resposeSeacthProduct.results[i].nutrients.carbs}</p>
                      <p class="text-[10px] text-gray-500">Carbs</p>
                    </div>
                    <div class="bg-purple-50 rounded p-1.5">
                      <p class="text-xs font-bold text-purple-700">${resposeSeacthProduct.results[i].nutrients.fat}</p>
                      <p class="text-[10px] text-gray-500">Fat</p>
                    </div>
                    <div class="bg-orange-50 rounded p-1.5">
                      <p class="text-xs font-bold text-orange-700">${resposeSeacthProduct.results[i].nutrients.sugar}</p>
                      <p class="text-[10px] text-gray-500">Sugar</p>
                    </div>
                  </div>
                </div>
              </div>
    
    
    
    `
  }

  document.getElementById("products-grid").innerHTML = cartona

}


function ProductDetails(x)
{
  let ProductDetails =  resposeSeacthProduct.results[x]
  console.log("ProductDetails" , resposeSeacthProduct.results[x]);

  let cartona = "" 


  cartona += `
  
  
  
  <div class="overlay hidden!" id="foodModal">

    <!-- Modal -->
    <div id="Modal" class="modal">
      <!-- Header -->
      <div class="header">

        <!-- Left -->
        <div class="left">

          <div class="product-image">
            <img
              src=${ProductDetails.image}
              alt=""
            >
          </div>

          <div class="info">

            <span class="brand">
              ${ProductDetails.brand}
            </span>

            <h1>
               ${ProductDetails.name}
            </h1>

            <p class="weight">
            ${ProductDetails.nutrients.calories} kcal
            </p>

            <!-- Badges -->
            <div class="badges">

              <!-- Badge -->
              <div class="badge">

                <div class="badge-icon square">
                  E
                </div>

                <div>
                  <h4>Nutri-Score</h4>
                  <span>Bad</span>
                </div>

              </div>

              <!-- Badge -->
              <div class="badge">

                <div class="badge-icon circle">
                  ${ProductDetails.novaGroup ? ProductDetails.novaGroup  :  4 }
                </div>

                <div>
                  <h4>NOVA</h4>
                  <span>Ultra-processed</span>
                </div>

              </div>

            </div>

          </div>

        </div>

        <!-- Close -->
        <button onclick = " CloseCard()" id="close-btn" class="close-btn">
          ×
        </button>

      </div>

      <!-- Nutrition -->
      <div class="nutrition-box">

        <!-- Title -->
        <div class="nutrition-header">

          <div class="dot"></div>

          <h2>
            Nutrition Facts
            <span>(per 100g)</span>
          </h2>

        </div>

        <!-- Calories -->
        <div class="calories">

          <h3>539</h3>

          <p>Calories</p>

        </div>

        <div class="divider"></div>

        <!-- Top Stats -->
        <div class="stats">

          <!-- Protein -->
          <div class="stat">

            <div class="progress">
              <div class="fill green"></div>
            </div>

            <h4 class="green-text">
                ${ProductDetails.nutrients.protein}
            </h4>

            <span>Protein</span>

          </div>

          <!-- Carbs -->
          <div class="stat">

            <div class="progress">
              <div class="fill blue"></div>
            </div>

            <h4 class="blue-text">
             ${ProductDetails.nutrients.carbs}
            </h4>

            <span>Carbs</span>

          </div>

          <!-- Fat -->
          <div class="stat">

            <div class="progress">
              <div class="fill purple"></div>
            </div>

            <h4 class="purple-text">
               ${ProductDetails.nutrients.fat}
            </h4>

            <span>Fat</span>

          </div>

          <!-- Sugar -->
          <div class="stat">

            <div class="progress">
              <div class="fill orange"></div>
            </div>

            <h4 class="orange-text">
               ${ProductDetails.nutrients.sugar}
            </h4>

            <span>Sugar</span>

          </div>

        </div>

        <div class="divider"></div>

        <!-- Bottom Stats -->
        <div class="bottom-stats">

          <div>
            <h5>10.6g</h5>
            <span>Saturated Fat</span>
          </div>

          <div>
            <h5>0.0g</h5>
            <span>Fiber</span>
          </div>

          <div>
            <h5>0.11g</h5>
            <span>Salt</span>
          </div>

        </div>

      </div>

      <!-- Ingredients -->
      <div class="ingredients">

        <h3>
          ☰ Ingredients
        </h3>

        <p>
          Sucre, huile de palme, NOISETTES 13%, LAIT écrémé en poudre 8,7%,
          cacao maigre 7,4%, émulsifiants: lécithines [SOJA]; vanilline.
          Sans gluten
        </p>

      </div>

      <!-- Allergens -->
      <div class="allergens">

        <h3>
          ⚠ Allergens
        </h3>

        <p>
          en:milk,en:nuts,en:soybeans
        </p>

      </div>

      <!-- Buttons -->
      <div class="buttons">

        <button class="btn-green">
          + Log This Food
        </button>

        <button onclick = " CloseCard()" class="btn-gray">
          Close
        </button>

      </div>

    </div>

  </div>




  
  
  
  
  
  
  
  `

  document.getElementById("test").innerHTML = cartona
  
}


function CloseCard()
{

  document.getElementById("test").innerHTML = ""
  // console.log("dlsd");
  
}




function updateModalNutritionPreview() {
  const grid = document.getElementById("modal-nutrition-grid");
  if (!grid || !currentNutritionData?.perServing) return;

  const scaled = scaleNutrition(
    currentNutritionData.perServing,
    modalServingsCount
  );

  const cells = grid.querySelectorAll("[data-modal-macro]");
  cells.forEach((cell) => {
    const key = cell.dataset.modalMacro;
    if (key === "calories") {
      cell.textContent = Math.round(scaled.calories);
    } else {
      cell.textContent = `${Math.round(scaled[key])}g`;
    }
  });
}

function changeModalServings(delta) {
  modalServingsCount = Math.max(1, modalServingsCount + delta);
  const input = document.getElementById("modal-servings-input");
  if (input) input.value = modalServingsCount;
  updateModalNutritionPreview();
}

function ShowModal(x) {
  if (!currentNutritionData?.perServing) {
    Swal.fire({
      title: "Nutrition not ready",
      text: "Please wait for nutrition analysis to finish.",
      icon: "warning",
      timer: 2000,
      showConfirmButton: false,
    });
    return;
  }

  const CardDetails = resposeCards.results[x];
  modalServingsCount = 1;
  const perServing = currentNutritionData.perServing;
  const preview = scaleNutrition(perServing, 1);

  const cartona = `
    <div id="modaaaal" class="modal-overlay">
      <div class="log-modal">
        <div class="meal-header">
          <img src="${CardDetails.thumbnail}" alt="${CardDetails.name}" />
          <div class="meal-text">
            <h4>${CardDetails.name}</h4>
            <p>${CardDetails.category}</p>
          </div>
        </div>

        <div class="servings-section">
          <h3>Number of Servings</h3>
          <div class="counter">
            <button type="button" onclick="changeModalServings(-1)">-</button>
            <input id="modal-servings-input" type="text" value="1" readonly />
            <button type="button" onclick="changeModalServings(1)">+</button>
          </div>
        </div>

        <div class="nutrition-box">
          <p>Nutrition for selected servings (from API):</p>
          <div class="nutrition-grid" id="modal-nutrition-grid">
            <div>
              <h4 data-modal-macro="calories" class="macro-calories-text">${Math.round(preview.calories)}</h4>
              <span>Calories</span>
            </div>
            <div>
              <h4 data-modal-macro="protein">${Math.round(preview.protein)}g</h4>
              <span>Protein</span>
            </div>
            <div>
              <h4 data-modal-macro="carbs">${Math.round(preview.carbs)}g</h4>
              <span>Carbs</span>
            </div>
            <div>
              <h4 data-modal-macro="fat">${Math.round(preview.fat)}g</h4>
              <span>Fat</span>
            </div>
          </div>
        </div>

        <div class="modal-buttons">
          <button type="button" onclick="CloseCard()" class="cancel-btn">Cancel</button>
          <button type="button" onclick="logMeal(${x})" class="log-btn">Log Meal</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById("test").innerHTML = cartona;
}









async function logMeal(x) {
  const meal = resposeCards?.results?.[x];
  if (!meal) return;

  if (!currentNutritionData?.perServing) {
    Swal.fire({
      title: "Nutrition unavailable",
      text: "Could not log meal without nutrition data.",
      icon: "error",
    });
    return;
  }

  const servings = modalServingsCount || 1;
  const meals = getFoodLogMeals();

  meals.push({
    ...meal,
    servings,
    loggedAt: new Date().toISOString(),
    nutrition: { ...currentNutritionData.perServing },
  });

  saveFoodLogMeals(meals);
  CloseCard();
  renderFoodLog();

  Swal.fire({
    title: "Meal Logged!",
    text: `${meal.name} has been added to your daily log.`,
    icon: "success",
    timer: 1700,
    showConfirmButton: false,
  });
}

function getFoodLogEmptyStateHTML() {
  return `
    <div class="foodlog-empty-state empty-state-container py-10">
      <div class="icon-wrapper foodlog-empty-icon">
        <i class="fa-solid fa-utensils"></i>
      </div>
      <h2 class="main-title">No food logged today</h2>
      <p class="sub-title max-w-md mx-auto">
        Start tracking your nutrition by logging meals or scanning products
      </p>
      <div class="foodlog-empty-actions">
        <button
          type="button"
          class="foodlog-empty-btn foodlog-empty-btn--recipes"
          data-foodlog-go="meals"
        >
          <i class="fa-solid fa-plus"></i>
          Browse Recipes
        </button>
        <button
          type="button"
          class="foodlog-empty-btn foodlog-empty-btn--products"
          data-foodlog-go="products"
        >
          <i class="fa-solid fa-barcode"></i>
          Scan Product
        </button>
      </div>
    </div>
  `;
}

function bindFoodLogEmptyActions(root) {
  if (!root) return;
  root.querySelectorAll("[data-foodlog-go]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.foodlogGo;
      if (view) switchView(view);
    });
  });
}

function renderFoodLog() {
  const allMeals = getFoodLogMeals();
  const dayMeals = getMealsForDate(allMeals, selectedFoodLogDate);
  const count = dayMeals.length;

  let cardsHtml = "";

  if (count === 0) {
    cardsHtml = getFoodLogEmptyStateHTML();
  } else {
    allMeals.forEach((entry, globalIndex) => {
      if (!entry.loggedAt || !isSameDay(new Date(entry.loggedAt), selectedFoodLogDate)) {
        return;
      }

      const scaled = scaleNutrition(entry.nutrition || {}, entry.servings || 1);

      cardsHtml += `
        <div class="meal-card">
          <div class="meal-left">
            <img src="${escapeHtml(entry.thumbnail)}" alt="${escapeHtml(entry.name)}" />
            <div class="meal-info">
              <h2>${escapeHtml(entry.name)}</h2>
              <div class="details">
                <span>${entry.servings || 1} serving${(entry.servings || 1) > 1 ? "s" : ""}</span>
                <span class="dot">•</span>
                <span>${escapeHtml(entry.category || "Recipe")}</span>
              </div>
              <p>${formatLogTime(entry.loggedAt)}</p>
            </div>
          </div>
          <div class="meal-right">
            <div class="calories">
              <h3>${Math.round(scaled.calories)}</h3>
              <span>kcal</span>
            </div>
            <div class="macro macro-protein">${Math.round(scaled.protein)}g P</div>
            <div class="macro macro-carbs">${Math.round(scaled.carbs)}g C</div>
            <div class="macro macro-fat">${Math.round(scaled.fat)}g F</div>
            <button type="button" onclick="deleteFoodLogItem(${globalIndex})" class="delete-btn" aria-label="Delete">🗑</button>
          </div>
        </div>
      `;
    });
  }

  const crud = document.getElementById("crud");
  if (crud) {
    crud.innerHTML = `
      <div class="flex items-center justify-between mb-3">
        <h4 id="logged-items-count" class="text-sm font-semibold text-gray-700">
          Logged Items (${count})
        </h4>
        <button
          id="clear-foodlog"
          class="text-red-500 hover:text-red-600 text-sm font-medium"
          style="display: ${allMeals.length > 0 ? "inline-flex" : "none"}"
        >
          <i class="fa-solid fa-trash mr-1"></i>Clear All
        </button>
      </div>
      <div id="foodlog-meals-list" class="space-y-3">${cardsHtml}</div>
    `;

    const newClearBtn = document.getElementById("clear-foodlog");
    if (newClearBtn) {
      newClearBtn.addEventListener("click", clearFoodLog);
    }

    if (count === 0) {
      bindFoodLogEmptyActions(crud);
    }
  }

  updateFoodLogDate(selectedFoodLogDate);
  updateTodayNutrition(dayMeals);
  renderWeeklyOverview();
}

function deleteFoodLogItem(index) {
  const meals = getFoodLogMeals();
  meals.splice(index, 1);
  saveFoodLogMeals(meals);
  renderFoodLog();
}

function clearFoodLog() {
  saveFoodLogMeals([]);
  renderFoodLog();
}

function DeleteItem(index) {
  deleteFoodLogItem(index);
}

function testTow() {
  renderFoodLog();
}

function test(x) {
  logMeal(x);
}