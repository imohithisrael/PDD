from utils.case import case


@case("TC_REGR_000", "Regression", "App starts on the welcome screen", "Critical", "Fresh install", ["Launch the app"], "Welcome screen with 'Try the demo'")
def test_launch(signed_out):
    assert signed_out.has("Try the demo", timeout=30)
