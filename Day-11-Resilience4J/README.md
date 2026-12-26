# Day 11 — Circuit Breaker using Resilience4J

- Configured `courseServiceCB` with `failureRateThreshold: 50`, `slidingWindowSize: 5`, `waitDurationInOpenState: 10s`.
- Observes `CLOSED` -> `OPEN` -> `HALF_OPEN` state transitions and returns `courseFallback` when Course Service fails.
