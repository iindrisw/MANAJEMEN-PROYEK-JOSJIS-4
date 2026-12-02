"""Pencatat aktivitas pengguna (login, pencarian, dan klik tombol/aksi UI) ke tabel activity_logs."""
import json
from sqlalchemy import text
from src.config.database import get_engine


def catat_aktivitas(action, user_id=None, metadata=None):
    bersih_action = str(action or "").strip().upper()[:40]
    if not bersih_action:
        return

    bersih_meta = metadata if isinstance(metadata, dict) else {}
    try:
        payload = json.dumps(bersih_meta, ensure_ascii=False, default=str)
        with get_engine().begin() as conn:
            conn.execute(
                text("""
                    INSERT INTO activity_logs (user_id, action, metadata)
                    VALUES (:user_id, :action, CAST(:metadata AS jsonb))
                """),
                {
                    "user_id": user_id,
                    "action": bersih_action,
                    "metadata": payload,
                },
            )
    except Exception as exc:
        # Kegagalan logging tidak boleh menggagalkan request utama user
        print(f"[activity_logger] gagal mencatat {bersih_action}: {exc}")