"""One pooled HTTP session for all external APIs, with timeouts, retries and a single error type."""

import logging
from http import HTTPStatus
from typing import Any

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from trips.constants import (
    HTTP_BACKOFF_FACTOR,
    HTTP_RETRIES,
    HTTP_RETRY_STATUSES,
    HTTP_TIMEOUT_SECONDS,
)

logger = logging.getLogger(__name__)


class ExternalServiceError(Exception):
    """An upstream API failed or returned something unusable. Safe to show to the user."""


def _build_session() -> requests.Session:
    retry = Retry(
        total=HTTP_RETRIES,
        backoff_factor=HTTP_BACKOFF_FACTOR,
        status_forcelist=HTTP_RETRY_STATUSES,
        allowed_methods=frozenset({"GET"}),
        raise_on_status=False,
        # Open-Meteo can ask clients to wait a minute; fail fast rather than hang the request.
        respect_retry_after_header=False,
    )
    session = requests.Session()
    session.mount("https://", HTTPAdapter(max_retries=retry))
    return session


session = _build_session()


def get_json(url: str, params: dict[str, Any], *, service: str) -> Any:
    """GET a JSON document, converting every failure into ``ExternalServiceError``.

    URLs are never logged because Mapbox requests carry the secret token as a query param.
    """
    try:
        response = session.get(url, params=params, timeout=HTTP_TIMEOUT_SECONDS)
    except requests.RequestException as exc:
        logger.warning("%s request failed: %s", service, type(exc).__name__)
        raise ExternalServiceError(f"{service} is unreachable. Please try again.") from exc

    if response.status_code == HTTPStatus.TOO_MANY_REQUESTS:
        logger.warning("%s rate limit reached", service)
        raise ExternalServiceError(
            f"{service} rate limit reached. Please wait a minute and try again."
        )
    if not response.ok:
        logger.warning("%s returned HTTP %s", service, response.status_code)
        raise ExternalServiceError(
            f"{service} returned an error (HTTP {response.status_code}). Please try again."
        )
    try:
        return response.json()
    except ValueError as exc:
        raise ExternalServiceError(f"{service} returned an invalid response.") from exc
