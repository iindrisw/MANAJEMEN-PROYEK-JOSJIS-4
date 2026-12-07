import { initInput } from "./modules/input.js?v=20261207-4";
import { initVoice } from "./modules/voice.js";
import { initHalamanSimpan } from "./modules/halaman-simpan.js?v=20261205-2";
import { initHumberger } from "./hamburger.js?v=20261205-1";
import { initProfile } from "./modules/profil.js?v=20261206-1";
import { initUbahKataSandi } from "./modules/ubah-katasandi.js?v=20261205-2";
import { readViewState } from "./modules/view-state.js";
import {
  API_BASE_URL,
  GOOGLE_AUTH_HANDOFF_KEY,
} from "./modules/api.js";
import {
  isNetworkAvailable,
  onNetworkAvailabilityChange,
} from "./modules/status.js?v=20261205-1";

const appShell = document.querySelector(".app-shell");
if (!(appShell instanceof HTMLElement)) {
  throw new Error("Elemen aplikasi tidak ditemukan.");
}

async function completeGoogleAuthHandoff() {
  const serializedHandoff = sessionStorage.getItem(GOOGLE_AUTH_HANDOFF_KEY);
  if (!serializedHandoff) {
    return true;
  }

  sessionStorage.removeItem(GOOGLE_AUTH_HANDOFF_KEY);

  let handoff;
  try {
    handoff = JSON.parse(serializedHandoff);
  } catch (error) {
    console.error("Data autentikasi Google tidak valid.", error);
    return true;
  }

  if (
    !handoff ||
    typeof handoff.credential !== "string" ||
    !["login.html", "register.html"].includes(handoff.returnTo)
  ) {
    console.error("Data autentikasi Google tidak valid.");
    return true;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_token: handoff.credential }),
    });
    const result = await response.json().catch(() => null);

    if (
      !result ||
      typeof result !== "object" ||
      !response.ok ||
      result.status !== "success"
    ) {
      throw new Error(result?.message || "Autentikasi Google gagal.");
    }

    const token = result.data?.token || result.token;
    const user = result.data?.user || result.user;
    if (typeof token !== "string" || !token) {
      throw new Error("Token autentikasi Google tidak diterima.");
    }

    localStorage.setItem("token", token);
    if (user && typeof user === "object") {
      localStorage.setItem("user", JSON.stringify(user));
    }
    return true;
  } catch (error) {
    console.error("Login Google gagal:", error);
    window.location.replace(`${handoff.returnTo}?google_auth_error=1`);
    return false;
  }
}

function setAppOffline(offline) {
  appShell.inert = offline;
}

async function initializeApp() {
  if (sessionStorage.getItem(GOOGLE_AUTH_HANDOFF_KEY)) {
    appShell.inert = true;
    if (!(await completeGoogleAuthHandoff())) {
      return;
    }
  }

  initHumberger();
  const input = initInput();
  initVoice();
  initHalamanSimpan();
  initProfile();
  initUbahKataSandi();

  setAppOffline(!isNetworkAvailable());
  onNetworkAvailabilityChange((online) => setAppOffline(!online));

  document.addEventListener(
    "keydown",
    (event) => {
      if (appShell.inert && event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  // Restore the URL-selected view after the app's initial view handlers are ready.
  void input.restoreFromUrl();

  window.addEventListener("popstate", () => {
    const state = readViewState();
    const passwordDialog = document.querySelector("#profile-password-dialog");
    if (
      passwordDialog instanceof HTMLDialogElement &&
      passwordDialog.open &&
      state.panel !== "password"
    ) {
      passwordDialog.close();
      return;
    }

    const cookingScreen = document.querySelector("#cooking-mode-screen");
    if (
      cookingScreen instanceof HTMLElement &&
      !cookingScreen.hidden &&
      state.screen !== "cooking"
    ) {
      document.querySelector("#cooking-mode-back")?.click();
      return;
    }

    const stepsScreen = document.querySelector("#recipe-steps-screen");
    if (
      stepsScreen instanceof HTMLElement &&
      !stepsScreen.hidden &&
      state.screen !== "steps"
    ) {
      document.querySelector("#steps-back")?.click();
      return;
    }

    const detailScreen = document.querySelector("#recipe-detail");
    if (
      detailScreen instanceof HTMLElement &&
      !detailScreen.hidden &&
      !state.recipe
    ) {
      document.querySelector("#detail-back")?.click();
      return;
    }

    if (state.recipe) {
      void input.restoreFromUrl();
    } else if (state.view === "saved") {
      window.dispatchEvent(new Event("recipe:navigate-saved"));
    } else if (state.view === "profile") {
      window.dispatchEvent(new Event("recipe:navigate-profile"));
    } else {
      window.dispatchEvent(new Event("recipe:navigate-home"));
    }
  });
}

void initializeApp();
