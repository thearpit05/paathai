from typing import Any, Optional
from flask import jsonify, g


def api_response(
    data: Any = None,
    message: str = "Operation completed",
    status_code: int = 200,
    meta: Optional[dict] = None,
):
    payload: dict[str, Any] = {
        "success": True,
        "data": data,
        "message": message,
        "error": None,
        "request_id": getattr(g, "request_id", None),
    }
    if meta is not None:
        payload["meta"] = meta
    return jsonify(payload), status_code


def api_error(
    message: str,
    status_code: int = 400,
    code: str = "bad_request",
    details: Any = None,
):
    payload: dict[str, Any] = {
        "success": False,
        "data": None,
        "message": message,
        "error": {
            "code": code,
            "details": details,
        },
        "request_id": getattr(g, "request_id", None),
    }
    return jsonify(payload), status_code
