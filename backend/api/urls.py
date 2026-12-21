from django.urls import path
from .views import (
    BookingCancelView,
    BookingDetailView,
    BookingListCreateView,
    CounterDashboardView,
    CounterQueueListView,
    CounterQueueStatusView,
    CounterServiceDetailView,
    CounterServiceListCreateView,
    CustomTokenRefreshView,
    DepartmentListView,
    LoginView,
    LogoutView,
    ProfileView,
    RegisterView,
    ServiceAvailabilityView,
    ServiceDetailView,
    ServiceListView,
)

urlpatterns = [
    # Auth & users
    path("users/register/", RegisterView.as_view(), name="user-register"),
    path("users/login/", LoginView.as_view(), name="user-login"),
    path("users/logout/", LogoutView.as_view(), name="user-logout"),
    path("users/profile/", ProfileView.as_view(), name="user-profile"),
    path("token/", LoginView.as_view(), name="token-obtain-pair"),
    path("token/refresh/", CustomTokenRefreshView.as_view(), name="token-refresh"),

    # Public services & plain-array metadata
    path("departments/", DepartmentListView.as_view(), name="department-list"),
    path("services/", ServiceListView.as_view(), name="service-list"),
    path("services/<int:pk>/", ServiceDetailView.as_view(), name="service-detail"),
    path(
        "services/<int:pk>/availability/",
        ServiceAvailabilityView.as_view(),
        name="service-availability",
    ),

    # Citizen bookings
    path("bookings/", BookingListCreateView.as_view(), name="booking-list-create"),
    path("bookings/<int:pk>/", BookingDetailView.as_view(), name="booking-detail"),
    path("bookings/<int:pk>/cancel/", BookingCancelView.as_view(), name="booking-cancel"),

    # Staff counter endpoints
    path(
        "counter/services/",
        CounterServiceListCreateView.as_view(),
        name="counter-service-list-create",
    ),
    path(
        "counter/services/<int:pk>/",
        CounterServiceDetailView.as_view(),
        name="counter-service-detail",
    ),
    path("counter/queue/", CounterQueueListView.as_view(), name="counter-queue-list"),
    path(
        "counter/queue/<int:pk>/status/",
        CounterQueueStatusView.as_view(),
        name="counter-queue-status",
    ),
    path("counter/dashboard/", CounterDashboardView.as_view(), name="counter-dashboard"),
]
