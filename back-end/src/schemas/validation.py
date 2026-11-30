"""Aturan validasi input user. Semua fungsi mengembalikan nilai bersih atau raise AppError(400)."""
import re

from src.config.settings import Settings
from src.utils.errors import AppError

GMAIL_RE = re.compile(r"^[a-z0-9._%+-]+@gmail\.com$")
MIN_PASSWORD = 8
PASSWORD_ALNUM_RE = re.compile(r"^[A-Za-z0-9]{8,64}$")
HAS_LETTER_RE = re.compile(r"[A-Za-z]")
HAS_DIGIT_RE = re.compile(r"\d")

SYNONYM_MAP = {
    "telor": "telur",
    "cabe": "cabai",
    "rawit": "cabe rawit",
    "bamer": "bawang merah",
    "baput": "bawang putih",
}

RECIPE_FILTER_INGREDIENTS = {
    "egg": ("telur", "telor"),
    "seafood": (
        "seafood", "ikan", "tongkol", "tuna", "cakalang", "gabus", "nila",
        "bawal", "lele", "gurame", "mackerel", "gurami", "bandeng", "patin", "salmon",
        "kembung", "teri", "tenggiri", "kakap", "kerapu", "mujair", "mas",
        "sarden", "makarel", "pindang", "udang", "ebi", "rebon", "cumi",
        "sotong", "gurita", "kepiting", "rajungan", "kerang", "tiram",
        "lobster",
    ),
    "nuts": (
        "kacang", "peanut", "almond", "mede", "mete", "kenari",
        "pistachio", "hazelnut", "walnut",
    ),
    "chili": ("cabai", "cabe", "chili", "chilli", "rawit", "lombok", "sambal"),
    "pepper": ("lada", "merica", "pepper"),
}


def normalisasi_bahan(nama):
    bersih = " ".join(nama.strip().lower().split())
    return SYNONYM_MAP.get(bersih, bersih)


def validasi_halaman(nilai):
    try:
        halaman = int(nilai or "1")
    except (TypeError, ValueError):
        raise AppError("Nomor halaman tidak valid.", 400)
    if halaman < 1:
        raise AppError("Nomor halaman harus lebih besar dari 0.", 400)
    return halaman


def validasi_filter(nilai):
    """'egg,nuts' -> daftar pola bahan yang harus dikecualikan."""
    diminta = {v.strip() for v in (nilai or "").split(",") if v.strip()}
    tidak_dikenal = diminta - RECIPE_FILTER_INGREDIENTS.keys()
    if tidak_dikenal:
        raise AppError("Pilihan filter resep tidak valid.", 400)
    return [p for nama in sorted(diminta) for p in RECIPE_FILTER_INGREDIENTS[nama]]


MAX_PANJANG_BAHAN = 50
HURUF_RE = re.compile(r"[a-zA-Z]{2}")  # minimal 2 huruf berurutan


def _cek_panjang(bahan):
    if len(bahan) > MAX_PANJANG_BAHAN:
        raise AppError(f"Nama bahan maksimal {MAX_PANJANG_BAHAN} karakter.", 400, code="BAHAN_TERLALU_PANJANG")
    if not HURUF_RE.search(bahan):
        raise AppError(f"Nama bahan '{bahan}' tidak valid.", 400, code="BAHAN_TIDAK_VALID")


def _cek_jumlah_tambahan(segmen_mentah):
    """Hitung segmen apa adanya (termasuk yang kosong) supaya pemisah ke-6 langsung ditolak.

    'a,b,c,d,e'  -> 5 segmen  -> boleh
    'a,b,c,d,e,' -> 6 segmen  -> ditolak (user menekan pemisah lagi padahal sudah 5)
    'a,b,'       -> 3 segmen  -> boleh (user masih mengetik bahan berikutnya)
    """
    if len(segmen_mentah) > Settings.MAX_BAHAN_TAMBAHAN:
        raise AppError(
            f"Bahan tambahan maksimal {Settings.MAX_BAHAN_TAMBAHAN}.", 400,
            code="BAHAN_TAMBAHAN_TERLALU_BANYAK",
        )


