import os
from pathlib import Path

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
application = get_wsgi_application()

if frontend_path := os.getenv("AEROVANE_FRONTEND"):
    from whitenoise import WhiteNoise

    frontend = Path(frontend_path).resolve()
    if not (frontend / "index.html").is_file():
        raise RuntimeError(
            "AEROVANE_FRONTEND must point to the built frontend directory."
        )
    application = WhiteNoise(application, root=str(frontend), index_file=True)
