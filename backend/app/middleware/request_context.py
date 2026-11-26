import logging
import uuid
from flask import g, request
from app.common.logging import redact_dict

logger = logging.getLogger("paathai.http")


def register_request_context(app):
    @app.before_request
    def set_request_id():
        g.request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())

    @app.after_request
    def attach_request_id(response):
        req_id = getattr(g, "request_id", None)
        if req_id:
            response.headers["X-Request-Id"] = req_id
        logger.info(
            f"{request.method} {request.path} -> {response.status_code}",
            extra={
                "extra_data": redact_dict(
                    {
                        "request_id": req_id,
                        "method": request.method,
                        "path": request.path,
                        "status": response.status_code,
                    }
                )
            },
        )
        return response
