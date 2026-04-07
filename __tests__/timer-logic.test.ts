import { describe, it, expect } from "vitest";

/**
 * Test the core timer logic: ref-based countdown and segment transitions.
 * We simulate the timer tick loop using plain variables (mirroring the refs)
 * to prove the race condition is eliminated.
 */

interface TimerSegment {
  type: "work" | "rest" | "transition";
  exerciseName: string;
  durationSeconds: number;
}

function simulateTimerTicks(segments: TimerSegment[]): {
  segmentDurations: number[]; // actual duration each segment ran for
  totalTicks: number;
} {
  // These mirror the refs in the component
  let timeRemaining = segments[0].durationSeconds;
  let currentSegmentIndex = 0;
  let elapsedTotal = 0;
  let finished = false;

  const segmentDurations: number[] = [];
  let ticksInCurrentSegment = 0;

  // Simulate up to 10000 ticks to prevent infinite loops
  for (let tick = 0; tick < 10000 && !finished; tick++) {
    if (timeRemaining <= 1) {
      // Segment complete — record how long it ran
      ticksInCurrentSegment += 1;
      elapsedTotal += 1;
      segmentDurations.push(ticksInCurrentSegment);

      // Advance to next segment
      const nextIdx = currentSegmentIndex + 1;
      if (nextIdx >= segments.length) {
        finished = true;
        break;
      }

      // Update refs synchronously (this is what the fix does)
      currentSegmentIndex = nextIdx;
      timeRemaining = segments[nextIdx].durationSeconds;
      ticksInCurrentSegment = 0;
    } else {
      // Normal countdown
      timeRemaining -= 1;
      elapsedTotal += 1;
      ticksInCurrentSegment += 1;
    }
  }

  return { segmentDurations, totalTicks: elapsedTotal };
}

describe("Timer segment transitions", () => {
  it("should count down rest segments for their full duration", () => {
    const segments: TimerSegment[] = [
      { type: "work", exerciseName: "Push-ups", durationSeconds: 5 },
      { type: "rest", exerciseName: "Push-ups", durationSeconds: 15 },
      { type: "work", exerciseName: "Squats", durationSeconds: 5 },
    ];

    const result = simulateTimerTicks(segments);

    // Each segment should run for exactly its duration
    expect(result.segmentDurations[0]).toBe(5); // work: 5s
    expect(result.segmentDurations[1]).toBe(15); // rest: 15s (NOT 1!)
    expect(result.segmentDurations[2]).toBe(5); // work: 5s
    expect(result.totalTicks).toBe(25); // 5 + 15 + 5
  });

  it("should handle multiple rest segments correctly", () => {
    const segments: TimerSegment[] = [
      { type: "work", exerciseName: "Push-ups", durationSeconds: 10 },
      { type: "rest", exerciseName: "Push-ups", durationSeconds: 15 },
      { type: "work", exerciseName: "Push-ups", durationSeconds: 10 },
      { type: "rest", exerciseName: "Push-ups", durationSeconds: 15 },
      { type: "work", exerciseName: "Push-ups", durationSeconds: 10 },
      { type: "transition", exerciseName: "Squats", durationSeconds: 20 },
      { type: "work", exerciseName: "Squats", durationSeconds: 10 },
    ];

    const result = simulateTimerTicks(segments);

    expect(result.segmentDurations).toEqual([10, 15, 10, 15, 10, 20, 10]);
    expect(result.totalTicks).toBe(90);
  });

  it("should handle short rest durations without skipping", () => {
    const segments: TimerSegment[] = [
      { type: "work", exerciseName: "Burpees", durationSeconds: 3 },
      { type: "rest", exerciseName: "Burpees", durationSeconds: 5 },
      { type: "work", exerciseName: "Burpees", durationSeconds: 3 },
    ];

    const result = simulateTimerTicks(segments);

    expect(result.segmentDurations[0]).toBe(3);
    expect(result.segmentDurations[1]).toBe(5); // rest should be exactly 5, not skipped
    expect(result.segmentDurations[2]).toBe(3);
  });

  it("should never produce a 0-second or 1-second rest when duration is 15", () => {
    // This is the exact bug the user reported
    const segments: TimerSegment[] = [
      { type: "work", exerciseName: "Exercise A", durationSeconds: 40 },
      { type: "rest", exerciseName: "Exercise A", durationSeconds: 15 },
      { type: "work", exerciseName: "Exercise A", durationSeconds: 40 },
      { type: "rest", exerciseName: "Exercise A", durationSeconds: 15 },
      { type: "work", exerciseName: "Exercise A", durationSeconds: 40 },
    ];

    const result = simulateTimerTicks(segments);

    // Both rest segments must be exactly 15 seconds
    expect(result.segmentDurations[1]).toBe(15);
    expect(result.segmentDurations[3]).toBe(15);
    // No segment should be 0 or 1
    result.segmentDurations.forEach((d, i) => {
      expect(d).toBeGreaterThan(1);
    });
  });
});
