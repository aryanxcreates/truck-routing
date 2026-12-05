from typing import Any

from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView, exception_handler


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    return exception_handler(exc, context)


class HealthView(APIView):
    throttle_classes = ()

    def get(self, request: Request) -> Response:
        return Response({"status": "ok"})
