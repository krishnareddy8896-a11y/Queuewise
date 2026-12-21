import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "queuewise.settings")
application = get_wsgi_application()

# On Vercel serverless, the repo filesystem is read-only and SQLite lives in /tmp.
# Run migrations and seed automatically once per cold start when /tmp/db.sqlite3 is empty.
if os.getenv("VERCEL"):
    try:
        from django.core.management import call_command
        from api.models import Service

        call_command("migrate", "--noinput", verbosity=0)
        if not Service.objects.exists():
            call_command("seed_services", "--with-bookings", verbosity=0)
    except Exception as exc:
        print(f"Vercel DB bootstrap warning: {exc}")

app = application