def validasi_pencarian_bahan(q, utama, tambahan):
    """Aturan input pencarian kombinasi.

- Bahan utama WAJIB tepat 1 dan TIDAK BOLEH mengandung koma atau titik (pemisah bahan).
- Bahan tambahan maksimal Settings.MAX_BAHAN_TAMBAHAN (5); pemisah ke-6 langsung ditolak.
    Dua cara kirim:
- `utama=ayam&tambahan=kacang,bawang` atau `tambahan=kacang.bawang`
- `q=ayam,kacang,bawang` atau `q=ayam.kacang.bawang` (item pertama = bahan utama)
    Mengembalikan (bahan_utama, [bahan_tambahan]) yang sudah dinormalisasi & tanpa duplikat.
    """
    if utama is not None and utama.strip():
        if "," in utama or "." in utama:
            raise AppError(
                "Bahan utama hanya boleh 1 bahan (tidak boleh pakai koma atau titik). "
                "Bahan lain masukkan ke kolom bahan tambahan.", 400, code="BAHAN_UTAMA_LEBIH_DARI_SATU",
            )
        bahan_utama = normalisasi_bahan(utama)
        segmen = re.split(r"[,.]", tambahan) if (tambahan or "").strip() else []
    else:
        segmen_q = re.split(r"[,.]", q) if (q or "").strip() else []
        if not segmen_q or not segmen_q[0].strip():
            raise AppError("Bahan utama tidak boleh kosong!", 400, code="BAHAN_UTAMA_KOSONG")
        bahan_utama = normalisasi_bahan(segmen_q[0])
        segmen = segmen_q[1:]

    if not bahan_utama:
        raise AppError("Bahan utama tidak boleh kosong!", 400, code="BAHAN_UTAMA_KOSONG")
    _cek_panjang(bahan_utama)
    _cek_jumlah_tambahan(segmen)

    daftar_tambahan = []
    for item in segmen:
        bahan = normalisasi_bahan(item)
        if not bahan:
            continue
        _cek_panjang(bahan)
        if bahan != bahan_utama and bahan not in daftar_tambahan:
            daftar_tambahan.append(bahan)
    return bahan_utama, daftar_tambahan


def validasi_keyword(q, pesan="Kata kunci tidak boleh kosong."):
    q = (q or "").strip()
    if not q:
        raise AppError(pesan, 400)
    return q


def validasi_register(data):
    data = data or {}
    nama = (data.get("nama") or "").strip()
    raw_email = data.get("email")
    password = data.get("password") or ""
    if not nama:
        raise AppError("Nama wajib diisi.", 400)
    if len(nama) > 100:
        raise AppError("Nama maksimal 100 karakter.", 400)
    if not isinstance(raw_email, str) or not raw_email.strip():
        raise AppError("Email wajib diisi.", 400)
    if re.search(r"\s", raw_email):
        raise AppError("Email tidak boleh mengandung spasi.", 400)
    email = raw_email.lower()
    if not GMAIL_RE.match(email) or len(email) > 100:
        raise AppError("Email harus menggunakan domain @gmail.com.", 400)
    if len(password) < MIN_PASSWORD:
        raise AppError(f"Password minimal {MIN_PASSWORD} karakter.", 400)
    return nama, email, password


def validasi_login(data):
    data = data or {}
    raw_identifier = data.get("nama") or data.get("email") or ""
    identifier = raw_identifier.strip().lower() if isinstance(raw_identifier, str) else ""
    password = data.get("password") or ""
    if not identifier or not isinstance(password, str) or not password:
        raise AppError("Nama/email dan password wajib diisi.", 400)
    return identifier, password


def validasi_google(data):
    token = ((data or {}).get("id_token") or (data or {}).get("credential") or "").strip()
    if not token:
        raise AppError("id_token Google wajib dikirim.", 400)
    return token


def validasi_lupa_password(data):
    """Validasi input lupa kata sandi sesuai skenario 27c."""
    data = data or {}
    raw_email = data.get("email")
    raw_nama = data.get("nama") if "nama" in data else data.get("nama_lengkap")
    password_baru = data.get("password_baru")
    konfirmasi_password = data.get("konfirmasi_password")

    if (
        not isinstance(raw_email, str) or not raw_email.strip()
        or not isinstance(raw_nama, str) or not raw_nama.strip()
        or not isinstance(password_baru, str) or not password_baru
        or not isinstance(konfirmasi_password, str) or not konfirmasi_password
    ):
        raise AppError("Kolom ini wajib diisi", 400, code="KOLOM_WAJIB_DIISI")

    nama = raw_nama.strip()
    if re.search(r"\s", raw_email):
        raise AppError(
            "Email tidak boleh mengandung spasi",
            400,
            code="EMAIL_TIDAK_VALID",
        )
    email = raw_email.lower()

    if len(nama) > 64:
        raise AppError("Nama Lengkap maksimal 64 karakter", 400, code="NAMA_TERLALU_PANJANG")

    if not GMAIL_RE.match(email) or len(email) > 100:
        raise AppError(
            "Email harus menggunakan @gmail.com (contoh: madinatul@gmail.com)",
            400,
            code="EMAIL_TIDAK_VALID",
        )

    if " " in password_baru or " " in konfirmasi_password:
        raise AppError(
            "Kata sandi tidak boleh mengandung spasi",
            400,
            code="PASSWORD_MENGANDUNG_SPASI",
        )

    if (
        not PASSWORD_ALNUM_RE.match(password_baru)
        or not HAS_LETTER_RE.search(password_baru)
        or not HAS_DIGIT_RE.search(password_baru)
    ):
        raise AppError(
            "Kata sandi harus terdiri dari 8 hingga 64 karakter dan hanya mengandung kombinasi huruf dan angka",
            400,
            code="PASSWORD_TIDAK_MEMENUHI_KRITERIA",
        )

    if password_baru != konfirmasi_password:
        raise AppError(
            "Konfirmasi kata sandi tidak cocok, silakan periksa kembali",
            400,
            code="KONFIRMASI_PASSWORD_TIDAK_COCOK",
        )

    return email, nama, password_baru