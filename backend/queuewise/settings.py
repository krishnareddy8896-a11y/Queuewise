import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.getenv(
    "DJANGO_SECRET_KEY",
    "django-insecure-queuewise-local-dev-key-change-in-production",
)

IS_VERCEL = bool(os.getenv("VERCEL"))

DEBUG = os.getenv("DJANGO_DEBUG", "false" if IS_VERCEL else "true").lower() in (
    "1",
    "true",
    "yes",
)

ALLOWED_HOSTS = [
    h.strip()
    for h in os.getenv(
        "DJANGO_ALLOWED_HOSTS",
        "localhost,127.0.0.1,.vercel.app,queuewise-7t76.vercel.app",
    ).split(",")
    if h.strip()
]
_render_host = os.getenv("RENDER_EXTERNAL_HOSTNAME", "").strip()
if _render_host and _render_host not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(_render_host)
_vercel_host = os.getenv("VERCEL_URL", "").strip()
if _vercel_host and _vercel_host not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(_vercel_host)

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party apps
    "corsheaders",
    "rest_framework",
    "django_filters",
    "rest_framework_simplejwt.token_blacklist",
    # Local app
    "api",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
if os.getenv("VERCEL") or os.getenv("DATABASE_URL"):
    MIDDLEWARE.insert(1, "api.middleware.VercelSQLiteBootstrapMiddleware")

ROOT_URLCONF = "queuewise.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "queuewise.wsgi.application"
ASGI_APPLICATION = "queuewise.asgi.application"

_database_url = os.getenv("DATABASE_URL", "").strip()
if _database_url:
    import dj_database_url

    db_cfg = dj_database_url.parse(
        _database_url,
        conn_max_age=0 if IS_VERCEL else 600,
        ssl_require=IS_VERCEL or _database_url.startswith(("postgres://", "postgresql://")),
    )
    # Safe defaults for Supabase Supavisor transaction pooler (port 6543) + psycopg3
    db_cfg["DISABLE_SERVER_SIDE_CURSORS"] = True
    if ":6543" in _database_url:
        db_cfg.setdefault("OPTIONS", {})["prepare_threshold"] = None
    DATABASES = {"default": db_cfg}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": Path("/tmp/db.sqlite3") if IS_VERCEL else (BASE_DIR / "db.sqlite3"),
            "OPTIONS": {
                "timeout": 20,
            },
        }
    }

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 6},
    },
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_USER_MODEL = "api.User"

# CORS: allow local Vite dev server and deployed Vercel frontends
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,https://queuewise-1ezz.vercel.app,https://queuewise-t1p1.vercel.app",
    ).split(",")
    if origin.strip()
]
CORS_ALLOWED_ORIGIN_REGEXES = [
    r"^https://.*\.vercel\.app$",
]
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CSRF_TRUSTED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,https://queuewise-1ezz.vercel.app,https://queuewise-t1p1.vercel.app,https://*.vercel.app",
    ).split(",")
    if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "DEFAULT_PAGINATION_CLASS": "api.pagination.QueueWisePagination",
    "PAGE_SIZE": 5,
}

# Access and refresh tokens last 30 days in this project.
# Notice the token carries only user_id — never the role.
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(days=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=30),
    "ROTATE_REFRESH_TOKENS": False,
    "BLACKLIST_AFTER_ROTATION": False,
    "AUTH_HEADER_TYPES": ("Bearer",),
}
