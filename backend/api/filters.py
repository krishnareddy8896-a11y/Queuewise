import django_filters
from .models import Service


class ServiceFilter(django_filters.FilterSet):
    category = django_filters.CharFilter(field_name="category", lookup_expr="exact")
    department = django_filters.CharFilter(field_name="department", lookup_expr="exact")
    mode = django_filters.CharFilter(field_name="mode", lookup_expr="exact")
    rating = django_filters.NumberFilter(field_name="rating", lookup_expr="gte")
    is_priority = django_filters.BooleanFilter(field_name="is_priority")

    class Meta:
        model = Service
        fields = ["category", "department", "mode", "rating", "is_priority"]
