import json
import logging
import re
from datetime import datetime, timezone

SENSITIVE_KEYS = {"password", "password_hash", "token", "access_token", "refresh_token", "authorization", "service_role_key", "secret"}
REDACT_PATTERN = re.compile(r"(Bearer\s+[A-Za-z0-9\-_\.]+)", re.IGNORECASE)


def redact_dict(data):
    if isinstance(data, dict):
        return {
            k: ("[REDACTED]" if str(k).lower() in SENSITIVE_KEYS else redact_dict(v))
            for k, v in data.items()
        }
    if isinstance(data, list):
        return [redact_dict(item) for item in data]
    if isinstance(data, str):
        return REDACT_PATTERN.sub("Bearer [REDACTED]", data)
    return data


class StructuredJsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        log_entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": REDACT_PATTERN.sub("Bearer [REDACTED]", record.getMessage()),
        }
        if hasattr(record, "extra_data") and isinstance(record.extra_data, dict):
            log_entry["context"] = redact_dict(record.extra_data)
        return json.dumps(log_entry)


def configure_logging(level: str = "INFO") -> None:
    root = logging.getLogger()
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    handler = logging.StreamHandler()
    handler.setFormatter(StructuredJsonFormatter())
    root.handlers = [handler]
