import os
import secrets

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY") or secrets.token_hex(48)
DEBUG = os.getenv("DEBUG") == "1"
ALLOWED_HOSTS = os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(",")
INSTALLED_APPS = ["corsheaders", "rest_framework", "routing_api"]
MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
]
CORS_ALLOWED_ORIGINS = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",")
AEROVANE_FORECAST_WORKER_URL = os.getenv("AEROVANE_FORECAST_WORKER_URL", "")
AEROVANE_FORECAST_WORKER_TOKEN = os.getenv("AEROVANE_FORECAST_WORKER_TOKEN", "")
ROOT_URLCONF = "routing_api.urls"
CACHES = {
    "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"},
    "weather": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "forecast-points",
        "TIMEOUT": 900,
        "OPTIONS": {"MAX_ENTRIES": 1600},
    },
}
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "UNAUTHENTICATED_USER": None,
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
}
TIME_ZONE = "UTC"
USE_TZ = True
