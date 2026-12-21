from datetime import date
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Medicine,DosageSchedule
from .services import generate_doses_for_date

class PillSyncTests(TestCase):
    def setUp(self):
        self.user=User.objects.create_user(username="demo",password="StrongPass123!")
        self.client=APIClient()
        self.client.force_authenticate(self.user)
    def test_create_medicine(self):
        response=self.client.post("/api/medicines/",{"name":"Demo","strength":"500 mg"},format="json")
        self.assertEqual(response.status_code,201)
        self.assertEqual(Medicine.objects.filter(owner=self.user).count(),1)
    def test_generation_is_idempotent(self):
        med=Medicine.objects.create(owner=self.user,name="Demo")
        DosageSchedule.objects.create(medicine=med,times=["09:00"],start_date=date.today())
        self.assertEqual(generate_doses_for_date(date.today()),1)
        self.assertEqual(generate_doses_for_date(date.today()),0)
