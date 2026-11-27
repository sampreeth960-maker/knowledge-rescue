"""Shared schema primitives and structured error representations."""

from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict


class ApiSchema(BaseModel):
    """Base schema configured for ORM attribute serialization."""

    model_config = ConfigDict(from_attributes=True)


class ErrorDetail(BaseModel):
    """Structured error body returned by global exception handlers."""

    code: str
    message: str
    details: Optional[Any] = None


class ErrorResponse(BaseModel):
    """Top-level error envelope."""

    error: ErrorDetail


class MessageResponse(BaseModel):
    """Simple confirmation payload."""

    message: str
    metadata: Optional[Dict[str, Any]] = None
