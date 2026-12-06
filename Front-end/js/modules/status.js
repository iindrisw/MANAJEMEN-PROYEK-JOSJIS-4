import { API_BASE_URL } from "./api.js";

export const NETWORK_CONNECTION_ERROR_MESSAGE =
  "Tidak ada koneksi internet. Coba lagi saat terhubung.";

const NETWORK_CHECK_INTERVAL_MS = 2000;
const NETWORK_CHECK_TIMEOUT_MS = 4000;
const networkAvailabilityListeners = new Set();
let networkAvailable = navigator.onLine;
let networkMonitorStarted = false;
let networkCheckInProgress = false;
let networkStateVersion = 0;

function setNetworkAvailability(isAvailable) {
  if (networkAvailable === isAvailable) {
    return;
  }
  networkAvailable = isAvailable;
  networkAvailabilityListeners.forEach((listener) => listener(isAvailable));
}

async function checkNetworkAvailability() {
  if (!navigator.onLine) {
    setNetworkAvailability(false);
    return;
  }
  if (networkCheckInProgress) {
    return;
  }

  networkCheckInProgress = true;
  const checkVersion = networkStateVersion;
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    NETWORK_CHECK_TIMEOUT_MS,
  );

  try {
    const response = await fetch(`${API_BASE_URL}/health`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (checkVersion !== networkStateVersion) {
      return;
    }
    setNetworkAvailability(navigator.onLine && response.ok);
  } catch {
    if (checkVersion === networkStateVersion) {
      setNetworkAvailability(false);
    }
  } finally {
    window.clearTimeout(timeout);
    networkCheckInProgress = false;
    if (checkVersion !== networkStateVersion && navigator.onLine) {
      void checkNetworkAvailability();
    }
  }
}

function startNetworkMonitor() {
  if (networkMonitorStarted) {
    return;
  }
  networkMonitorStarted = true;

  window.addEventListener("offline", () => {
    networkStateVersion += 1;
    setNetworkAvailability(false);
  });
  window.addEventListener("online", () => {
    networkStateVersion += 1;
    setNetworkAvailability(true);
    void checkNetworkAvailability();
  });
  window.setInterval(() => {
    void checkNetworkAvailability();
  }, NETWORK_CHECK_INTERVAL_MS);
  void checkNetworkAvailability();
}

export function isNetworkAvailable() {
  return networkAvailable;
}

export function onNetworkAvailabilityChange(listener) {
  if (typeof listener !== "function") {
    throw new Error("Handler status koneksi tidak valid.");
  }
  networkAvailabilityListeners.add(listener);
  startNetworkMonitor();
  return () => networkAvailabilityListeners.delete(listener);
}

export function isNetworkConnectionError(error) {
  if (!isNetworkAvailable()) {
    return true;
  }
  if (error instanceof TypeError) {
    return true;
  }
  const message = String(error?.message || "").toLocaleLowerCase("id");
  return (
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network error") ||
    message.includes("load failed") ||
    message.includes("connection") ||
    message.includes("internet_disconnected")
  );
}

export function getStatusMessage(error, fallbackMessage) {
  return isNetworkConnectionError(error)
    ? NETWORK_CONNECTION_ERROR_MESSAGE
    : fallbackMessage;
}

export function setOfflineFromError(error, setOffline) {
  if (!isNetworkConnectionError(error)) {
    return false;
  }
  if (typeof setOffline !== "function") {
    throw new Error("Handler status offline tidak valid.");
  }
  setNetworkAvailability(false);
  setOffline(true);
  return true;
}

function assertStatusElements(containerElement, messageElement) {
  if (
    !(containerElement instanceof HTMLElement) ||
    !(messageElement instanceof HTMLElement)
  ) {
    throw new Error("Elemen status tidak ditemukan.");
  }
}

export function showOfflineStatus(containerElement, messageElement) {
  assertStatusElements(containerElement, messageElement);
  containerElement.classList.add("is-offline", "is-unavailable");
  messageElement.textContent = NETWORK_CONNECTION_ERROR_MESSAGE;
  messageElement.hidden = false;
}

export function showUnavailableStatus(
  containerElement,
  messageElement,
  error,
  fallbackMessage,
) {
  assertStatusElements(containerElement, messageElement);
  const offline = isNetworkConnectionError(error);
  if (offline) {
    setNetworkAvailability(false);
  }

  containerElement.classList.add("is-unavailable");
  containerElement.classList.toggle("is-offline", offline);
  messageElement.textContent = offline
    ? NETWORK_CONNECTION_ERROR_MESSAGE
    : fallbackMessage;
  messageElement.hidden = false;
}

export function clearUnavailableStatus(containerElement, messageElement) {
  assertStatusElements(containerElement, messageElement);
  containerElement.classList.remove("is-offline", "is-unavailable");
  messageElement.textContent = "";
  messageElement.hidden = true;
}

export function ensureOnline(containerElement, messageElement) {
  assertStatusElements(containerElement, messageElement);
  if (isNetworkAvailable()) {
    return true;
  }
  showOfflineStatus(containerElement, messageElement);
  return false;
}

export function showOfflineListStatus(networkStatus, emptyState) {
  assertStatusElements(networkStatus, emptyState);
  const recipeContent = networkStatus.closest(".recipe-content");
  if (!(recipeContent instanceof HTMLElement)) {
    throw new Error("");
  }
  recipeContent.classList.add("is-offline");
  networkStatus.textContent = NETWORK_CONNECTION_ERROR_MESSAGE;
  networkStatus.hidden = false;
  emptyState.hidden = true;
}

