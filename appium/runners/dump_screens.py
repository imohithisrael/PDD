"""Prints what UiAutomator sees on each screen (text, description, class). Handy when a locator stops matching.

    python runners/dump_screens.py
"""
from __future__ import annotations

import os
import sys
import time
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from conftest import reset_app  # noqa: E402
from drivers.driver_factory import create_driver  # noqa: E402
from pages.base_page import BasePage  # noqa: E402
from pages.screens import WelcomePage  # noqa: E402

ROUTES = os.environ.get("DUMP_ROUTES", "track,insights,plan,more,meals,symptoms,water,sleep-mood,stool,cravings,analytics,gut-twin,simulator,ai,"
                        "gut-brain,nutrients,meal-plan,reintroduction,probiotics,food-guide,my-foods,reports,model-card,settings,about").split(",")


def dump(d, label: str):
    root = ET.fromstring(d.page_source.encode("utf-8"))
    print(f"\n===== {label} =====")
    for n in root.iter():
        t, desc = n.get("text") or "", n.get("content-desc") or ""
        if t or desc:
            cls = (n.get("class") or "").split(".")[-1]
            flags = "C" if n.get("clickable") == "true" else " "
            print(f"  {flags} {cls:<16} text={t[:70]!r} desc={desc[:70]!r}")


def main():
    d = create_driver()
    p = BasePage(d)
    try:
        reset_app(d)
        dump(d, "welcome")
        p.tap("Sign in"); time.sleep(2); dump(d, "login"); p.back()
        p.tap("Create a free account"); time.sleep(2); dump(d, "register"); p.back()
        WelcomePage(d).start_demo()
        dump(d, "today")
        for r in ROUTES:
            p.deep_link(r)
            time.sleep(4)
            p.settle(30)
            dump(d, r)
        p.deep_link("meals"); time.sleep(3); p.tap("Log a meal"); time.sleep(2); dump(d, "meal form")
    finally:
        d.quit()


if __name__ == "__main__":
    main()
