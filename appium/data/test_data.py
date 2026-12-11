"""Test data: screens and the text each must show, inputs for validation tests, foods for search."""

# route -> (header title, text that proves the screen loaded with its content)
SCREENS = {
    "track": ("Track", "Quick water"),
    "insights": ("Insights", "Food reaction simulator"),
    "plan": ("Plan", "Meal planner"),
    "more": ("More", "Profile and settings"),
    "meals": ("Meals", "Log a meal"),
    "symptoms": ("Symptoms", "Log a symptom"),
    "water": ("Water", "Add water"),
    "sleep-mood": ("Sleep and mood", "Log sleep"),
    "stool": ("Stool", "Log a bowel movement"),
    "cravings": ("Cravings", "Log a craving"),
    "analytics": ("Analytics", "Meals per day"),
    "gut-twin": ("Digital Gut Twin", "Data completeness"),
    "simulator": ("Food reaction simulator", "Foods in the meal"),
    "ai": ("AI centre", "Digestion comfort"),
    "gut-brain": ("Gut-brain", "Take a break"),
    "nutrients": ("Nutrients", "Dietary diversity"),
    "meal-plan": ("Meal planner", "Another plan"),
    "reintroduction": ("Reintroduction", "Start a challenge"),
    "probiotics": ("Probiotic foods", "Probiotic foods"),
    "food-guide": ("Food guide", "Type of food: ", ),
    "my-foods": ("My foods", "Save a food"),
    "reports": ("Reports", "New report"),
    "model-card": ("Model card", "Feature importance"),
    "settings": ("Profile and settings", "Save profile"),
}
PUBLIC_SCREENS = {
    "about": ("About GutGenome", "About GutGenome"),
    "privacy": ("Privacy policy", "Privacy policy"),
    "terms": ("Terms and conditions", "Terms and conditions"),
    "login": ("Sign in", "Forgot your password?"),
    "register": ("Create your account", "Create account"),
    "forgot-password": ("Reset your password", "Send reset link"),
}
TABS = ["Today", "Track", "Insights", "Plan", "More"]
TAB_TITLES = {"Today": "Mood and stress", "Track": "Quick water", "Insights": "Analytics", "Plan": "Meal planner", "More": "Profile and settings"}

BAD_EMAILS = ["plainaddress", "no-at-sign.com", "a@b", "@example.com", "user@", "user name@example.com", "user@@example.com", "   "]
WEAK_PASSWORDS = [("short1", "Use at least 8 characters"), ("onlyletters", "Include at least one number"), ("12345678", "Include at least one letter")]
FOODS = [("idli", "Idli"), ("dosa", "Plain dosa"), ("sambar", "Sambar"), ("curd rice", "Curd rice"), ("poha", "Poha"), ("rajma", "Rajma"),
         ("chai", "Masala chai"), ("banana", "Banana"), ("pongal", "Ven pongal"), ("rasam", "Rasam")]
