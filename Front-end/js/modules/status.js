import { API_BASE_URL } from "./api.js";

export const NETWORK_CONNECTION_ERROR_MESSAGE =
  "Tidak ada koneksi internet. Coba lagi saat terhubung";

const NETWORK_CHECK_INTERVAL_MS = 2000;
const NETWORK_CHECK_TIMEOUT_MS = 4000;
const networkAvailabilityListeners = new Set();
let networkAvailable = navigator.onLine;
let networkMonitorStarted = false;
let networkCheckInProgress = false;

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
    setNetworkAvailability(response.ok);
  } catch {
    setNetworkAvailability(false);
  } finally {
    window.clearTimeout(timeout);
    networkCheckInProgress = false;
  }
}

function startNetworkMonitor() {
  if (networkMonitorStarted) {
    return;
  }
  networkMonitorStarted = true;

  window.addEventListener("offline", () => setNetworkAvailability(false));
  window.addEventListener("online", () => {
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
  networkStatus.textContent = NETWORK_CONNECTION_ERROR_MESSAGE;
  networkStatus.hidden = false;
  emptyState.hidden = true;
}

export function clearOfflineListStatus(networkStatus, emptyState) {
  assertStatusElements(networkStatus, emptyState);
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
  isHomeListVisible,
  onGoHomeOffline,
  onHomeOnline,
  getActiveRecipe,
  getActiveRecipeCard,
  onRetryDetail,
}) {
  assertStatusElements(detailScreen, detailFeedback);
  assertStatusElements(networkStatus, emptyState);
  if (
    typeof isHomeListVisible !== "function" ||
    typeof onGoHomeOffline !== "function" ||
    typeof onHomeOnline !== "function" ||
    typeof getActiveRecipe !== "function" ||
    typeof getActiveRecipeCard !== "function" ||
    typeof onRetryDetail !== "function"
  ) {
    throw new Error("Handler koneksi resep tidak valid.");
  }

  function handleOffline() {
    if (isHomeListVisible()) {
      showOfflineListStatus(networkStatus, emptyState);
      return;
    }

    onGoHomeOffline();
  }

  function handleOnline() {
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

  bindOfflineButtons();
  messageElement.textContent = NETWORK_CONNECTION_ERROR_MESSAGE;
  const setOffline = (offline = !isNetworkAvailable()) => {
    document.body.classList.toggle("is-offline", offline);
    messageElement.hidden = !offline;
  };

  setOffline();
  onNetworkAvailabilityChange((online) => setOffline(!online));

  return setOffline;
}

export function bindOfflineButtons() {
  const previousDisabledStates = new WeakMap();
  const previousInertStates = new WeakMap();
  const previousAriaDisabledStates = new WeakMap();
  const buttonSelector =
    "button, input[type='button'], input[type='submit'], input[type='reset'], [role='button'], .google-button-container";

  function updateButtons(offline) {
    document.querySelectorAll(buttonSelector).forEach((button) => {
      if (!(button instanceof HTMLElement)) {
        return;
      }

      const isNativeButton =
        button instanceof HTMLButtonElement || button instanceof HTMLInputElement;
      if (offline) {
        if (isNativeButton) {
          if (!previousDisabledStates.has(button)) {
            previousDisabledStates.set(button, button.disabled);
          } else if (!button.disabled) {
            previousDisabledStates.set(button, false);
          }
          button.disabled = true;
        } else {
          if (!previousAriaDisabledStates.has(button)) {
            previousAriaDisabledStates.set(
              button,
              button.getAttribute("aria-disabled"),
            );
          }
          button.setAttribute("aria-disabled", "true");
        }

        if (!previousInertStates.has(button)) {
          previousInertStates.set(button, button.inert);
        }
        button.inert = true;
      } else {
        if (previousDisabledStates.has(button)) {
          button.disabled = previousDisabledStates.get(button);
          previousDisabledStates.delete(button);
        }
        if (previousInertStates.has(button)) {
          button.inert = previousInertStates.get(button);
          previousInertStates.delete(button);
        }
        if (previousAriaDisabledStates.has(button)) {
          const previousAriaDisabled =
            previousAriaDisabledStates.get(button);
          if (previousAriaDisabled === null) {
            button.removeAttribute("aria-disabled");
          } else {
            button.setAttribute("aria-disabled", previousAriaDisabled);
          }
          previousAriaDisabledStates.delete(button);
        }
      }
    });
  }

  updateButtons(!isNetworkAvailable());
  onNetworkAvailabilityChange((online) => updateButtons(!online));

  const observer = new MutationObserver(() => {
    if (!isNetworkAvailable()) {
      updateButtons(true);
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled", "role"],
  });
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
