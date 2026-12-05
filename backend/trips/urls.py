from django.urls import path

from trips import views

urlpatterns = [
    path("health/", views.HealthView.as_view(), name="health"),
    path("places/", views.PlaceSearchView.as_view(), name="places"),
    path("trips/plan/", views.TripPlanView.as_view(), name="trip-plan"),
    path("trips/heatmap/", views.HeatmapView.as_view(), name="trip-heatmap"),
]
