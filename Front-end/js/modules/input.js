import { createRecipeCard, renderPagination } from "./recipe-view.js";
import {
  renderRecipeDetail,
  updateRecipeBookmarkState,
  updateRecipeLikeState,
} from "./recipe-detail.js?v=20261207-1";
import { initFilters } from "./filters.js?v=20261205-1";
import {
  pushViewState,
  readViewState,
  updateViewState,
} from "./view-state.js";
import { API_BASE_URL } from "./api.js";
import { trackButtonClick, trackEvent } from "./analytics.js";
import {
  bindRecipeOfflineStatus,
  clearOfflineListStatus,
  clearUnavailableStatus,
  ensureOnline,
  getStatusMessage,
  showListErrorStatus,
  showUnavailableStatus,
} from "./status.js?v=20261205-1";

const UNSUPPORTED_CHARACTER_PATTERN = /[^\x00-\x7F]/;
const EMOJI_PATTERN =
  /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200D\uFE0E\uFE0F\u20E3]/gu;

export const EMAIL_ERROR_MESSAGE =
  "Format email tidak sesuai (contoh: madinatul@gmail.com)";
export const PASSWORD_ERROR_MESSAGE =
  "Kata sandi harus terdiri dari 8 hingga 64 karakter dan harus mengandung kombinasi huruf dan angka";

export function loadDeferredImages(container) {
  if (!(container instanceof Element)) {
    throw new Error("Kontainer gambar tertunda tidak valid.");
  }

  container.querySelectorAll("img[data-src]").forEach((image) => {
    const source = image.getAttribute("data-src");
    if (!source) {
      return;
    }

    image.setAttribute("src", source);
    image.removeAttribute("data-src");
  });
}

export function containsUnsupportedCharacter(value) {
  return UNSUPPORTED_CHARACTER_PATTERN.test(value);
}

export function containsUnsupportedEmailCharacter(value) {
  return (
    containsUnsupportedCharacter(value) ||
    /(?:^|[.@])xn--[a-z0-9-]+/i.test(value)
  );
}

export function sanitizeEmailUnsupportedCharacters(value) {
  return sanitizeUnsupportedCharacters(value);
}

export function sanitizeUnsupportedCharacters(value) {
  return value
    .replace(EMOJI_PATTERN, "")
    .replace(/[^\x00-\x7F]/g, "");
}

export function blockUnsupportedCharacters(
  input,
  {
    message,
    setError,
    clearError,
    isEmailIdentifier = false,
    requireEmailMarker = false,
  },
) {
  const insertCleanedText = (text) => {
    const cleanedText = sanitizeUnsupportedCharacters(text);
    if (input.type === "email") {
      input.value = `${input.value}${cleanedText}`;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }

    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    input.setRangeText(cleanedText, start, end, "end");
  };

  const rejectBeforeInput = (event) => {
    if (!event.inputType?.startsWith("insert")) return;
    if (!event.data) return;
    const hasUnsupportedData = isEmailIdentifier
      ? containsUnsupportedEmailCharacter(event.data)
      : containsUnsupportedCharacter(event.data);
    if (!hasUnsupportedData) return;

    const candidate = `${input.value}${event.data}`;
    if (requireEmailMarker && !candidate.includes("@")) return;

    const cleanedText = sanitizeUnsupportedCharacters(event.data);
    event.preventDefault();
    if (!cleanedText) {
      return;
    }
    insertCleanedText(cleanedText);
  };

  const rejectPaste = (event) => {
    const pastedText = event.clipboardData?.getData("text") || "";
    const hasUnsupportedText = isEmailIdentifier
      ? containsUnsupportedEmailCharacter(pastedText)
      : containsUnsupportedCharacter(pastedText);
    if (!hasUnsupportedText) return;

    const candidate = `${input.value}${pastedText}`;
    if (requireEmailMarker && !candidate.includes("@")) return;

    event.preventDefault();
    if (!sanitizeUnsupportedCharacters(pastedText)) {
      return;
    }
    insertCleanedText(pastedText);
  };

  input.addEventListener("beforeinput", rejectBeforeInput);
  input.addEventListener("paste", rejectPaste);
  input.addEventListener("input", () => {
    if (requireEmailMarker && !input.value.includes("@")) {
      clearError();
      return;
    }

    const cleanedValue = isEmailIdentifier
      ? sanitizeEmailUnsupportedCharacters(input.value)
      : sanitizeUnsupportedCharacters(input.value);
    if (cleanedValue !== input.value) {
      input.value = cleanedValue;
    }
    clearError();
  });
  input.addEventListener("change", () => {
    const cleanedValue = isEmailIdentifier
      ? sanitizeEmailUnsupportedCharacters(input.value)
      : sanitizeUnsupportedCharacters(input.value);
    if (cleanedValue !== input.value) {
      input.value = cleanedValue;
    }
    clearError();
  });
}

const MAX_ADDITIONAL_INGREDIENTS = 5;
const MAX_ADDITIONAL_INGREDIENTS_MESSAGE =
  "Sudah mencapai batas maksimum bahan";
const MAIN_INGREDIENT_SEPARATOR_PATTERN = /[,.;\n]/g;
const MOBILE_API_PAGES_PER_DISPLAY_PAGE = 1;
const DESKTOP_API_PAGES_PER_DISPLAY_PAGE = 4;

function getIngredients(value) {
  return value
    .split(/[,.;\n]+/)
    .map((ingredient) => ingredient.trim().toLocaleLowerCase("id"))
    .filter(Boolean);
}

