import { initInput } from "./modules/input.js";
import { initVoice } from "./modules/voice.js";
import { initHalamanSimpan } from "./modules/halaman-simpan.js";
import { initHumberger } from "./hamburger.js";
import { initProfile } from "./modules/profil.js";
import { initUbahKataSandi } from "./modules/ubah-katasandi.js";
import { readViewState } from "./modules/view-state.js";
import { bindOfflineButtons } from "./modules/status.js";

bindOfflineButtons();
initHumberger();
const input = initInput();
initVoice();
initHalamanSimpan();
initProfile();
initUbahKataSandi();

// PALING AKHIR: pulihkan layar detail / langkah / mode memasak dari URL, supaya
// halaman simpan atau profil yang dipulihkan lebih dulu tidak menimpanya.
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
