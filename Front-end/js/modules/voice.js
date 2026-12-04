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
  // Bawang & umbi/rimpang
  "bawang merah",
  "bawang putih",
  "bawang bombay",
  "bawang kucai",
  "bawang prei",
  "jahe merah",
  "kunyit bubuk",
  "lengkuas muda",
  "ubi jalar",
  "ubi ungu",
  "kentang mini",
  "talas bogor",

  // Dedaunan & sayuran
  "daun bawang",
  "daun salam",
  "daun jeruk",
  "daun pandan",
  "daun kemangi",
  "daun seledri",
  "daun ketumbar",
  "daun singkong",
  "daun pepaya",
  "daun kangkung",
  "daun bayam",
  "daun katuk",
  "daun kelor",
  "daun mengkudu",
  "daun kunyit",
  "daun mint",
  "sawi hijau",
  "sawi putih",
  "kacang panjang",
  "kacang merah",
  "kacang hijau",
  "kacang tanah",
  "kacang mete",
  "kacang almond",
  "kacang polong",
  "kacang kedelai",
  "labu siam",
  "labu kuning",
  "labu air",
  "jagung manis",
  "jagung muda",
  "timun jepang",
  "terong ungu",
  "terong hijau",
  "terong bulat",
  "jamur tiram",
  "jamur kuping",
  "jamur kancing",
  "jamur enoki",
  "jamur shiitake",
  "jamur merang",
  "rebung bambu",
  "petai cina",

  // Ayam, bebek & daging
  "dada ayam",
  "paha ayam",
  "sayap ayam",
  "ceker ayam",
  "kulit ayam",
  "hati ayam",
  "ampela ayam",
  "daging ayam",
  "ayam kampung",
  "ayam negeri",
  "ayam suwir",
  "ayam fillet",
  "ayam giling",
  "daging sapi",
  "iga sapi",
  "buntut sapi",
  "lidah sapi",
  "sandung lamur",
  "daging giling",
  "sapi cincang",
  "daging kambing",
  "daging bebek",
  "telur ayam",
  "telur bebek",
  "telur puyuh",
  "telur asin",
  "putih telur",
  "kuning telur",

  // Ikan & seafood
  "ikan tongkol",
  "ikan lele",
  "ikan asin",
  "ikan teri",
  "ikan goreng",
  "ikan nila",
  "ikan gurame",
  "ikan mas",
  "ikan patin",
  "ikan kakap",
  "ikan tuna",
  "ikan salmon",
  "ikan kembung",
  "ikan bandeng",
  "ikan tenggiri",
  "ikan bawal",
  "ikan dori",
  "ikan sarden",
  "ikan cakalang",
  "ikan gabus",
  "ikan mujair",
  "ikan wader",
  "ikan pari",
  "udang kupas",
  "udang windu",
  "udang galah",
  "udang rebon",
  "cumi asin",
  "cumi segar",
  "kerang hijau",
  "kerang dara",
  "kepiting bakau",
  "bakso ikan",
  "bakso sapi",
  "bakso ayam",

  // Cabai & bumbu dasar
  "cabai merah",
  "cabai rawit",
  "cabai hijau",
  "cabe merah",
  "cabe rawit",
  "cabe hijau",
  "merica bubuk",
  "ketumbar bubuk",
  "jinten bubuk",
  "kayu manis",
  "bunga lawang",
  "kapulaga hijau",
  "asam jawa",
  "terasi udang",
  "terasi bakar",

  // Kecap, saus, minyak & cairan
  "kecap manis",
  "kecap asin",
  "kecap ikan",
  "kecap inggris",
  "saus tiram",
  "saus tomat",
  "saus sambal",
  "saus teriyaki",
  "saus barbeque",
  "saus keju",
  "saus kacang",
  "minyak goreng",
  "minyak wijen",
  "minyak zaitun",
  "minyak kelapa",
  "minyak sayur",
  "minyak bawang",
  "santan cair",
  "santan kental",
  "santan instan",
  "susu cair",
  "susu kental",
  "susu bubuk",
  "air matang",
  "air kelapa",
  "air jeruk",
  "cuka makan",

  // Tepung, gula, bumbu instan & olahan
  "tepung terigu",
  "tepung tapioka",
  "tepung beras",
  "tepung maizena",
  "tepung kanji",
  "tepung roti",
  "tepung panir",
  "tepung bumbu",
  "gula merah",
  "gula pasir",
  "gula aren",
  "gula halus",
  "gula batu",
  "gula cair",
  "garam halus",
  "garam kasar",
  "kaldu bubuk",
  "kaldu ayam",
  "kaldu sapi",
  "kaldu jamur",
  "lada bubuk",
  "lada hitam",
  "lada putih",
  "bumbu halus",
  "bumbu instan",
  "bumbu racik",
  "tahu putih",
  "tahu kuning",
  "tahu sutra",
  "tahu pong",
  "tahu kulit",
  "tahu sumedang",
  "tempe mendoan",
  "tempe busuk",
  "lontong sayur",
  "nasi putih",
  "nasi goreng",
  "mie instan",
  "mie telur",
  "mie kuning",
  "bihun jagung",
  "sosis sapi",
  "sosis ayam",
  "keju parut",
  "keju cheddar",
  "keju slice",
  "keju mozzarella",
  "mentega tawar",
  "cokelat bubuk",
  "cokelat batang",
  "selai kacang",
  "selai stroberi",
  "agar agar",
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