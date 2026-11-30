export const NETWORK_CONNECTION_ERROR_MESSAGE =
  "Tidak ada koneksi internet. Coba lagi saat terhubung";

export function isNetworkConnectionError(error) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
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
  if (navigator.onLine) {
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
  onHomeOnline,
  getActiveRecipe,
  getActiveRecipeCard,
  onRetryDetail,
}) {
  assertStatusElements(detailScreen, detailFeedback);
  assertStatusElements(networkStatus, emptyState);
  if (
    typeof isHomeListVisible !== "function" ||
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
    } else if (!detailScreen.hidden) {
      detailScreen.classList.remove("is-loading");
      detailScreen.removeAttribute("aria-busy");
      showOfflineStatus(detailScreen, detailFeedback);
    }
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

  window.addEventListener("offline", handleOffline);
  window.addEventListener("online", handleOnline);

  return function syncRecipeOfflineStatus() {
    if (isHomeListVisible() && !navigator.onLine) {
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

  messageElement.textContent = NETWORK_CONNECTION_ERROR_MESSAGE;
  const setOffline = (offline = !navigator.onLine) => {
    document.body.classList.toggle("is-offline", offline);
    messageElement.hidden = !offline;
  };

  setOffline();
  window.addEventListener("offline", () => setOffline(true));
  window.addEventListener("online", () => setOffline(false));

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
