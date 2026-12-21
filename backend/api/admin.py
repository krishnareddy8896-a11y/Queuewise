from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import Booking, Service, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "email", "user_type", "counter_name", "department", "is_staff")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("QueueWise", {"fields": ("user_type", "phone", "counter_name", "department")}),
    )


@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "department", "category", "fee", "mode", "is_priority", "counter")
    list_filter = ("department", "category", "mode", "is_priority")
    search_fields = ("name", "department")


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ("id", "token_number", "service_name", "booking_date", "slot_time", "status", "visitor_name")
    list_filter = ("status", "booking_date", "slot_time")
    search_fields = ("visitor_name", "visitor_phone", "service_name")
