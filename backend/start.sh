#!/usr/bin/env sh
set -e

python manage.py migrate --noinput
python -c "import os, django; os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'queuewise.settings'); django.setup(); from django.core.management import call_command; from api.models import Service; Service.objects.exists() or call_command('seed_services', '--with-bookings')"
exec gunicorn queuewise.wsgi:application --bind "0.0.0.0:${PORT:-8000}" --workers 2
