import logging
import os

from config import settings


def get_logger(name: str = "appium-e2e") -> logging.Logger:
    log = logging.getLogger(name)
    if log.handlers:
        return log
    settings.LOG_DIR.mkdir(parents=True, exist_ok=True)
    log.setLevel(logging.INFO)
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    fh = logging.FileHandler(settings.LOG_DIR / f"tests-{os.getpid()}.log", encoding="utf-8")
    fh.setFormatter(fmt)
    log.addHandler(fh)
    return log
