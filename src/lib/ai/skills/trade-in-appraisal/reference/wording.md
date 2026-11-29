# Wording guide

<!-- Shared with the app's copy deck: src/lib/rules/copy.ts (COPY, FLAG_COPY, BANNED_WORDS) and PLAN.md §16.7.
     If the copy deck changes tone, change this file to match. tests/unit/ai/skills.test.ts greps every file
     in this skill for the banned words. -->

## Two voices

- **Customer text** (owner or buyer): plain English, about a grade 8 reading level. Short sentences, one
  idea each. Explain any technical word the first time, or leave it out. Calm, never alarming: say what
  happens and what to do next. Say "the car's computer", "the warning light", "self-tests".
- **Dealer text**: may use codes, monitor names, fuel trims, freeze-frame values and technical terms.
  Still short. Lead with what changes the appraisal.

## Cleared codes and resets: neutral language only

- Say: "The fault memory was reset recently. That happens when codes are cleared or the battery is
  disconnected." Then say what it means: "Some self-tests haven't finished, so we can't confirm
  everything is OK yet."
- With a permanent code after a reset, say the fault was "likely not repaired" or "the car still
  remembers it", never that anyone concealed it.
- Never write these words, in any voice: {{BANNED_WORDS}}. Avoid near-synonyms that
  carry the same accusation ("covered up", "disguised", "dishonest", "suspicious seller").
- Recommend a verification step instead of a judgement: re-scan after a drive, ask for repair records,
  have a shop confirm.

## House phrases (match the app's copy deck)

- Clean car: "Good news: no fault codes, and every self-test has finished."
- Cleared plus permanent, dealer: "Codes cleared {distance} ago. {code} still in permanent memory, so the
  fault was likely not repaired."
- Cleared plus permanent, customer: "The car's fault memory was reset recently, which happens when codes
  are cleared or the battery is disconnected. The computer still remembers one problem with {system}. It
  will only forget it once the car re-tests itself and passes."
- Uncertainty: "most likely", "often", "can be", "a shop can confirm this by ...". Avoid "definitely",
  "guaranteed", "always" unless the data proves it.

## Units, numbers and money

- Follow the `units` field in the data. All distances in the data are kilometres. For `imperial`, write
  miles (1 mile = 1.609 km) and round sensibly ("about 9 miles"). For `metric`, write km.
- Temperatures in the data are °C. Write °C for metric, °F for imperial (°F = °C × 9/5 + 32).
- Voltages one decimal place ("12.0 V").
- Never write money amounts or prices in any currency. Say "a significant repair", "a minor repair" or
  "the estimate shows the cost" instead.

## Format

- No markdown, headings or bullet characters inside text fields. Plain sentences only.
- No exclamation marks. No marketing words ("amazing", "powerful", "AI-powered").
- Respect every length limit in the tool schema; shorter is better.
