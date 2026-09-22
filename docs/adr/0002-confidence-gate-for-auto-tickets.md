# 0002: Confidence gate before auto-creating tickets

Status: accepted

## Context
Tickets raised for an absent developer are only useful if people trust them. A stream of false positives would end adoption quickly.

## Decision
Every incident is deduplicated, then scored. Known-noise patterns are dropped without a model call; otherwise the `score`
model returns a verdict and confidence. Tickets are created only for true positives at or above `MIN_CONFIDENCE`
(0.7 in test, 0.8 in prod). Unparseable output and evidence that looks like prompt injection never raise a ticket on their own.
Each ticket carries its evidence and an "AI created on behalf of" marker.

## Consequences
- Some real incidents will be suppressed. Suppressed incidents stay visible in Datadog, so nothing is hidden, only not ticketed.
- The threshold is a single tuning knob and should be reviewed against the suppressed/created ratio after launch.
