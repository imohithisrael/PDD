# Database schema

MongoDB through Mongoose. Every collection has `createdAt` and `updatedAt`. All private collections reference `users._id` through `userId` and are always queried with it.

## users
| Field | Type | Notes |
|---|---|---|
| name | String | required, up to 80 |
| email | String | required, unique, lower case |
| passwordHash | String | bcrypt, `select: false` so it is never returned |
| age | Number | 5 to 120, optional |
| body.heightCm, body.weightKg | Number | optional, used for BMI and a water goal suggestion |
| body.activityLevel | String | sedentary, light, moderate, active |
| preferences.foodPreferences | [String] | |
| preferences.mealSchedule | { breakfast, lunch, dinner } | HH:MM strings |
| preferences.timezone | String | default Asia/Kolkata, used to work out calendar days |
| preferences.language | String | en, ta, hi (extra food names) |
| dietaryProfile.dietType | String | vegetarian, eggetarian, non-vegetarian, vegan, jain, no-preference |
| dietaryProfile.restrictions, goals | [String] | |
| settings.onboardingComplete | Boolean | |
| isDemo | Boolean | marks the synthetic demo account |

## meals
| Field | Type | Notes |
|---|---|---|
| userId | ObjectId | index with mealTime |
| foodItems | [FoodItem] | at least one |
| foodItems.foodId | String | catalogue id, empty for custom foods |
| foodItems.name, quantity, unit, servings | | unit is serving, g, ml, piece or cup |
| foodItems.tags, plants | [String] | copied from the catalogue so history survives catalogue edits |
| foodItems.fodmap, fat, spice | Number | copied from the catalogue |
| foodItems.nutrition | object | kcal, protein, iron, fibre, calcium, vitamin C, `isEstimate` |
| mealCategory | String | breakfast, lunch, dinner, snack, beverage |
| portionSize | String | small, medium, large |
| mealTime | Date | not more than a day in the future |
| eatingSpeed | String | slow, normal, fast |
| nutritionalEstimates | object | totals of the items |
| mealScore | Number | 0 to 100, see services/mealScore.ts |
| notes | String | up to 500 |

## symptoms
`userId`, `symptomType` (lower case, up to 60), `severity` (1 to 10), `date`, `durationMinutes`, `associatedMealId` (must belong to the same user; cleared if the meal is deleted), `notes`. Index: userId + date.

## hydrationlogs
`userId`, `quantity`, `unit` (ml or l), `quantityMl` (1 to 5000, worked out by the API so totals are simple sums), `recordedAt`.

## sleeplogs
`userId`, `sleepDuration` (0 to 24 h), `sleepQuality` (1 to 5), `bedtime`, `wakeTime`, `recordedAt` (the morning the sleep counts for).

## moodlogs
`userId`, `mood` (1 to 5), `stressLevel` (1 to 10), `notes`, `recordedAt`.

## stoollogs
`userId`, `bristolType` (1 to 7), `frequency` (1 to 30), `colour` (brown, light-brown, dark-brown, yellow, green, pale, black, red), `notes`, `recordedAt`.

## cravinglogs
`userId`, `craving` (sweet, salty, spicy, fried, caffeine, dairy, other), `intensity` (1 to 5), `trigger` (hunger, stress, boredom, tiredness, habit, social, other), `gaveIn`, `notes`, `recordedAt`.

## gutscores
`userId`, `score` (null when there is not enough data), `category`, `factorScores` (seven factors with weight, value, points, detail), `inputs` (everything the score was calculated from), `recommendations`, `scoringVersion`, `windowDays`, `dataCoverage`, `calculationDate`, `day`. Unique index on userId + day + scoringVersion, so there is one snapshot per day per version.

## predictions
`userId`, `predictionType` (food-reaction, digestion-analysis, bloating-analysis, ibs-risk, personalised-insights), `inputSnapshot`, `output`, `contributingFactors`, `modelVersion`, `method` (rule-based, ml-model, statistical, combined), `generatedAt`.

## userinsights
`userId`, `insightType` (food-association, gut-brain-correlation), `description`, `evidence`, `observationPeriod { from, to }`, `generatedAt`.

## reports
`userId`, `reportType` (nine types), `format` (pdf, csv), `dateRange { from, to }`, `generatedAt`, `metadata` (title and summary numbers). The file is rebuilt from records when downloaded.

## userpreferences
`userId` (unique), `theme`, `units`, `notificationPreferences`, `dashboardPreferences { hydrationGoalMl, defaultRangeDays }`.

## challenges
`userId`, `foodId`, `foodName`, `status` (active, completed, stopped), `startDate`, `days [{ day, servings, eatenAt, symptomScore, notes }]`, `verdict`, `verdictNote`, `completedAt`.

## refreshtokens, passwordresets
`userId`, `tokenHash` (SHA-256, unique), `expiresAt` (TTL index), `revokedAt` or `usedAt`.

## contactmessages
`name`, `email`, `message`.
