from rest_framework.permissions import BasePermission


class IsStaffMember(BasePermission):
    """Allows access only to authenticated QueueWise counter staff."""

    message = "Only counter staff members may perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, "user_type", None) == "staff"
        )
