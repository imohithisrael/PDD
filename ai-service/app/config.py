import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SAVED_MODELS_DIR = Path(os.environ.get("SAVED_MODELS_DIR", BASE_DIR / "saved_models"))
DATASETS_DIR = Path(os.environ.get("DATASETS_DIR", BASE_DIR / "datasets"))
# When set, every request except /health must send the same value in the X-Service-Key header.
SERVICE_KEY = os.environ.get("AI_SERVICE_KEY", "")
# The Docker image sets AI_REQUIRE_KEY=true, so a deployed service refuses to start without a key
# instead of quietly accepting requests from anyone. Plain `python app.py` for local work does not.
REQUIRE_KEY = os.environ.get("AI_REQUIRE_KEY", "false").lower() == "true"

DISCLAIMER = (
    "GutGenome is an educational and experimental digestive wellness tracking platform. Its calculations, "
    "recommendations and predictions are not clinically validated and must not be used to diagnose, treat or "
    "prevent medical conditions. Consult a qualified healthcare professional for medical advice."
)
