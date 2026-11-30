import getpass

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from accounts.models import Role, User


class Command(BaseCommand):
    help = "Create an admin user (run once for the first admin)."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--name", required=True)

    def handle(self, *args, **options):
        email = options["email"].lower()
        if User.objects.filter(email__iexact=email).exists():
            raise CommandError("A user with this email already exists.")

        password = getpass.getpass("Password (hidden): ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            raise CommandError("Passwords do not match.")
        if len(password) < 8:
            raise CommandError("Password must be at least 8 characters.")

        User.objects.create_user(
            email=email,
            password=password,
            full_name=options["name"],
            role=Role.objects.get(name="admin"),
            terms_accepted_at=timezone.now(),
        )
        self.stdout.write(self.style.SUCCESS(f"Admin created: {email}"))