export function clearOfflineListStatus(networkStatus, emptyState) {
  assertStatusElements(networkStatus, emptyState);
  const recipeContent = networkStatus.closest(".recipe-content");
  if (!(recipeContent instanceof HTMLElement)) {
    throw new Error("Data resep tidak ditemukan.");
  }
  recipeContent.classList.remove("is-offline");
  networkStatus.textContent = "";
  networkStatus.hidden = true;
  emptyState.hidden = true;
}

export function showListErrorStatus(
  networkStatus,
  emptyState,
  error,
  fallbackMessage,
) {
  if (isNetworkConnectionError(error)) {
    setNetworkAvailability(false);
    showOfflineListStatus(networkStatus, emptyState);
    return true;
  }

  clearOfflineListStatus(networkStatus, emptyState);
  emptyState.textContent = fallbackMessage;
  emptyState.hidden = false;
  return false;
}

export function bindRecipeOfflineStatus({
  detailScreen,
  detailFeedback,
  networkStatus,
  emptyState,
  stepsScreen,
  stepsFeedback,
  cookingScreen,
  cookingFeedback,
  isHomeListVisible,
  onHomeOnline,
  getActiveRecipe,
  getActiveRecipeCard,
  onRetryDetail,
}) {
  assertStatusElements(detailScreen, detailFeedback);
  assertStatusElements(networkStatus, emptyState);
  assertStatusElements(stepsScreen, stepsFeedback);
  assertStatusElements(cookingScreen, cookingFeedback);
  if (
    typeof isHomeListVisible !== "function" ||
    typeof onHomeOnline !== "function" ||
    typeof getActiveRecipe !== "function" ||
    typeof getActiveRecipeCard !== "function" ||
    typeof onRetryDetail !== "function"
  ) {
    throw new Error("Tidak ada koneksi internet. Coba lagi saat terhubung.");
  }

  let subviewStatus = null;

  function showSubviewOfflineStatus(containerElement, messageElement) {
    if (subviewStatus) {
      return;
    }
    subviewStatus = {
      containerElement,
      messageElement,
      message: messageElement.textContent,
      hidden: messageElement.hidden,
    };
    containerElement.classList.add("is-offline");
    messageElement.textContent = NETWORK_CONNECTION_ERROR_MESSAGE;
    messageElement.hidden = false;
  }

  function clearSubviewOfflineStatus() {
    if (!subviewStatus) {
      return;
    }
    subviewStatus.containerElement.classList.remove("is-offline");
    subviewStatus.messageElement.textContent = subviewStatus.message;
    subviewStatus.messageElement.hidden = subviewStatus.hidden;
    subviewStatus = null;
  }

  function handleOffline() {
    if (isHomeListVisible()) {
      showOfflineListStatus(networkStatus, emptyState);
      return;
    }

    if (!stepsScreen.hidden) {
      showSubviewOfflineStatus(stepsScreen, stepsFeedback);
      return;
    }

    if (!cookingScreen.hidden) {
      showSubviewOfflineStatus(cookingScreen, cookingFeedback);
      return;
    }

    if (!detailScreen.hidden) {
      showOfflineStatus(detailScreen, detailFeedback);
    }
  }

  function handleOnline() {
    clearSubviewOfflineStatus();
    clearOfflineListStatus(networkStatus, emptyState);
    if (isHomeListVisible()) {
      onHomeOnline();
      return;
    }
    if (
      detailScreen.hidden ||
      !detailScreen.classList.contains("is-unavailable")
    ) {
      return;
    }

    if (getActiveRecipe()) {
      clearUnavailableStatus(detailScreen, detailFeedback);
      return;
    }
    const activeRecipeCard = getActiveRecipeCard();
    if (activeRecipeCard) {
      onRetryDetail(activeRecipeCard);
    }
  }

  onNetworkAvailabilityChange((online) => {
    if (online) {
      handleOnline();
    } else {
      handleOffline();
    }
  });

  return function syncRecipeOfflineStatus() {
    if (isHomeListVisible() && !isNetworkAvailable()) {
      showOfflineListStatus(networkStatus, emptyState);
    } else {
      clearOfflineListStatus(networkStatus, emptyState);
    }
  };
}

export function bindOfflinePage(messageElement) {
  if (!(messageElement instanceof HTMLElement)) {
    throw new Error("Elemen pesan offline tidak ditemukan.");
  }

  const backLink = document.querySelector(".auth-back, .forgot-back");
  if (backLink instanceof HTMLAnchorElement) {
    backLink.addEventListener("click", (event) => {
      if (document.body.classList.contains("is-offline")) {
        event.preventDefault();
      }
    });
  }

  messageElement.textContent = NETWORK_CONNECTION_ERROR_MESSAGE;
  const setOffline = (offline = !isNetworkAvailable()) => {
    document.body.classList.toggle("is-offline", offline);
    messageElement.hidden = !offline;
    if (backLink instanceof HTMLAnchorElement) {
      backLink.setAttribute("aria-disabled", String(offline));
      backLink.tabIndex = offline ? -1 : 0;
    }
  };

  setOffline();
  onNetworkAvailabilityChange((online) => setOffline(!online));

  return setOffline;
}

export function showGoogleAuthError(message) {
  const notification = document.querySelector("#google-auth-error");
  const notificationMessage = notification?.querySelector("p");
  if (
    !(notification instanceof HTMLElement) ||
    !(notificationMessage instanceof HTMLParagraphElement)
  ) {
    console.error("Notifikasi gagal Google tidak ditemukan.");
    return;
  }

  notificationMessage.textContent = message;
  notification.hidden = false;
}
