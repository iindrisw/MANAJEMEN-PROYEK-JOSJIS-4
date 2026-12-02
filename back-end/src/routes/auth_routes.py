"""Endpoint /api/auth/..."""
from flask import Blueprint, g, request

from src.middlewares.auth_middleware import login_required
from src.schemas.validation import (
    validasi_google,
    validasi_login,
    validasi_lupa_password,
    validasi_register,
)
from src.services import auth_service
from src.utils.activity_logger import catat_aktivitas
from src.utils.helpers import ssuccess_response

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _extract_user_id(hasil):
    if isinstance(hasil, dict):
        user = hasil.get("user")
        if isinstance(user, dict):
            return user.get("id_user")
    return None


@auth_bp.post("/register")
def register():
    nama, email, password = validasi_register(request.get_json(silent=True))
    hasil = auth_service.register(nama, email, password)
    catat_aktivitas("REGISTER", user_id=_extract_user_id(hasil), metadata={"metode": "local"})
    return success_response(hasil, 201)


@auth_bp.post("/login")
def login():
    identifier, password = validasi_login(request.get_json(silent=True))
    hasil = auth_service.login(identifier, password)
    catat_aktivitas("LOGIN", user_id=_extract_user_id(hasil), metadata={"metode": "local"})
    return success_response(hasil)


@auth_bp.post("/google")
def login_google():
    """FE kirim { "id_token": "<credential dari Google Identity Services>" }."""
    token = validasi_google(request.get_json(silent=True))
    hasil = auth_service.login_google(token)
    catat_aktivitas("LOGIN", user_id=_extract_user_id(hasil), metadata={"metode": "google"})
    return success_response(hasil)


@auth_bp.post("/forgot-password")
def forgot_password():
    """FE kirim { email, nama, password_baru, konfirmasi_password }."""
    email, nama, password_baru = validasi_lupa_password(request.get_json(silent=True))
    hasil = auth_service.lupa_password(email, nama, password_baru)
    catat_aktivitas("FORGOT_PASSWORD", user_id=None, metadata={"email": email})
    return success_response(hasil)


@auth_bp.get("/me")
@login_required
def me():
    return success_response({"user": auth_service.ambil_user(g.id_user)})


@auth_bp.put("/profile")
@login_required
def update_profile():
    """FE kirim { "nama": "Nama Baru" }."""
    data = request.get_json(silent=True) or {}
    nama_baru = data.get("nama")
    hasil = auth_service.ubah_nama(g.id_user, nama_baru)
    catat_aktivitas("UPDATE_PROFILE", user_id=g.id_user, metadata={})
    return success_response(hasil)


@auth_bp.post("/change-password")
@login_required
def change_password():
    """FE kirim { "password_lama": "...", "password_baru": "..." }."""
    data = request.get_json(silent=True) or {}
    password_lama = data.get("password_lama")
    password_baru = data.get("password_baru")
    hasil = auth_service.ubah_password(g.id_user, password_lama, password_baru)
    catat_aktivitas("CHANGE_PASSWORD", user_id=g.id_user, metadata={})
    return success_response(hasil)


@auth_bp.post("/logout")
@login_required
def logout():
    """Endpoint logout untuk pengguna yang sedang terautentikasi."""
    catat_aktivitas("LOGOUT", user_id=g.id_user, metadata={})
    return success_response({"message": "Berhasil keluar dari akun."})