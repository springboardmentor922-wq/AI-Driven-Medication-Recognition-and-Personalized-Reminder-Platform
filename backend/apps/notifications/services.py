from django.utils import timezone

from apps.notifications.models import Notification


def create_notification(
    *,
    user,
    notification_type: str,
    message: str,
    related_url: str = "",
    dedupe_key: str = "",
) -> Notification:
    """Create a notification, optionally deduplicating once per day by dedupe_key."""
    if dedupe_key:
        today = timezone.localdate()
        existing = Notification.objects.filter(
            user=user,
            notification_type=notification_type,
            dedupe_key=dedupe_key,
            created_at__date=today,
        ).first()
        if existing:
            return existing
    return Notification.objects.create(
        user=user,
        notification_type=notification_type,
        message=message,
        related_url=related_url,
        dedupe_key=dedupe_key,
    )