async function fetchRecipes(endpoint, params = {}) {
  const url = new URL(`${API_BASE_URL}/${endpoint}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const token = localStorage.getItem("token");
  let response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (response.status === 401 && token) {
    localStorage.removeItem("token");
    response = await fetch(url);
  }

  const result = await response.json();
  if (!response.ok || result.status === "error") {
    throw new Error(result.message || "Permintaan resep gagal.");
  }
  return result;
}

function setupRecipeListScrollbar(scrollbar) {
  const scrollArea = document.scrollingElement;
  if (!scrollArea) {
    throw new Error("Area gulir daftar resep tidak ditemukan.");
  }

  const thumbStart = Number.parseFloat(getComputedStyle(scrollbar).top);
  if (!Number.isFinite(thumbStart)) {
    throw new Error("Posisi scrollbar daftar resep tidak valid.");
  }

  let dragStartY = 0;
  let dragStartScrollTop = 0;
  let isDragging = false;

  function updateThumb() {
    const viewportHeight = window.innerHeight;
    const scrollRange = scrollArea.scrollHeight - viewportHeight;
    const trackHeight = Math.max(0, viewportHeight - thumbStart);

    if (scrollRange <= 0 || trackHeight <= 0) {
      scrollbar.hidden = true;
      return;
    }

    const thumbHeight = Math.min(
      trackHeight,
      Math.max(24, (trackHeight * viewportHeight) / scrollArea.scrollHeight),
    );
    const thumbTravel = trackHeight - thumbHeight;
    const scrollProgress = window.scrollY / scrollRange;

    scrollbar.hidden = false;
    scrollbar.style.top = `${thumbStart + thumbTravel * scrollProgress}px`;
    scrollbar.style.height = `${thumbHeight}px`;
    scrollbar.setAttribute("aria-valuenow", String(Math.round(scrollProgress * 100)));
  }

  function moveThumb(event) {
    if (!isDragging) {
      return;
    }

    const viewportHeight = window.innerHeight;
    const scrollRange = scrollArea.scrollHeight - viewportHeight;
    const trackHeight = Math.max(0, viewportHeight - thumbStart);
    const thumbTravel = Math.max(0, trackHeight - scrollbar.offsetHeight);

    if (scrollRange <= 0 || thumbTravel <= 0) {
      return;
    }

    window.scrollTo(
      0,
      dragStartScrollTop +
        ((event.clientY - dragStartY) / (thumbTravel || 1)) * scrollRange,
    );
  }

  function finishDragging() {
    isDragging = false;
  }

  window.addEventListener("scroll", updateThumb, { passive: true });
  window.addEventListener("resize", updateThumb);
  scrollbar.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || scrollbar.hidden) {
      return;
    }

    event.preventDefault();
    isDragging = true;
    dragStartY = event.clientY;
    dragStartScrollTop = window.scrollY;
    scrollbar.setPointerCapture(event.pointerId);
  });
  scrollbar.addEventListener("pointermove", moveThumb);
  scrollbar.addEventListener("pointerup", finishDragging);
  scrollbar.addEventListener("pointercancel", finishDragging);
  scrollbar.addEventListener("keydown", (event) => {
    const pageStep = Math.max(24, window.innerHeight * 0.9);
    const lineStep = 32;

    switch (event.key) {
      case "ArrowUp":
        window.scrollBy(0, -lineStep);
        break;
      case "ArrowDown":
        window.scrollBy(0, lineStep);
        break;
      case "PageUp":
        window.scrollBy(0, -pageStep);
        break;
      case "PageDown":
        window.scrollBy(0, pageStep);
        break;
      case "Home":
        window.scrollTo(0, 0);
        break;
      case "End":
        window.scrollTo(0, scrollArea.scrollHeight);
        break;
      default:
        return;
    }

    event.preventDefault();
  });

  updateThumb();
  return updateThumb;
}

export function initInput() {
  const recipeSearchForm = document.querySelector("#recipe-search");
  const ingredientSearchForm = document.querySelector("#ingredient-search");
  const recipeGrid = document.querySelector("#recipe-grid");
  const recipeListScrollbar = document.querySelector(".recipe-list-scrollbar");
  const searchPanel = document.querySelector(".search-panel");
  const recipeContent = document.querySelector(".recipe-content");
  const detailScreen = document.querySelector("#recipe-detail");
  const detailTitle = document.querySelector("#detail-recipe-title");
  const detailFeedback = document.querySelector("#detail-feedback");
  const detailBackButton = document.querySelector("#detail-back");
  const detailLikeButton = document.querySelector("#detail-like");
  const detailBookmarkButton = document.querySelector("#detail-bookmark");
  const stepsLikeButton = document.querySelector("#steps-like");
  const detailStepsButton = document.querySelector("#detail-steps");
  const stepsDialog = document.querySelector("#recipe-steps-screen");
  const stepsFeedback = document.querySelector("#recipe-steps-empty-state");
  const cookingModeScreen = document.querySelector("#cooking-mode-screen");
  const cookingModeFeedback = document.querySelector(
    "#cooking-mode-step-description",
  );
  const copySuccessDialog = document.querySelector("#copy-success-dialog");
  const copySuccessClose = document.querySelector("#copy-success-close");
  const networkStatus = document.querySelector("#network-status");
  const emptyState = document.querySelector("#empty-state");
  const pagination = document.querySelector(".pagination");
  const ingredientCount = document.querySelector("#ingredient-count");
  const mixButton = ingredientSearchForm?.querySelector(".mix-button");
  const filterButton = document.querySelector("#filter-button");
  const validationDialog = document.querySelector("#validation-dialog");
  const validationMessage = document.querySelector("#validation-message");
  const validationDialogButton = validationDialog?.querySelector("button");
  const bookmarkUnavailableDialog = document.querySelector(
    "#bookmark-unavailable-dialog",
  );
  const bookmarkUnavailableClose = document.querySelector(
    "#bookmark-unavailable-close",
  );
  const bookmarkSuccessDialog = document.querySelector(
    "#bookmark-success-dialog",
  );
  const bookmarkSuccessMessage = document.querySelector(
    "#bookmark-success-message",
  );
  const bookmarkSuccessClose = document.querySelector(
    "#bookmark-success-close",
  );

  if (
    !(recipeSearchForm instanceof HTMLFormElement) ||
    !(ingredientSearchForm instanceof HTMLFormElement) ||
    !(recipeGrid instanceof HTMLElement) ||
    !(recipeListScrollbar instanceof HTMLImageElement) ||
    !(searchPanel instanceof HTMLElement) ||
    !(recipeContent instanceof HTMLElement) ||
    !(detailScreen instanceof HTMLElement) ||
    !(detailTitle instanceof HTMLElement) ||
    !(detailFeedback instanceof HTMLElement) ||
    !(detailBackButton instanceof HTMLButtonElement) ||
    !(detailLikeButton instanceof HTMLButtonElement) ||
    !(detailBookmarkButton instanceof HTMLButtonElement) ||
    !(stepsLikeButton instanceof HTMLButtonElement) ||
    !(detailStepsButton instanceof HTMLButtonElement) ||
    !(stepsDialog instanceof HTMLElement) ||
    !(stepsFeedback instanceof HTMLElement) ||
    !(cookingModeScreen instanceof HTMLElement) ||
    !(cookingModeFeedback instanceof HTMLElement) ||
    !(copySuccessDialog instanceof HTMLDialogElement) ||
    !(copySuccessClose instanceof HTMLButtonElement) ||
    !(networkStatus instanceof HTMLElement) ||
    !(emptyState instanceof HTMLElement) ||
    !(pagination instanceof HTMLElement) ||
    !(ingredientCount instanceof HTMLElement) ||
    !(mixButton instanceof HTMLButtonElement) ||
    !(filterButton instanceof HTMLButtonElement) ||
    !(validationDialog instanceof HTMLDialogElement) ||
    !(validationMessage instanceof HTMLElement) ||
    !(validationDialogButton instanceof HTMLButtonElement) ||
    !(bookmarkUnavailableDialog instanceof HTMLDialogElement) ||
    !(bookmarkUnavailableClose instanceof HTMLButtonElement) ||
    !(bookmarkSuccessDialog instanceof HTMLDialogElement) ||
    !(bookmarkSuccessMessage instanceof HTMLElement) ||
    !(bookmarkSuccessClose instanceof HTMLButtonElement)
  ) {
    throw new Error("Elemen pencarian atau dialog validasi tidak ditemukan.");
  }

  const updateRecipeListScrollbar = setupRecipeListScrollbar(recipeListScrollbar);

  const mainIngredientInput = ingredientSearchForm.elements.namedItem("bahan-utama");
  const additionalIngredientsInput =
    ingredientSearchForm.elements.namedItem("bahan-tambahan");
  const recipeQueryInput = recipeSearchForm.elements.namedItem("resep");

  if (
    !(mainIngredientInput instanceof HTMLInputElement) ||
    !(additionalIngredientsInput instanceof HTMLInputElement) ||
    !(recipeQueryInput instanceof HTMLInputElement)
  ) {
    throw new Error("Elemen input pencarian tidak valid.");
  }

  let currentSearch = null;
  const desktopRecipeMedia = window.matchMedia("(min-width: 768px)");
  let currentPage = 1;
  let totalApiPages = 1;
  let apiPagesPerDisplayPage = desktopRecipeMedia.matches
    ? DESKTOP_API_PAGES_PER_DISPLAY_PAGE
    : MOBILE_API_PAGES_PER_DISPLAY_PAGE;
  let submittedSearchValues = null;
  let returnToMostLikedOnValidationClose = false;
  let latestRequestId = 0;
  let latestDetailRequestId = 0;
  let activeRecipe = null;
  let activeRecipeCard = null;
  let activeAvailableIngredients = [];
  let isSavedViewActive = false;
  const initialViewState = readViewState();
  let previousScrollPosition = 0;
  let isCopyingMissingList = false;
  let lastMissingListCopyAt = 0;
  let hasShownMultiRecipeWarning = false;

  const filters = initFilters(() => {
    trackEvent("FILTER_APPLIED", {
      filters: filters.getSelectedFilters(),
    });
    void loadRecipes(currentSearch);
  });

  function getCurrentSearchValues() {
    return {
      mainIngredient: mainIngredientInput.value.trim(),
      additionalIngredients: additionalIngredientsInput.value.trim(),
      recipeQuery: recipeQueryInput.value.trim(),
    };
  }

  function updateFilterButtonState() {
    const currentValues = getCurrentSearchValues();
    const hasUnsubmittedInput =
      Object.values(currentValues).some(Boolean) &&
      (!submittedSearchValues ||
        Object.keys(currentValues).some(
          (key) => currentValues[key] !== submittedSearchValues[key],
        ));
    filterButton.disabled = hasUnsubmittedInput;
  }

  function showValidationDialog(message, { returnToMostLiked = false } = {}) {
    returnToMostLikedOnValidationClose = returnToMostLiked;
    validationMessage.textContent = message;
    if (!validationDialog.open) {
      validationDialog.showModal();
    }
  }

  validationDialogButton.addEventListener("click", () => {
    validationDialog.close();
  });
  validationDialog.addEventListener("close", () => {
    if (!returnToMostLikedOnValidationClose) {
      return;
    }

    returnToMostLikedOnValidationClose = false;
    hasShownMultiRecipeWarning = false;
    filters.reset();
    updateIngredientCount();
    updateFilterButtonState();
    void loadRecipes(null);
  });
  copySuccessClose.addEventListener("click", () => copySuccessDialog.close());
  bookmarkUnavailableClose.addEventListener("click", () =>
    bookmarkUnavailableDialog.close(),
  );
  bookmarkSuccessClose.addEventListener("click", () =>
    bookmarkSuccessDialog.close(),
  );

  function applyAnonymousLikeState(recipe) {
    const storedValue = localStorage.getItem(
      `anonymous-recipe-like-${recipe.id_resep}`,
    );
    if (storedValue === null) {
      return {
        ...recipe,
        sudah_like: recipe.sudah_like === true,
        jumlah_like: Math.max(0, Number(recipe.jumlah_like) || 0),
      };
    }

    const isLiked = storedValue === "true";
    return {
      ...recipe,
      sudah_like: isLiked,
      jumlah_like: Math.max(0, Number(recipe.jumlah_like) || 0),
    };
  }

  function updateRecipeCardLikeCount(recipe) {
    const card = [...recipeGrid.querySelectorAll(".recipe-card")].find(
      (item) => item.dataset.recipeId === String(recipe.id_resep),
    );
    const countLabel = card?.querySelector(".recipe-likes .like-count");
    const likeBadge = card?.querySelector(".recipe-likes");
    if (!countLabel || !likeBadge) {
      return;
    }
    const count = Math.max(0, Number(recipe.jumlah_like) || 0);
    countLabel.textContent = String(count);
    likeBadge.setAttribute("aria-label", `${count} suka`);
  }

  function resetDetailActionButtons() {
    for (const btn of [detailLikeButton, stepsLikeButton]) {
      btn.classList.remove("is-active");
      btn.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-label", "Sukai resep");
    }
    detailBookmarkButton.classList.remove("is-active");
    detailBookmarkButton.setAttribute("aria-pressed", "false");
    detailBookmarkButton.setAttribute("aria-label", "Simpan resep");
    const bookmarkImage = detailBookmarkButton.querySelector("img");
    if (bookmarkImage) {
      bookmarkImage.src = "assets/figma/detail-bookmark.svg";
    }
  }

  function updateIngredientCount() {
    const rawValue = additionalIngredientsInput.value;
    const ingredients = getIngredients(rawValue);
    const additionalIngredientCount = ingredients.length;

    ingredientCount.textContent = `${additionalIngredientCount}/${MAX_ADDITIONAL_INGREDIENTS}`;
    ingredientCount.setAttribute(
      "aria-label",
      `${additionalIngredientCount} dari maksimal ${MAX_ADDITIONAL_INGREDIENTS} bahan tambahan`,
    );

    return additionalIngredientCount;
  }

  function updateAdditionalIngredientLimit() {
    const rawValue = additionalIngredientsInput.value;
    const separatorCount = (rawValue.match(/[,.;\n]/g) || []).length;
    const isAtLimit =
      getIngredients(rawValue).length > MAX_ADDITIONAL_INGREDIENTS ||
      separatorCount >= MAX_ADDITIONAL_INGREDIENTS;
    mixButton.disabled = isAtLimit;
    return isAtLimit;
  }

  function validateAdditionalIngredientLimit() {
    if (!updateAdditionalIngredientLimit()) {
      return false;
    }

    showValidationDialog(MAX_ADDITIONAL_INGREDIENTS_MESSAGE);
    return true;
  }

  function setDetailFeedback(message) {
    detailFeedback.textContent = message;
    detailFeedback.hidden = !message;
  }

  function isHomeListVisible() {
    return !isSavedViewActive && !recipeContent.hidden && detailScreen.hidden;
  }

  const syncRecipeOfflineStatus = bindRecipeOfflineStatus({
    detailScreen,
    detailFeedback,
    networkStatus,
    emptyState,
    stepsScreen: stepsDialog,
    stepsFeedback,
    cookingScreen: cookingModeScreen,
    cookingFeedback: cookingModeFeedback,
    isHomeListVisible,
    onHomeOnline: () => void loadRecipes(currentSearch, currentPage),
    getActiveRecipe: () => activeRecipe,
    getActiveRecipeCard: () => activeRecipeCard,
    onRetryDetail: (card) => void openRecipeDetail(card),
  });

  function closeRecipeDetail() {
    updateViewState({ recipe: null });
    const shouldRefreshMostLiked = currentSearch === null && !isSavedViewActive;
    latestDetailRequestId += 1;
    detailScreen.hidden = true;
    searchPanel.hidden = false;
    loadDeferredImages(searchPanel);
    recipeContent.hidden = isSavedViewActive;
    const savedScreen = document.querySelector("#view-saved");
    if (savedScreen instanceof HTMLElement) {
      savedScreen.hidden = !isSavedViewActive;
    }
    clearUnavailableStatus(detailScreen, detailFeedback);
    activeRecipe = null;
    activeRecipeCard = null;
    activeAvailableIngredients = [];
    syncRecipeOfflineStatus();
    if (stepsDialog && !stepsDialog.hidden) {
      stepsDialog.hidden = true;
    }
    window.scrollTo(0, previousScrollPosition);
    if (shouldRefreshMostLiked) {
      void loadRecipes(null);
    }
    if (isSavedViewActive) {
      window.dispatchEvent(new Event("recipe:saved-refresh"));
    }
  }

  window.addEventListener("recipe:navigate-home", () => {
    updateViewState({ view: null, recipe: null });
    isSavedViewActive = false;
    const stepsScreen = document.querySelector("#recipe-steps-screen");
    const cookingModeScreen = document.querySelector("#cooking-mode-screen");
    if (stepsScreen instanceof HTMLElement) {
      stepsScreen.hidden = true;
    }
    if (cookingModeScreen instanceof HTMLElement) {
      cookingModeScreen.hidden = true;
    }
    currentSearch = null;
    filters.reset();
    closeRecipeDetail();
  });

  window.addEventListener("recipe:navigate-saved", () => {
    if (!localStorage.getItem("token")) {
      return;
    }
    isSavedViewActive = true;
    currentSearch = null;
    const stepsScreen = document.querySelector("#recipe-steps-screen");
    const cookingModeScreen = document.querySelector("#cooking-mode-screen");
    if (stepsScreen instanceof HTMLElement) {
      stepsScreen.hidden = true;
    }
    if (cookingModeScreen instanceof HTMLElement) {
      cookingModeScreen.hidden = true;
    }
  });

  window.addEventListener("recipe:open-detail-from-saved", (event) => {
    if (
      !(event instanceof CustomEvent) ||
      !event.detail ||
      typeof event.detail !== "object" ||
      !/^\d+$/.test(String(event.detail.id))
    ) {
      return;
    }
    const savedScreen = document.querySelector("#view-saved");
    if (savedScreen instanceof HTMLElement) {
      savedScreen.hidden = true;
    }
    const card = document.createElement("article");
    card.dataset.recipeId = String(event.detail.id);
    card.dataset.recipeTitle = String(event.detail.title || "");
    void openRecipeDetail(card);
  });

  async function openRecipeDetail(card, { restore = null } = {}) {
    const recipeId = card.dataset.recipeId;
    if (!recipeId || !/^\d+$/.test(recipeId)) {
      setDetailFeedback("ID resep tidak valid.");
      return;
    }

    window.dispatchEvent(new Event("recipe:stop-voice"));
    activeRecipeCard = card;
    if (restore) {
      updateViewState({ recipe: recipeId });
    } else {
      pushViewState({ recipe: recipeId, screen: null });
    }

    const titleFromCard =
      card.dataset.recipeTitle ||
      card.querySelector("h2")?.textContent?.trim() ||
      "";
    const requestId = ++latestDetailRequestId;
    previousScrollPosition = window.scrollY;
    searchPanel.hidden = true;
    recipeContent.hidden = true;
    detailScreen.hidden = false;
    detailScreen.scrollTop = 0;
    clearUnavailableStatus(detailScreen, detailFeedback);
    detailScreen.classList.add("is-loading");
    detailScreen.setAttribute("aria-busy", "true");
    detailTitle.textContent = titleFromCard || "Memuat resep...";
    activeRecipe = null;
    activeAvailableIngredients = [];
    document.querySelector("#detail-missing-list")?.replaceChildren();
    document.querySelector("#detail-available-list")?.replaceChildren();
    resetDetailActionButtons();
    setDetailFeedback("Memuat detail resep...");
    window.scrollTo(0, 0);

    try {
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      if (requestId !== latestDetailRequestId || detailScreen.hidden) {
        return;
      }

      const result = await fetchRecipes(`recipes/${recipeId}`);
      if (requestId !== latestDetailRequestId || detailScreen.hidden) {
        return;
      }

      const recipe = result.data;
      if (!recipe || typeof recipe !== "object") {
        throw new Error("Data detail resep tidak tersedia");
      }
      if (!localStorage.getItem("token")) {
        Object.assign(recipe, applyAnonymousLikeState(recipe));
      }

      let availableIngredients = [];
      if (currentSearch?.type === "ingredients") {
        try {
          const matchedIngredients = JSON.parse(card.dataset.availableIngredients || "[]");
          availableIngredients = Array.isArray(matchedIngredients) && matchedIngredients.length
            ? matchedIngredients
            : getIngredients(currentSearch.query);
        } catch (error) {
          throw new Error("Kombinasi bahan yang anda masukkan tidak tersedia, mau coba kombinasi bahan lain?", { cause: error });
        }
      }

      activeRecipe = recipe;
      activeAvailableIngredients = availableIngredients;
      renderRecipeDetail(recipe, activeAvailableIngredients, restore);
      detailScreen.classList.remove("is-loading");
      detailScreen.removeAttribute("aria-busy");
      setDetailFeedback("");
    } catch (error) {
      if (requestId !== latestDetailRequestId) {
        return;
      }
      detailScreen.classList.remove("is-loading");
      detailScreen.removeAttribute("aria-busy");
      if (!titleFromCard) {
        detailTitle.textContent = "Detail resep tidak tersedia";
      }
      showUnavailableStatus(
        detailScreen,
        detailFeedback,
        error,
        "Detail resep tidak tersedia",
      );
    }
  }

  let isLikeSubmitting = false;
  let likeRequestRecipeId = null;
  let queuedLikeTarget = null;
  async function handleLikeAction() {
    if (!activeRecipe) {
      return;
    }
    const recipeId = String(activeRecipe.id_resep);
    if (isLikeSubmitting && likeRequestRecipeId !== recipeId) {
      return;
    }
    if (!ensureOnline(detailScreen, detailFeedback)) {
      return;
    }

    const guestLikeKey = `anonymous-recipe-like-${recipeId}`;
    const previousGuestLike = localStorage.getItem(guestLikeKey);
    const token = localStorage.getItem("token");
    const wasLiked =
      token
        ? activeRecipe.sudah_like === true
        : previousGuestLike === null
          ? activeRecipe.sudah_like === true
          : previousGuestLike === "true";
    const isLiked = !wasLiked;
    const previousRecipe = {
      ...activeRecipe,
      sudah_like: wasLiked,
      jumlah_like: Math.max(0, Number(activeRecipe.jumlah_like) || 0),
    };
    const prevCount = previousRecipe.jumlah_like;
    const optimisticCount = isLiked ? prevCount + 1 : Math.max(0, prevCount - 1);

    activeRecipe = {
      ...previousRecipe,
      sudah_like: isLiked,
      jumlah_like: optimisticCount,
    };
    if (!token) {
      localStorage.setItem(guestLikeKey, String(isLiked));
    }
    updateRecipeLikeState(isLiked);
    updateRecipeCardLikeCount(activeRecipe);
    setDetailFeedback("");

    if (isLikeSubmitting) {
      queuedLikeTarget = isLiked;
      return;
    }

    isLikeSubmitting = true;
    likeRequestRecipeId = recipeId;
    let confirmedRecipe = previousRecipe;
    let confirmedGuestLike = previousGuestLike;
    let targetLikeState = isLiked;

    try {
      while (targetLikeState !== null) {
        const requestCount =
          targetLikeState === confirmedRecipe.sudah_like
            ? confirmedRecipe.jumlah_like
            : targetLikeState
              ? confirmedRecipe.jumlah_like + 1
              : Math.max(0, confirmedRecipe.jumlah_like - 1);
        const headers = {};
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }

        const response = await fetch(
          `${API_BASE_URL}/recipes/${recipeId}/like`,
          {
            method: targetLikeState ? "POST" : "DELETE",
            headers,
          },
        );
        const result = await response.json();

        if (!response.ok || result.status === "error") {
          throw new Error(result.message || "Aksi resep gagal.");
        }

        const confirmedLiked =
          typeof result.sudah_like === "boolean"
            ? result.sudah_like
            : targetLikeState;
        const hasServerCount =
          typeof result.jumlah_like === "number" ||
          (typeof result.jumlah_like === "string" &&
            result.jumlah_like.trim() !== "" &&
            Number.isFinite(Number(result.jumlah_like)));
        const confirmedCount = hasServerCount
          ? Math.max(0, Number(result.jumlah_like))
          : requestCount;

        confirmedRecipe = {
          ...confirmedRecipe,
          sudah_like: confirmedLiked,
          jumlah_like: confirmedCount,
        };
        if (!token) {
          confirmedGuestLike = String(confirmedLiked);
        }

        const nextTarget = queuedLikeTarget;
        queuedLikeTarget = null;
        if (nextTarget !== null && nextTarget !== confirmedLiked) {
          targetLikeState = nextTarget;
          const nextCount = nextTarget
            ? confirmedCount + 1
            : Math.max(0, confirmedCount - 1);
          if (!token) {
            localStorage.setItem(guestLikeKey, String(nextTarget));
          }
          if (String(activeRecipe?.id_resep) === recipeId) {
            activeRecipe = {
              ...confirmedRecipe,
              sudah_like: nextTarget,
              jumlah_like: nextCount,
            };
            updateRecipeLikeState(nextTarget);
            updateRecipeCardLikeCount(activeRecipe);
          } else {
            updateRecipeCardLikeCount(confirmedRecipe);
          }
          continue;
        }

        targetLikeState = null;
        if (String(activeRecipe?.id_resep) === recipeId) {
          activeRecipe = confirmedRecipe;
          updateRecipeLikeState(confirmedLiked);
        }
        if (!token) {
          localStorage.setItem(guestLikeKey, String(confirmedLiked));
        }
        updateRecipeCardLikeCount(confirmedRecipe);
      }
    } catch (error) {
      queuedLikeTarget = null;
      if (String(activeRecipe?.id_resep) === recipeId) {
        activeRecipe = confirmedRecipe;
        updateRecipeLikeState(confirmedRecipe.sudah_like === true);
      }
      if (!token) {
        if (confirmedGuestLike === null) {
          localStorage.removeItem(guestLikeKey);
        } else {
          localStorage.setItem(guestLikeKey, confirmedGuestLike);
        }
      }
      updateRecipeCardLikeCount(confirmedRecipe);
      if (String(activeRecipe?.id_resep) === recipeId) {
        setDetailFeedback(
          getStatusMessage(error, error.message || "Aksi resep gagal."),
        );
      }
    } finally {
      isLikeSubmitting = false;
      likeRequestRecipeId = null;
    }
  }

  let isBookmarkSubmitting = false;
  async function handleBookmarkAction() {
    if (!activeRecipe || isBookmarkSubmitting) {
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      window.dispatchEvent(new Event("recipe:saved-auth-required"));
      return;
    }
    if (!ensureOnline(detailScreen, detailFeedback)) {
      return;
    }

    isBookmarkSubmitting = true;
    const wasSaved = activeRecipe.sudah_simpan === true;
    const isSaved = !wasSaved;
    const previousRecipe = activeRecipe;
    activeRecipe = { ...activeRecipe, sudah_simpan: isSaved };
    updateRecipeBookmarkState(isSaved);
    bookmarkSuccessClose.hidden = true;
    bookmarkSuccessMessage.textContent = isSaved
      ? "Menyimpan resep..."
      : "Menghapus resep dari simpanan...";
    if (!bookmarkSuccessDialog.open) {
      bookmarkSuccessDialog.showModal();
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/recipes/${activeRecipe.id_resep}/bookmark`,
        {
          method: wasSaved ? "DELETE" : "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const result = await response.json();
      if (!response.ok || result.status === "error") {
        if (response.status === 401) {
          activeRecipe = previousRecipe;
          updateRecipeBookmarkState(wasSaved);
          if (bookmarkSuccessDialog.open) {
            bookmarkSuccessDialog.close();
          }
          localStorage.removeItem("token");
          window.dispatchEvent(new Event("recipe:saved-auth-required"));
          return;
        }
        throw new Error(result.message || "Aksi simpan resep gagal.");
      }

      activeRecipe = {
        ...activeRecipe,
        sudah_simpan:
          typeof result.sudah_simpan === "boolean"
            ? result.sudah_simpan
            : isSaved,
      };
      updateRecipeBookmarkState(activeRecipe.sudah_simpan);
      bookmarkSuccessMessage.textContent = activeRecipe.sudah_simpan
        ? "Resep berhasil disimpan"
        : "Resep dihapus dari daftar simpanan";
    } catch (error) {
      activeRecipe = previousRecipe;
      updateRecipeBookmarkState(wasSaved);
      bookmarkSuccessMessage.textContent = isSaved
        ? "Gagal menyimpan resep."
        : "Gagal menghapus resep dari simpanan.";
      if (!bookmarkSuccessDialog.open) {
        bookmarkSuccessDialog.showModal();
      }
      setDetailFeedback(error.message);
    } finally {
      isBookmarkSubmitting = false;
      bookmarkSuccessClose.hidden = false;
    }
  }

  async function copyIngredientList(button) {
    const listId = button.dataset.copyList;
    const isMissingList = listId === "detail-missing-list";

    if (isMissingList) {
      const now = Date.now();
      if (
        button.disabled ||
        isCopyingMissingList ||
        now - lastMissingListCopyAt < 1000
      ) {
        return;
      }

      isCopyingMissingList = true;
      lastMissingListCopyAt = now;
    }

    try {
      const list = listId ? document.getElementById(listId) : null;
      if (!(list instanceof HTMLUListElement)) {
        throw new Error("Daftar bahan untuk disalin tidak ditemukan.");
      }

      const text = [...list.querySelectorAll("li")]
        .filter((item) => !item.classList.contains("detail-list-empty"))
        .map((item) => item.textContent.trim())
        .filter(Boolean)
        .join("\n");
      if (!text) {
        setDetailFeedback("Tidak ada bahan untuk disalin.");
        return;
      }
      if (!navigator.clipboard?.writeText) {
        setDetailFeedback("Fitur salin tidak tersedia di browser ini.");
        return;
      }

      await navigator.clipboard.writeText(text);
      trackButtonClick("copy_ingredient_list", {
        list_id: listId || "",
        recipe_id: activeRecipe?.id_resep ?? null,
      });
      setDetailFeedback("");
      if (!copySuccessDialog.open) {
        copySuccessDialog.showModal();
      }
    } catch (error) {
      setDetailFeedback(`Daftar bahan tidak dapat disalin. ${error.message}`);
    } finally {
      if (isMissingList) {
        isCopyingMissingList = false;
      }
    }
  }

  async function loadRecipes(search, page = 1) {
    const requestId = ++latestRequestId;
    currentSearch = search;
    currentPage = page;
    recipeGrid.classList.toggle("is-most-liked", !search);
    emptyState.textContent = "Memuat resep...";
    emptyState.hidden = !networkStatus.hidden;
    recipeGrid.replaceChildren();
    recipeGrid.style.opacity = "0";
    pagination.replaceChildren();
    pagination.hidden = true;
    updateRecipeListScrollbar();

    try {
      const selectedFilters = filters.getSelectedFilters();
      const params = {};
      if (search) {
        params.q = search.query;
      }
      if (selectedFilters.length > 0) {
        params.filters = selectedFilters.join(",");
      }

      const endpoint = !search
        ? "most-liked"
        : search.type === "ingredients"
          ? "search-bahan"
          : "search-resep";
      const firstApiPage = (page - 1) * apiPagesPerDisplayPage + 1;
      const firstResult = await fetchRecipes(endpoint, {
        ...params,
        page: String(firstApiPage),
      });
      if (requestId !== latestRequestId) {
        return;
      }

      const nextTotalApiPages = Math.max(
        1,
        Number(firstResult.total_halaman) || 1,
      );
      const lastApiPage = Math.min(
        firstApiPage + apiPagesPerDisplayPage - 1,
        nextTotalApiPages,
      );
      const remainingPageResults = await Promise.allSettled(
        Array.from(
          { length: Math.max(0, lastApiPage - firstApiPage) },
          (_, index) =>
            fetchRecipes(endpoint, {
              ...params,
              page: String(firstApiPage + index + 1),
            }),
        ),
      );
      const remainingPages = remainingPageResults
        .filter((pageResult) => pageResult.status === "fulfilled")
        .map((pageResult) => pageResult.value);

      if (requestId !== latestRequestId) {
        return;
      }

      clearOfflineListStatus(networkStatus, emptyState);
      totalApiPages = nextTotalApiPages;
      const recipes = [firstResult, ...remainingPages].flatMap(
        (pageResult) => (Array.isArray(pageResult.data) ? pageResult.data : []),
      );
      const visibleRecipes = localStorage.getItem("token")
        ? recipes
        : recipes.map(applyAnonymousLikeState);
      if (!search && !localStorage.getItem("token")) {
        visibleRecipes.sort(
          (first, second) =>
            (Number(second.jumlah_like) || 0) - (Number(first.jumlah_like) || 0),
        );
      }

      const searchedIngredientCount =
        search?.type === "ingredients"
          ? getIngredients(search.query).length
          : undefined;
      recipeGrid.replaceChildren(
        ...visibleRecipes.map((recipe) =>
          createRecipeCard(recipe, {
            searchedIngredientCount,
          }),
        ),
      );
      requestAnimationFrame(() => {
        recipeGrid.style.opacity = "";
      });
      if (visibleRecipes.length === 0) {
        if (search?.type === "ingredients" && page === 1) {
          emptyState.hidden = true;
          showValidationDialog(
            "Kombinasi bahan yang anda masukkan tidak tersedia, mau coba kombinasi bahan lain?",
            { returnToMostLiked: true },
          );
        } else if (search?.type === "name" && page === 1) {
          emptyState.hidden = networkStatus.hidden;
          showValidationDialog(
            "Resep yang anda masukkan tidak tersedia, mau coba cari resep lain?",
            { returnToMostLiked: true },
          );
        }
      } else {
        emptyState.hidden = true;
      }

      renderPagination(
        pagination,
        page,
        Math.ceil(totalApiPages / apiPagesPerDisplayPage),
        (selectedPage) => {
          void loadRecipes(currentSearch, selectedPage);
        },
        search ? undefined : 5,
      );
    } catch (error) {
      if (requestId !== latestRequestId) {
        return;
      }

      if (
        search?.type === "ingredients" &&
        page === 1 &&
        error instanceof Error &&
        (error.message.includes("tidak dikenali") ||
          error.message.includes("adalah nama menu"))
      ) {
        emptyState.hidden = true;
        recipeGrid.style.opacity = "";
        updateRecipeListScrollbar();
        showValidationDialog(
          "Kombinasi bahan yang anda masukkan tidak tersedia, mau coba kombinasi bahan lain?",
          { returnToMostLiked: true },
        );
        return;
      }

      console.error("Data Resep tidak tersedia", error);
      showListErrorStatus(
        networkStatus,
        emptyState,
        error,
        "Data Resep tidak tersedia",
      );
      recipeGrid.style.opacity = "";
      updateRecipeListScrollbar();
    }
  }

  function isSearchingByBothMethods() {
    return Boolean(
      (mainIngredientInput.value.trim() || additionalIngredientsInput.value.trim()) &&
        recipeQueryInput.value.trim(),
    );
  }

  function showSearchMethodValidation() {
    if (!isSearchingByBothMethods()) {
      return false;
    }
    showValidationDialog(
      "Harap pilih salah satu metode pencarian (melalui input bahan atau pencarian resep langsung)",
    );
    return true;
  }

  let previousMainSeparatorCount = (
    mainIngredientInput.value.match(MAIN_INGREDIENT_SEPARATOR_PATTERN) || []
  ).length;
  mainIngredientInput.addEventListener("input", (event) => {
    const currentMainSeparatorCount = (
      mainIngredientInput.value.match(MAIN_INGREDIENT_SEPARATOR_PATTERN) || []
    ).length;
    updateIngredientCount();
    if (
      currentMainSeparatorCount > previousMainSeparatorCount &&
      !event.inputType?.startsWith("delete")
    ) {
      showValidationDialog(
        "Bahan utama hanya boleh diisi satu jenis bahan saja, masukkan bahan lainnya di kolom bahan tambahan",
      );
    }
    previousMainSeparatorCount = currentMainSeparatorCount;
    updateFilterButtonState();
  });

  additionalIngredientsInput.addEventListener("input", (event) => {
    updateIngredientCount();
    const isAtLimit = updateAdditionalIngredientLimit();
    if (isAtLimit && !event.inputType?.startsWith("delete")) {
      showValidationDialog(MAX_ADDITIONAL_INGREDIENTS_MESSAGE);
    }
    updateFilterButtonState();
  });

  updateIngredientCount();
  updateAdditionalIngredientLimit();

  recipeQueryInput.addEventListener("input", () => {
    updateFilterButtonState();
    const hasSeparator = /[,;\n]/.test(recipeQueryInput.value);

    if (!hasSeparator) {
      hasShownMultiRecipeWarning = false;
      return;
    }

    if (!hasShownMultiRecipeWarning && !validationDialog.open) {
      hasShownMultiRecipeWarning = true;
      showValidationDialog("Masukkan hanya 1 nama resep");
    }
  });

  recipeSearchForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (showSearchMethodValidation()) {
      return;
    }

    const recipeName = recipeQueryInput.value.trim();
    if (!recipeName) {
      showValidationDialog("Harap masukkan nama resep yang ingin dicari");
      recipeQueryInput.focus();
      return;
    }

    if (/[,;\n]/.test(recipeName) || getIngredients(recipeName).length > 1) {
      showValidationDialog("Masukkan hanya 1 nama resep");
      return;
    }

    trackButtonClick("search_recipe_name_submit", {
      query: recipeName,
    });
    filters.reset();
    submittedSearchValues = getCurrentSearchValues();
    updateFilterButtonState();
    void loadRecipes({ type: "name", query: recipeName });
  });

  ingredientSearchForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (validateAdditionalIngredientLimit()) {
      return;
    }

    const mainVal = mainIngredientInput.value;
    if (/[,.;\n]/.test(mainVal)) {
      showValidationDialog(
        "Bahan utama hanya boleh diisi satu jenis bahan saja, masukkan bahan lainnya di kolom bahan tambahan",
      );
      return;
    }

    const mainIngredients = getIngredients(mainVal);
    if (mainIngredients.length > 1) {
      showValidationDialog(
        "Bahan utama hanya boleh diisi satu jenis bahan saja, masukkan bahan lainnya di kolom bahan tambahan",
      );
      return;
    }

    const additionalValue = additionalIngredientsInput.value;
    if (/^\s*[,;\n]/.test(additionalValue)) {
      showValidationDialog(
        "Format penulisan bahan tambahan tidak valid (tidak boleh diawali koma)",
      );
      return;
    }

    if (showSearchMethodValidation()) {
      return;
    }

    const additionalIngredients = getIngredients(additionalIngredientsInput.value);

    if (additionalIngredients.length > 0 && mainIngredients.length === 0) {
      showValidationDialog(
        "Harap isi bahan utama terlebih dahulu sebelum memasukkan bahan tambahan",
      );
      return;
    }

    if (mainIngredients.length === 0) {
      showValidationDialog("Harap masukkan minimal bahan utama untuk mencari resep");
      return;
    }

    const ingredients = [...mainIngredients, ...additionalIngredients];
    trackButtonClick("search_ingredients_submit", {
      main: mainIngredients[0] || "",
      additional_count: additionalIngredients.length,
    });
    filters.reset();
    submittedSearchValues = getCurrentSearchValues();
    updateFilterButtonState();
    void loadRecipes({ type: "ingredients", query: ingredients.join(",") });
  });

  recipeGrid.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const card = event.target.closest(".recipe-card");
    if (card instanceof HTMLElement) {
      void openRecipeDetail(card);
    }
  });

  recipeGrid.addEventListener("keydown", (event) => {
    if (
      !(event.target instanceof HTMLElement) ||
      !event.target.matches(".recipe-card") ||
      (event.key !== "Enter" && event.key !== " ")
    ) {
      return;
    }
    event.preventDefault();
    void openRecipeDetail(event.target);
  });

  detailStepsButton.addEventListener("click", () => {
    trackButtonClick("open_recipe_steps", {
      recipe_id: activeRecipe?.id_resep ?? null,
    });
  });

  detailBackButton.addEventListener("click", closeRecipeDetail);
  detailLikeButton.addEventListener("click", () => {
    void handleLikeAction();
  });
  stepsLikeButton.addEventListener("click", () => {
    void handleLikeAction();
  });
  detailBookmarkButton.addEventListener("click", () => {
    void handleBookmarkAction();
  });

  detailScreen.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const copyButton = event.target.closest("[data-copy-list]");
    if (copyButton instanceof HTMLButtonElement) {
      void copyIngredientList(copyButton);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      !detailScreen.hidden &&
      !copySuccessDialog.open &&
      !bookmarkUnavailableDialog.open &&
      !bookmarkSuccessDialog.open
    ) {
      closeRecipeDetail();
    }
  });

  desktopRecipeMedia.addEventListener("change", () => {
    const nextPagesPerDisplayPage = desktopRecipeMedia.matches
      ? DESKTOP_API_PAGES_PER_DISPLAY_PAGE
      : MOBILE_API_PAGES_PER_DISPLAY_PAGE;
    if (nextPagesPerDisplayPage === apiPagesPerDisplayPage) {
      return;
    }

    apiPagesPerDisplayPage = nextPagesPerDisplayPage;
    currentPage = Math.min(
      currentPage,
      Math.max(1, Math.ceil(totalApiPages / apiPagesPerDisplayPage)),
    );
    if (!isSavedViewActive) {
      void loadRecipes(currentSearch, currentPage);
    }
  });

  updateFilterButtonState();
  syncRecipeOfflineStatus();
  if (!initialViewState.recipe && !initialViewState.view) {
    loadDeferredImages(searchPanel);
    void loadRecipes(null);
  }

  return {
    /**
- Pulihkan layar detail / langkah / mode memasak dari URL setelah refresh.
- Dipanggil main.js paling akhir agar halaman simpan atau profil tidak
- menimpa detail resep yang dipulihkan.
     */
    restoreFromUrl() {
      const state = readViewState();
      const clearRestoringRoute = () => {
        document.documentElement.classList.remove(
          "is-restoring-recipe-route",
          "is-restoring-recipe",
          "is-restoring-steps",
          "is-restoring-cooking",
          "is-restoring-saved",
          "is-restoring-profile",
        );
      };
      if (!state.recipe) {
        clearRestoringRoute();
        return Promise.resolve();
      }

      if (state.view === "saved" && localStorage.getItem("token")) {
        isSavedViewActive = true;
        const savedScreen = document.querySelector("#view-saved");
        if (savedScreen instanceof HTMLElement) {
          savedScreen.hidden = true;
        }
      }

      const recipeCard = document.createElement("article");
      recipeCard.dataset.recipeId = state.recipe;
      return openRecipeDetail(recipeCard, {
        restore: { screen: state.screen, step: state.step },
      }).finally(clearRestoringRoute);
    },
  };
}