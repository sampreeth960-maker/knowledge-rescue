"""Application diagnostics helpers for optional integrations and security posture."""

from typing import List

from app.core.config import Settings
from app.schemas.health import OptionalProviderStatus


def evaluate_optional_providers(settings: Settings) -> List[OptionalProviderStatus]:
    """Return status of optional AI/speech/translation integrations.

    Ambient environment variables (such as OPENAI_API_KEY, GEMINI_API_KEY,
    ANTHROPIC_API_KEY) are intentionally ignored so providers cannot activate
    silently without explicit ``KR_ENABLE_OPTIONAL_AI=true`` and a ``KR_`` key.
    """
    providers = [
        (
            "speech_to_text",
            "Optional Cloud Speech-to-Text",
            settings.optional_speech_api_key,
            "Deterministic local voice-note & transcript capture active",
        ),
        (
            "llm_structuring",
            "Optional Cloud LLM Structuring",
            settings.optional_llm_api_key,
            "Deterministic local interview structuring engine active",
        ),
        (
            "translation",
            "Optional Cloud Translation",
            settings.optional_translation_api_key,
            "Local multilingual metadata & native script catalog active",
        ),
    ]

    statuses: List[OptionalProviderStatus] = []
    for key_id, display_name, configured_key, local_fallback in providers:
        has_explicit_key = bool(configured_key and configured_key.strip())
        if not has_explicit_key:
            status_label = "Key not set"
            active = False
            mode = "deterministic_local"
        elif not settings.enable_optional_ai:
            status_label = "Key provided but opt-in disabled (KR_ENABLE_OPTIONAL_AI=false)"
            active = False
            mode = "deterministic_local"
        else:
            status_label = "Configured (explicit opt-in)"
            active = True
            mode = "optional_provider_ready"

        statuses.append(
            OptionalProviderStatus(
                provider_id=key_id,
                name=display_name,
                configured=has_explicit_key,
                active=active,
                status_message=status_label,
                execution_mode=mode,
                local_fallback=local_fallback,
            )
        )
    return statuses
