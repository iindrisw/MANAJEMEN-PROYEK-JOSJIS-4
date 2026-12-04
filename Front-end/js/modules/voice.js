function showVoiceError(message) {
  const dialog = document.querySelector("#validation-dialog");
  const dialogMessage = document.querySelector("#validation-message");

  if (dialog instanceof HTMLDialogElement && dialogMessage) {
    dialogMessage.textContent = message;
    if (!dialog.open) {
      dialog.showModal();
    }
    return;
  }

  window.alert(message);
}

function getRecognitionErrorMessage(error) {
  if (error === "not-allowed" || error === "service-not-allowed") {
    return "Izin mikrofon ditolak. Izinkan akses mikrofon melalui pengaturan browser.";
  }
  if (error === "no-speech") {
    return "Suara tidak terdengar. Silakan coba lagi.";
  }
  return "Input suara gagal. Silakan coba lagi.";
}

const BAHAN_DUA_KATA = [
  "bawang merah",
  "bawang putih",
  "bawang bombay",
  "daun bawang",
  "daun salam",
  "daun jeruk",
  "daun pandan",
  "daun kemangi",
  "dada ayam",
  "paha ayam",
  "sayap ayam",
  "ceker ayam",
  "ati ampela",
  "daging sapi",
  "daging ayam",
  "ikan tongkol",
  "ikan lele",
  "ikan asin",
  "ikan teri",
  "cabai merah",
  "cabai rawit",
  "cabai hijau",
  "kecap manis",
  "kecap asin",
  "saus tiram",
  "saus tomat",
  "saus sambal",
  "tepung terigu",
  "tepung tapioka",
  "tepung beras",
  "tepung maizena",
  "gula merah",
  "gula pasir",
  "kaldu bubuk",
  "lada bubuk",
  "minyak goreng",
];

function formatTranscriptBahan(rawTranscript) {
  let teks = rawTranscript.toLowerCase().trim();
  if (!teks) {
    return "";
  }

  // Ubah kata "koma" serta kata hubung ("dan", "sama", "serta") menjadi koma
  teks = teks.replace(/\b(koma|dan|sama|serta)\b/g, ",");

  const segmen = teks
    .split(",")
    .map((bagian) => bagian.trim())
    .filter(Boolean);

  const items = [];

  for (let bagian of segmen) {
    // Lindungi frasa bahan yang memang 2 kata agar tidak terpecah
    for (const frasa of BAHAN_DUA_KATA) {
      const escaped = frasa.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`\\b${escaped}\\b`, "gi");
      bagian = bagian.replace(regex, (match) =>
        match.trim().replace(/\s+/g, "_"),
      );
    }

    // Pecah sisa kata per spasi (misal "tahu tempe" -> ["tahu", "tempe"])
    const kata = bagian
      .split(/\s+/)
      .map((item) => item.replace(/_/g, " ").trim())
      .filter(Boolean);

    items.push(...kata);
  }

  return [...new Set(items)].join(", ");
}

export function initVoice() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  let activeRecognition = null;

  for (const button of document.querySelectorAll("[data-voice-target]")) {
    const input = document.getElementById(button.dataset.voiceTarget);
    if (!(input instanceof HTMLInputElement)) {
      throw new Error(`Input suara "${button.dataset.voiceTarget}" tidak ditemukan.`);
    }
    if (!SpeechRecognition) {
      button.addEventListener("click", () => {
        showVoiceError("Browser ini belum mendukung fitur input suara.");
      });
      continue;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "id-ID";
    recognition.interimResults = false;
    recognition.continuous = false;

    let isStarting = false;
    let isListening = false;

    function updateButtonState() {
      button.classList.toggle("is-listening", isListening);
      button.setAttribute("aria-pressed", String(isListening));
      button.setAttribute(
        "aria-label",
        isListening ? "Hentikan input suara" : button.title,
      );
    }

    recognition.addEventListener("start", () => {
      isStarting = false;
      isListening = true;
      updateButtonState();
    });

    recognition.addEventListener("result", (event) => {
      const transcripts = [];
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) {
          transcripts.push(result[0].transcript.trim());
        }
      }

      const transcript = transcripts.join(" ").trim();
      if (!transcript) {
        return;
      }

      const currentValue = input.value.trim();

      if (input.name === "resep") {
        const separator = currentValue ? " " : "";
        input.value = `${currentValue}${separator}${transcript}`;
      } else {
        const formattedNew = formatTranscriptBahan(transcript);
        if (!formattedNew) {
          return;
        }
        const combinedRaw = currentValue
          ? `${currentValue}, ${formattedNew}`
          : formattedNew;
        input.value = formatTranscriptBahan(combinedRaw);
      }

      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    recognition.addEventListener("error", (event) => {
      isStarting = false;
      isListening = false;
      if (activeRecognition === recognition) {
        activeRecognition = null;
      }
      updateButtonState();
      showVoiceError(getRecognitionErrorMessage(event.error));
    });

    recognition.addEventListener("end", () => {
      isStarting = false;
      isListening = false;
      if (activeRecognition === recognition) {
        activeRecognition = null;
      }
      updateButtonState();
    });

    button.addEventListener("click", () => {
      if (isListening) {
        recognition.stop();
        return;
      }
      if (isStarting) {
        return;
      }

      isStarting = true;
      if (activeRecognition && activeRecognition !== recognition) {
        activeRecognition.stop();
      }
      activeRecognition = recognition;
      try {
        recognition.start();
      } catch {
        isStarting = false;
        isListening = false;
        if (activeRecognition === recognition) {
          activeRecognition = null;
        }
        updateButtonState();
        showVoiceError("Input suara tidak dapat dimulai. Silakan coba lagi.");
      }
    });
  }
}