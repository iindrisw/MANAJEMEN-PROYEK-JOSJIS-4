import { API_BASE_URL } from "./api.js";

export function trackEvent(action, metadata = {}) {
  if (!action) return;

  const token = localStorage.getItem("token");
  const headers = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  fetch(`${API_BASE_URL}/analytics/event`, {
    method: "POST",
    keepalive: true,
    headers,
    body: JSON.stringify({
      action: String(action),
      metadata: metadata && typeof metadata === "object" ? metadata : {},
    }),
  }).catch(() => {});
}

export function trackButtonClick(buttonName, extra = {}) {
  trackEvent("BUTTON_CLICK", {
    button: buttonName,
    ...extra,
  });
}