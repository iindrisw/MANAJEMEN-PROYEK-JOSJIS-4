"""Endpoint /api/analytics/... untuk menerima event interaksi UI dari frontend."""
from flask import Blueprint, g, jsonify, request

from src.middlewares.auth_middleware import optional_auth
from src.utils.activity_logger import catat_aktivitas

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/analytics")


@analytics_bp.post("/event")
@optional_auth
def terima_event():
    data = request.get_json(silent=True) or {}
    action = str(data.get("action") or "").strip()
    metadata = data.get("metadata")

    if not action:
        return jsonify({"status": "failed", "message": "action wajib diisi."}), 400

    if not isinstance(metadata, dict):
        metadata = {}

    catat_aktivitas(
        action=action,
        user_id=getattr(g, "id_user", None),
        metadata=metadata,
    )
    return jsonify({"status": "success", "message": "event tercatat."}), 201