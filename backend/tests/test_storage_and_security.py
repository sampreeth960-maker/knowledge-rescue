"""Tests for restricted file storage path validation and upload safety."""

import pytest

from app.core.errors import StorageError
from app.services.storage_service import StorageService


def test_storage_blocks_path_traversal_and_absolute_paths(make_test_settings) -> None:
    storage = StorageService(make_test_settings())
    storage.ensure_directories()

    with pytest.raises(StorageError):
        storage.resolve_safe_path("../outside.txt")

    with pytest.raises(StorageError):
        storage.resolve_safe_path("pdfs/../../escape.txt")

    with pytest.raises(StorageError):
        storage.resolve_safe_path("/etc/passwd")

    safe = storage.resolve_safe_path("pdfs/guide_v1.pdf")
    assert safe.is_relative_to(storage.base_dir)


def test_storage_validates_extension_and_size_and_persists(make_test_settings) -> None:
    settings = make_test_settings()
    storage = StorageService(settings)

    with pytest.raises(StorageError):
        storage.save_bytes("audio", "malware.exe", b"MZ123")

    with pytest.raises(StorageError):
        storage.save_bytes("audio", "empty.wav", b"")

    rel_path, sha256_hex, size_bytes = storage.save_bytes(
        "audio", "workshop note.wav", b"RIFFdemo-audio-payload"
    )
    assert rel_path.startswith("audio/workshop_note_")
    assert rel_path.endswith(".wav")
    assert len(sha256_hex) == 64
    assert size_bytes == len(b"RIFFdemo-audio-payload")
    assert storage.resolve_safe_path(rel_path).exists()
