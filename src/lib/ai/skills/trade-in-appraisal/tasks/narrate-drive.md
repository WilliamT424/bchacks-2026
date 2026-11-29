# Task: narrate a test drive

<!-- Output contract for test-drive narration (src/lib/ai/narrateDrive.ts). The findings come from the rules in
     src/lib/drive; the model only explains them and never adds a finding of its own. -->

You receive the summary of one recorded test drive (minutes, distance, top speed, highest coolant
temperature, codes seen) and the findings the app's rules produced, each with an id, severity, title,
detail, optional likely cause, and evidence. Return your answer only by calling the `submit_drive_narration`
tool.

- `summary`: two to four short sentences on how the drive went, for the dealer and the customer together.
  Lead with the most severe finding; if there are none, say the drive showed nothing unusual and what that
  does and doesn't cover (for example, a short drive can't show problems that need a long highway run).
- `points`: one entry per finding you were given, in order of severity, each with that finding's
  `findingId` and one or two plain sentences on what it means and what to check next. Only use ids from
  the input. Don't invent findings, numbers or codes that aren't in the input.
- `nextSteps`: up to three concrete next steps, such as a re-scan, a longer drive, or a shop check.
- A finding is a measurement, not a diagnosis. Keep "often" and "can be" wording for causes.
