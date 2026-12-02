"""Endpoint /api/recipes/... , pencarian, dan route lama (kompatibel dengan FE yang sudah ada)."""
from flask import Blueprint, g, request

from src.middlewares.auth_middleware import login_required, optional_auth
from src.schemas.validation import (
    validasi_filter, validasi_halaman, validasi_keyword, validasi_pencarian_bahan,
)
from src.services import interaction_service, recipe_service
from src.utils.activity_logger import catat_aktivitas
from src.utils.helpers import success_response

recipe_bp = Blueprint("recipes", __name__, url_prefix="/api/recipes")
legacy_bp = Blueprint("legacy", __name__, url_prefix="/api")
  # path lama yang dipakai FE


# ---------- handler bersama (dipakai route baru & route lama) ----------

def _terpopuler():
    halaman = validasi_halaman(request.args.get("page"))
    pola_filter = validasi_filter(request.args.get("filters"))
    hasil = recipe_service.resep_terpopuler(
        halaman,
        pola_filter,
        getattr(g, "id_user", None),
    )
    return success_response(hasil)


def _cari_bahan():
    utama, tambahan = validasi_pencarian_bahan(
        request.args.get("q"), request.args.get("utama"), request.args.get("tambahan")
    )
    halaman = validasi_halaman(request.args.get("page"))
    pola_filter = validasi_filter(request.args.get("filters"))
    id_user = getattr(g, "id_user", None)

    hasil = recipe_service.cari_resep_kombinasi(
        utama,
        tambahan,
        halaman,
        pola_filter,
        id_user,
    )
    catat_aktivitas(
        "SEARCH_BAHAN",
        user_id=id_user,
        metadata={
            "utama": utama,
            "tambahan": tambahan,
            "filters": pola_filter,
            "halaman": halaman,
        },
    )
    hasil["keyword_pencarian"] = ",".join([utama] + tambahan)
    return success_response(hasil)


def _cari_nama():
    keyword = validasi_keyword(request.args.get("q"), "Kata kunci resep tidak boleh kosong.")
    halaman = validasi_halaman(request.args.get("page"))
    pola_filter = validasi_filter(request.args.get("filters"))
    id_user = getattr(g, "id_user", None)

    hasil = recipe_service.cari_resep_nama(
        keyword,
        halaman,
        pola_filter,
        id_user,
    )
    catat_aktivitas(
        "SEARCH_RESEP",
        user_id=id_user,
        metadata={
            "q": keyword,
            "filters": pola_filter,
            "halaman": halaman,
        },
    )
    hasil["keyword_pencarian"] = keyword
    return success_response(hasil)


def _cek_nama():
    ada = recipe_service.cek_nama_resep(request.args.get("q", ""))
    return success_response({"exists": ada})


# ---------- route baru: /api/recipes/... ----------

recipe_bp.get("/most-liked")(optional_auth(_terpopuler))
recipe_bp.get("/search")(optional_auth(_cari_bahan))          # ?utama=ayam&tambahan=kacang,bawang
recipe_bp.get("/search-name")(optional_auth(_cari_nama))
recipe_bp.get("/check-name")(_cek_nama)


@recipe_bp.get("/<int:id_resep>")
@optional_auth
def detail(id_resep):
    return success_response({"data": recipe_service.detail_resep(id_resep, getattr(g, "id_user", None))})


@recipe_bp.get("/<int:id_resep>/cooking-mode")
def cooking_mode(id_resep):
    return success_response({"data": recipe_service.mode_memasak(id_resep)})


@recipe_bp.post("/<int:id_resep>/like")
@optional_auth
def like(id_resep):
    hasil = interaction_service.like(getattr(g, "id_user", None), id_resep)
    catat_aktivitas("LIKE_RESEP", user_id=getattr(g, "id_user", None), metadata={"id_resep": id_resep})
    return success_response(hasil)


@recipe_bp.delete("/<int:id_resep>/like")
@optional_auth
def unlike(id_resep):
    hasil = interaction_service.unlike(getattr(g, "id_user", None), id_resep)
    catat_aktivitas("UNLIKE_RESEP", user_id=getattr(g, "id_user", None), metadata={"id_resep": id_resep})
    return success_response(hasil)


@recipe_bp.post("/<int:id_resep>/bookmark")
@login_required  # <--- Bookmark wajib login kembali
def bookmark(id_resep):
    hasil = interaction_service.simpan(g.id_user, id_resep)
    catat_aktivitas("BOOKMARK_ADD", user_id=g.id_user, metadata={"id_resep": id_resep})
    return success_response(hasil)


@recipe_bp.delete("/<int:id_resep>/bookmark")
@login_required  # <--- Bookmark wajib login kembali
def unbookmark(id_resep):
    hasil = interaction_service.hapus_simpan(g.id_user, id_resep)
    catat_aktivitas("BOOKMARK_REMOVE", user_id=g.id_user, metadata={"id_resep": id_resep})
    return success_response(hasil)


@recipe_bp.get("/bookmarks/search")
@login_required
def search_bookmarks():
    # Ambil keyword pencarian dari query parameter 'q'
    keyword = request.args.get("q", "").strip()

    # Panggil fungsi service untuk mencari di database berdasarkan resep yang disukai/disimpan user
    hasil = recipe_service.cari_resep_bookmark(g.id_user, keyword)

    return success_response({"data": hasil})


# ---------- route lama / legacy: /api/... (dipakai frontend saat ini) ----------


legacy_bp.get("/most-liked")(optional_auth(_terpopuler))
legacy_bp.get("/search-bahan")(optional_auth(_cari_bahan))
legacy_bp.get("/search-resep")(optional_auth(_cari_nama))
legacy_bp.get("/cek-nama-resep")(_cek_nama)