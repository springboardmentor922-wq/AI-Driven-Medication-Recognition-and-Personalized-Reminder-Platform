from django.conf import settings
from django.db import models

from apps.medicines.models import Medicine


class MedicineStock(models.Model):
    """Remaining quantity tracking for each patient medicine."""

    medicine = models.OneToOneField(
        Medicine,
        on_delete=models.CASCADE,
        related_name="stock",
    )
    quantity_remaining = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    unit = models.CharField(max_length=32, default="tablets")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "medicine_stock"

    def __str__(self) -> str:
        return f"{self.medicine.medicine_name}: {self.quantity_remaining} {self.unit}"


class StockAdjustment(models.Model):
    """Audit log for stock consumption on taken doses and manual refills/adjustments."""

    stock = models.ForeignKey(
        MedicineStock,
        on_delete=models.CASCADE,
        related_name="adjustments",
    )
    delta = models.DecimalField(max_digits=8, decimal_places=2)
    reason = models.CharField(max_length=255)
    adjusted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "stock_adjustments"
        ordering = ["-created_at"]
