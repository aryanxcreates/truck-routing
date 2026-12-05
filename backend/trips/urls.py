from django.urls import path

from trips import views

urlpatterns = [
    path("health/", views.HealthView.as_view(), name="health"),
]
