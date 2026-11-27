"""Restricted local file storage service for documents and voice captures."""

import hashlib
import re
from pathlib import Path
from typing import Tuple
from uuid import uuid4

from app.core.config import Settings
from app.core.errors import StorageError

_SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


class StorageService:
    """Manages safe, path-restricted storage inside the configured documents volume."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.base_dir = settings.resolved_documents_dir

    def ensure_directories(self) -> None:
        """Create required persistent storage subdirectories."""
        for sub in ("audio", "pdfs", "exports"):
            (self.base_dir / sub).mkdir(parents=True, exist_ok=True)

    def is_writable(self) -> bool:
        """Verify storage directory exists and accepts writes without leaving debris."""
        try:
            self.ensure_directories()
            probe = self.base_dir / ".health_probe"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
            return True
        except OSError:
            return False

    def resolve_safe_path(self, relative_path: str) -> Path:
        """Resolve a relative path strictly inside ``base_dir``.

        Rejects absolute paths, null bytes, and directory traversal attempts.
        """
        if not relative_path or "\x00" in relative_path:
            raise StorageError("Invalid file path.")

        candidate_rel = Path(relative_path)
        if candidate_rel.is_absolute():
            raise StorageError("Absolute paths are not permitted in storage.")

        resolved = (self.base_dir / candidate_rel).resolve()
        if not resolved.is_relative_to(self.base_dir):
            raise StorageError("Path traversal outside storage directory is forbidden.")
        return resolved

    def validate_upload_metadata(self, filename: str, content: bytes) -> str:
        """Validate uploaded filename extension and size against prototype limits."""
        if not filename or "\x00" in filename:
            raise StorageError("Uploaded filename is invalid.")

        if len(content) == 0:
            raise StorageError("Uploaded file is empty.")

        if len(content) > self.settings.max_upload_bytes:
            raise StorageError(
                f"Uploaded file exceeds maximum allowed size of {self.settings.max_upload_bytes} bytes."
            )

        suffix = Path(filename).suffix.lower()
        if suffix not in self.settings.allowed_upload_extensions:
            raise StorageError(
                f"Unsupported file extension '{suffix or '(none)'}'.",
                details={"allowed_extensions": list(self.settings.allowed_upload_extensions)},
            )

        stem = _SAFE_NAME_RE.sub("_", Path(filename).stem).strip("._") or "upload"
        return f"{stem[:48]}_{uuid4().hex[:12]}{suffix}"

    def save_bytes(self, category: str, filename: str, content: bytes) -> Tuple[str, str, int]:
        """Validate and persist bytes under a controlled category subdirectory.

        Returns ``(relative_path, sha256_hex, size_bytes)``.
        """
        if category not in ("audio", "pdfs", "exports"):
            raise StorageError("Unsupported storage category.")

        self.ensure_directories()
        safe_filename = self.validate_upload_metadata(filename, content)
        relative_path = f"{category}/{safe_filename}"
        destination = self.resolve_safe_path(relative_path)
        destination.write_bytes(content)

        digest = hashlib.sha256(content).hexdigest()
        return relative_path, digest, len(content)
