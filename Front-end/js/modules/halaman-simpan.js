import { createRecipeCard, renderPagination } from "./recipe-view.js";
import {
  pushViewState,
  readViewState,
  updateViewState,
} from "./view-state.js";
import {
  API_BASE_URL,
} from "./api.js";
import {
  getStatusMessage,
  NETWORK_CONNECTION_ERROR_MESSAGE,
  onNetworkAvailabilityChange,
} from "./status.js?v=20261205-1";
import { loadDeferredImages } from "./input.js?v=20261206-1";

const MOBILE_ITEMS_PER_PAGE = 6;
const DESKTOP_ITEMS_PER_PAGE = 24;

export function initHalamanSimpan() {
  const appShell = document.querySelector(".app-shell");
  const searchPanel = document.querySelector(".search-panel");
  const sectionLabel = document.querySelector(".section-label");
  const recipeContent = document.querySelector(".recipe-content");
  const savedScreen = document.querySelector("#view-saved");
  const searchForm = document.querySelector("#saved-search-form");
  const searchInput = document.querySelector("#saved-search-input");
  const recipeGrid = document.querySelector("#saved-recipe-grid");
  const emptyState = document.querySelector("#saved-empty-state");
  const paginationContainer = document.querySelector("#saved-pagination");
  const noResultsDialog = document.querySelector("#validation-dialog");
  const noResultsMessage = document.querySelector("#validation-message");

  if (
    !(appShell instanceof HTMLElement) ||
    !(searchPanel instanceof HTMLElement) ||
    !(sectionLabel instanceof HTMLElement) ||
    !(recipeContent instanceof HTMLElement) ||
    !(savedScreen instanceof HTMLElement) ||
    !(searchForm instanceof HTMLFormElement) ||
    !(searchInput instanceof HTMLInputElement) ||
    !(recipeGrid instanceof HTMLElement) ||
    !(emptyState instanceof HTMLElement) ||
    !(paginationContainer instanceof HTMLElement) ||
    !(noResultsDialog instanceof HTMLDialogElement) ||
    !(noResultsMessage instanceof HTMLElement)
  ) {
    throw new Error("Elemen halaman resep tersimpan tidak ditemukan.");
  }

  const homeTitle = sectionLabel.textContent;
  const desktopRecipeMedia = window.matchMedia("(min-width: 768px)");
  let itemsPerPage = desktopRecipeMedia.matches
    ? DESKTOP_ITEMS_PER_PAGE
    : MOBILE_ITEMS_PER_PAGE;
  let savedRecipes = [];
  let currentPage = 1;
  let currentSearchQuery = "";
  let latestRequestId = 0;
  let renderTimer = 0;

  function setSavedView(isOpen) {
    const profileView = document.querySelector("#view-profile");

    document.documentElement.classList.remove("is-restoring-saved");
    appShell.classList.toggle("is-saved-view", isOpen);
    savedScreen.hidden = !isOpen;
    searchPanel.hidden = false;
    if (isOpen) {
      loadDeferredImages(searchPanel);
    }
    recipeContent.hidden = isOpen;

    // Sembunyikan Tampilan Profil jika Halaman Simpan dibuka
    if (profileView && isOpen) {
      profileView.hidden = true;
      appShell.classList.remove("is-profile-view");
    }

    sectionLabel.textContent = isOpen ? "SIMPAN RESEP" : homeTitle;
  }

  function getFilteredRecipes() {
    return savedRecipes.filter((recipe) =>
      String(recipe.nama_resep || "")
        .toLocaleLowerCase("id")
        .includes(currentSearchQuery),
    );
  }

  async function fetchBookmarkPage(page, token) {
    const url = new URL(`${API_BASE_URL}/users/me/bookmarks`);
    url.searchParams.set("page", String(page));
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const result = await response.json();

    if (!response.ok || result.status === "error") {
      const error = new Error(result.message || "Gagal memuat resep tersimpan.");
      error.status = response.status;
      throw error;
    }

    const pageData = result.data;

    if (Array.isArray(pageData)) {
      return { data: pageData, total_halaman: 1 };
    }

    if (pageData && Array.isArray(pageData.data)) {
      return pageData;
    }

    throw new Error("Format daftar resep tersimpan dari server tidak valid.");
  }

  async function loadSavedRecipes() {
    const requestId = ++latestRequestId;
    const token = localStorage.getItem("token");
    if (!token) {
      savedRecipes = [];
      recipeGrid.replaceChildren();
      paginationContainer.replaceChildren();
      paginationContainer.hidden = true;
      emptyState.textContent =
        "Login belum tersedia. Resep tersimpan akan tampil setelah Anda masuk.";
      emptyState.hidden = false;
      return;
    }

    emptyState.textContent = "Memuat halaman resep tersimpan...";
    emptyState.hidden = false;
    recipeGrid.replaceChildren();
    paginationContainer.hidden = true;

    try {
      const firstPage = await fetchBookmarkPage(1, token);
      const totalPages = Math.max(1, Number(firstPage.total_halaman) || 1);
      const recipes = [...firstPage.data];

      for (let page = 2; page <= totalPages; page += 1) {
        const pageData = await fetchBookmarkPage(page, token);
        recipes.push(...pageData.data);
      }

      if (requestId !== latestRequestId) {
        return;
      }

      savedRecipes = recipes;
      currentPage = 1;
      renderCurrentPage();
    } catch (error) {
      if (requestId !== latestRequestId) {
        return;
      }
      if (error.status === 401) {
        localStorage.removeItem("token");
        updateViewState({ view: null });
        savedRecipes = [];
        recipeGrid.replaceChildren();
        paginationContainer.replaceChildren();
        paginationContainer.hidden = true;
        emptyState.hidden = true;
        window.dispatchEvent(new Event("recipe:saved-auth-required"));
        return;
      }
      console.error("Gagal memuat resep tersimpan:", error);
      emptyState.textContent = getStatusMessage(
        error,
        error.message || "Data resep tersimpan tidak tersedia",
      );
      emptyState.hidden = false;
      recipeGrid.replaceChildren();
    }
  }

  function renderCurrentPage(animate = false) {
    const filteredRecipes = getFilteredRecipes();
    const totalPages = Math.ceil(filteredRecipes.length / itemsPerPage);
    const render = () => {
      recipeGrid.replaceChildren();

      if (filteredRecipes.length === 0) {
        emptyState.textContent = "Belum ada resep yang disimpan.";
        emptyState.hidden = Boolean(currentSearchQuery);
        paginationContainer.replaceChildren();
        paginationContainer.hidden = true;
        return;
      }

      emptyState.hidden = true;
      const startIndex = (currentPage - 1) * itemsPerPage;
      const pageRecipes = filteredRecipes.slice(
        startIndex,
        startIndex + itemsPerPage,
      );

      for (const recipe of pageRecipes) {
        const card = createRecipeCard(recipe);
        card.addEventListener("click", () => {
          window.dispatchEvent(
            new CustomEvent("recipe:open-detail-from-saved", {
              detail: {
                id: recipe.id_resep,
                title: recipe.nama_resep,
              },
            }),
          );
        });
        card.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            window.dispatchEvent(
              new CustomEvent("recipe:open-detail-from-saved", {
                detail: {
                  id: recipe.id_resep,
                  title: recipe.nama_resep,
                },
              }),
            );
          }
        });
        recipeGrid.append(card);
      }

      renderPagination(
        paginationContainer,
        currentPage,
        totalPages,
        (page) => {
          currentPage = page;
          renderCurrentPage(true);
          window.scrollTo({ top: 0, behavior: "smooth" });
        },
        undefined,
        true,
      );
    };

    window.clearTimeout(renderTimer);
    if (!animate || recipeGrid.childElementCount === 0) {
      render();
      return;
    }

    recipeGrid.style.opacity = "0";
    renderTimer = window.setTimeout(() => {
      render();
      requestAnimationFrame(() => {
        recipeGrid.style.opacity = "";
      });
    }, 120);
  }

  searchInput.addEventListener("input", () => {
    if (searchInput.value.trim() || !currentSearchQuery) {
      return;
    }

    currentSearchQuery = "";
    currentPage = 1;
    renderCurrentPage(true);
  });
  desktopRecipeMedia.addEventListener("change", (event) => {
    const nextItemsPerPage = event.matches
      ? DESKTOP_ITEMS_PER_PAGE
      : MOBILE_ITEMS_PER_PAGE;
    if (nextItemsPerPage === itemsPerPage) {
      return;
    }

    const firstRecipeIndex = (currentPage - 1) * itemsPerPage;
    itemsPerPage = nextItemsPerPage;
    currentPage = Math.floor(firstRecipeIndex / itemsPerPage) + 1;
    renderCurrentPage();
  });
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const searchQuery = searchInput.value.trim().toLocaleLowerCase("id");
    if (!searchQuery) {
      noResultsMessage.textContent =
        "Harap masukkan nama resep yang ingin dicari";
      if (!noResultsDialog.open) {
        noResultsDialog.showModal();
      }
      return;
    }

    currentSearchQuery = searchQuery;
    currentPage = 1;
    renderCurrentPage();

    if (getFilteredRecipes().length > 0) {
      return;
    }

    noResultsMessage.textContent = "Resep tidak ditemukan.";
    if (!noResultsDialog.open) {
      noResultsDialog.showModal();
    }
  });

  window.addEventListener("recipe:navigate-saved", () => {
    // 1. Cek ketersediaan token terlebih dahulu sebelum mengubah view UI
    if (!localStorage.getItem("token")) {
      savedRecipes = [];
      recipeGrid.replaceChildren();
      paginationContainer.replaceChildren();
      paginationContainer.hidden = true;
      emptyState.hidden = true;

      window.dispatchEvent(new Event("recipe:saved-auth-required"));
      return;
    }

    // 2. Jika user terautentikasi, tampilkan view halaman simpan
    setSavedView(true);
    pushViewState({ view: "saved", recipe: null });
    searchInput.value = "";
    currentSearchQuery = "";
    currentPage = 1;

    void loadSavedRecipes();
  });

  window.addEventListener("recipe:navigate-home", () => {
    updateViewState({ view: null });
    setSavedView(false);
  });
  window.addEventListener("recipe:saved-refresh", () => {
    if (!savedScreen.hidden) {
      void loadSavedRecipes();
    }
  });
  onNetworkAvailabilityChange((online) => {
    if (online && !savedScreen.hidden) {
      void loadSavedRecipes();
    } else if (!online && !savedScreen.hidden) {
      emptyState.textContent = NETWORK_CONNECTION_ERROR_MESSAGE;
      emptyState.hidden = false;
    }
  });

  // Pulihkan halaman simpan setelah refresh (?view=saved). Jika ada ?recipe=, detail
  // yang membukanya ditumpuk di atas oleh input.js (restoreFromUrl).
  if (readViewState().view === "saved") {
    if (!localStorage.getItem("token")) {
      updateViewState({ view: null });
      setSavedView(false);
    } else {
      setSavedView(true);
      window.dispatchEvent(new Event("recipe:saved-view-restored"));
      void loadSavedRecipes();
    }
  }

}