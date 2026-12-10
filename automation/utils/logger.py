"""One log file per test worker, plus console output at INFO level."""
from __future__ import annotations

import logging
import os

from config.settings import LOG_DIR

_worker = os.environ.get("PYTEST_XDIST_WORKER", "main")


def get_logger(name: str = "e2e") -> logging.Logger:
    log = logging.getLogger(f"{name}.{_worker}")
    if log.handlers:
        return log
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    log.setLevel(logging.DEBUG)
    fmt = logging.Formatter("%(asctime)s %(levelname)-7s [%(name)s] %(message)s")
    fh = logging.FileHandler(LOG_DIR / f"execution-{_worker}.log", encoding="utf-8")
    fh.setFormatter(fmt)
    fh.setLevel(logging.DEBUG)
    log.addHandler(fh)
    return log
