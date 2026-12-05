import pytest
from django.core.cache import cache


@pytest.fixture(autouse=True)
def isolated_settings(settings):
    """Every test gets an empty in-memory cache and a fake Mapbox token."""
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    settings.MAPBOX_ACCESS_TOKEN = "sk.test-token"
    cache.clear()
    yield
    cache.clear()
