import threading

from django.core.management import call_command
from django.db import connection

_bootstrap_lock = threading.Lock()
_bootstrapped = False


def ensure_vercel_sqlite_ready():
    """Ensure /tmp/db.sqlite3 is migrated and seeded on Vercel serverless cold starts."""
    global _bootstrapped
    if _bootstrapped:
        return

    with _bootstrap_lock:
        if _bootstrapped:
            return

        tables = set(connection.introspection.table_names())
        if "api_service" not in tables:
            call_command("migrate", "--noinput", verbosity=0)

        from api.models import Service

        if not Service.objects.exists():
            call_command("seed_services", "--with-bookings", verbosity=0)

        # Defense in depth on Supabase Postgres: lock down public Django tables from Data API access.
        # Django connects as the database owner role, so it is unaffected by RLS.
        if connection.vendor == "postgresql":
            with connection.cursor() as cursor:
                for tbl in connection.introspection.table_names():
                    quoted = connection.ops.quote_name(tbl)
                    cursor.execute(f"ALTER TABLE public.{quoted} ENABLE ROW LEVEL SECURITY")

        _bootstrapped = True


class VercelSQLiteBootstrapMiddleware:
    """Runs once per serverless container when IS_VERCEL=True (works for both WSGI and ASGI)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        ensure_vercel_sqlite_ready()
        return self.get_response(request)
