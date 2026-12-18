from django.urls import path
from .views import routes

urlpatterns = [path("api/routes/", routes)]
