import requests
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .services import ForecastError, ProviderError, plan


class Trip(serializers.Serializer):
    origin = serializers.CharField(max_length=180)
    destination = serializers.CharField(max_length=180)
    departure = serializers.DateTimeField()
    interval = serializers.ChoiceField(choices=[10, 25, 50])
    load = serializers.IntegerField(min_value=0, max_value=1000000)


@api_view(["POST"])
def routes(request):
    trip = Trip(data=request.data)
    trip.is_valid(raise_exception=True)
    try:
        return Response({"routes": plan(**trip.validated_data)})
    except ProviderError as exc:
        headers = {"Retry-After": exc.retry_after} if exc.retry_after else None
        return Response(
            {"error": str(exc)},
            status=503 if exc.status == 429 else 502,
            headers=headers,
        )
    except ForecastError as exc:
        return Response({"error": str(exc)}, status=502)
    except (requests.RequestException, KeyError, IndexError, TypeError):
        return Response(
            {"error": "Routing or weather provider unavailable. Please retry."},
            status=502,
        )
    except LookupError as exc:
        return Response({"error": str(exc)}, status=404)
    except ValueError as exc:
        return Response({"error": str(exc)}, status=400)
