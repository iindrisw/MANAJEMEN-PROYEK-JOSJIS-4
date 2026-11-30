export function bindOfflinePage(messageElement) {
  if (!(messageElement instanceof HTMLElement)) {
    throw new Error("Elemen pesan offline tidak ditemukan.");
  }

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
