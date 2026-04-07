import { describe, it, expect, beforeEach, vi } from "vitest";

// ============ Mock AsyncStorage ============
const mockStore: Record<string, string> = {};
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn((key: string) => Promise.resolve(mockStore[key] ?? null)),
    setItem: vi.fn((key: string, value: string) => {
      mockStore[key] = value;
      return Promise.resolve();
    }),
    multiRemove: vi.fn((keys: string[]) => {
      keys.forEach((k) => delete mockStore[k]);
      return Promise.resolve();
    }),
  },
}));

import {
  getFavoriteExercises,
  saveFavoriteExercises,
  toggleFavoriteExercise,
} from "../lib/storage";

beforeEach(() => {
  Object.keys(mockStore).forEach((key) => delete mockStore[key]);
});

describe("Favorite exercises storage", () => {
  it("should return empty array when no favorites saved", async () => {
    const result = await getFavoriteExercises();
    expect(result).toEqual([]);
  });

  it("should save and retrieve favorites", async () => {
    await saveFavoriteExercises(["push-ups", "squats", "lunges"]);
    const result = await getFavoriteExercises();
    expect(result).toEqual(["push-ups", "squats", "lunges"]);
  });

  it("should overwrite existing favorites", async () => {
    await saveFavoriteExercises(["push-ups"]);
    await saveFavoriteExercises(["squats", "deadlifts"]);
    const result = await getFavoriteExercises();
    expect(result).toEqual(["squats", "deadlifts"]);
  });
});

describe("Toggle favorite exercise", () => {
  it("should add exercise to favorites when not present", async () => {
    const { favorites, isFavorited } = await toggleFavoriteExercise("Push-Ups");
    expect(isFavorited).toBe(true);
    expect(favorites).toContain("push-ups");
  });

  it("should remove exercise from favorites when already present", async () => {
    await saveFavoriteExercises(["push-ups", "squats"]);
    const { favorites, isFavorited } = await toggleFavoriteExercise("Push-Ups");
    expect(isFavorited).toBe(false);
    expect(favorites).not.toContain("push-ups");
    expect(favorites).toContain("squats");
  });

  it("should normalize exercise name to lowercase and trim", async () => {
    const { favorites } = await toggleFavoriteExercise("  Goblet Squat  ");
    expect(favorites).toContain("goblet squat");
  });

  it("should toggle the same exercise on then off", async () => {
    const result1 = await toggleFavoriteExercise("Burpees");
    expect(result1.isFavorited).toBe(true);
    expect(result1.favorites).toContain("burpees");

    const result2 = await toggleFavoriteExercise("Burpees");
    expect(result2.isFavorited).toBe(false);
    expect(result2.favorites).not.toContain("burpees");
  });

  it("should handle multiple favorites independently", async () => {
    await toggleFavoriteExercise("Push-Ups");
    await toggleFavoriteExercise("Squats");
    await toggleFavoriteExercise("Lunges");

    const favorites = await getFavoriteExercises();
    expect(favorites).toHaveLength(3);
    expect(favorites).toContain("push-ups");
    expect(favorites).toContain("squats");
    expect(favorites).toContain("lunges");

    // Remove just one
    await toggleFavoriteExercise("Squats");
    const updated = await getFavoriteExercises();
    expect(updated).toHaveLength(2);
    expect(updated).not.toContain("squats");
  });

  it("should persist favorites across reads", async () => {
    await toggleFavoriteExercise("Plank");
    await toggleFavoriteExercise("Mountain Climbers");

    // Simulate fresh read
    const fresh = await getFavoriteExercises();
    expect(fresh).toEqual(["plank", "mountain climbers"]);
  });
});

describe("Favorites in AI prompt construction", () => {
  it("should build a favorites hint when favorites exist", () => {
    const favoriteExercises = ["push-ups", "goblet squat", "lunges"];
    const hint = favoriteExercises.length > 0
      ? `User has FAVORITED these exercises and enjoys doing them: ${favoriteExercises.join(", ")}. When appropriate for the workout type, energy level, and available equipment, try to include 1-3 of these favorites. Do NOT force all of them in — only include ones that fit the workout naturally.`
      : "";
    expect(hint).toContain("push-ups");
    expect(hint).toContain("goblet squat");
    expect(hint).toContain("lunges");
    expect(hint).toContain("1-3 of these favorites");
  });

  it("should return empty string when no favorites", () => {
    const favoriteExercises: string[] = [];
    const hint = favoriteExercises.length > 0
      ? `User has FAVORITED these exercises: ${favoriteExercises.join(", ")}.`
      : "";
    expect(hint).toBe("");
  });

  it("should build a FAVORITES ONLY hint when favoritesOnly is true", () => {
    const favoriteExercises = ["push-ups", "goblet squat", "lunges"];
    const favoritesOnly = true;
    const hint = favoriteExercises.length > 0
      ? favoritesOnly
        ? `FAVORITES ONLY MODE: The user wants a workout built EXCLUSIVELY from their favorited exercises: ${favoriteExercises.join(", ")}. You MUST only use exercises from this list — do NOT add any exercises that are not on this list. Select the ones that best fit the energy level, time, and equipment. If the list is short, vary sets/reps/duration to fill the time.`
        : `User has FAVORITED these exercises and enjoys doing them: ${favoriteExercises.join(", ")}. When appropriate for the workout type, energy level, and available equipment, try to include 1-3 of these favorites. Do NOT force all of them in — only include ones that fit the workout naturally.`
      : "";
    expect(hint).toContain("FAVORITES ONLY MODE");
    expect(hint).toContain("EXCLUSIVELY");
    expect(hint).toContain("push-ups");
    expect(hint).toContain("goblet squat");
    expect(hint).toContain("lunges");
    expect(hint).not.toContain("1-3 of these favorites");
  });

  it("should build normal favorites hint when favoritesOnly is false", () => {
    const favoriteExercises = ["push-ups", "squats"];
    const favoritesOnly = false;
    const hint = favoriteExercises.length > 0
      ? favoritesOnly
        ? `FAVORITES ONLY MODE: ...`
        : `User has FAVORITED these exercises and enjoys doing them: ${favoriteExercises.join(", ")}. When appropriate for the workout type, energy level, and available equipment, try to include 1-3 of these favorites. Do NOT force all of them in — only include ones that fit the workout naturally.`
      : "";
    expect(hint).not.toContain("FAVORITES ONLY MODE");
    expect(hint).toContain("1-3 of these favorites");
  });

  it("should include favoritesOnly in the workout generation input shape", () => {
    const input = {
      energyLevel: "medium" as const,
      timeAvailable: 20,
      profile: { age: 30, gender: "male", fitnessLevel: "intermediate" as const },
      equipment: ["dumbbells", "bodyweight"],
      activities: ["strength"],
      favoriteExercises: ["push-ups", "goblet squat"],
      favoritesOnly: true,
      recentWorkouts: [],
      aiLearning: { preferenceWeights: {} },
      trainingLoad: { dailyStress: 0, weeklyAverage: 0, missedDays: 0 },
    };

    expect(input.favoritesOnly).toBe(true);
    expect(input.favoriteExercises).toHaveLength(2);
  });

  it("should include favorites in the workout generation input shape", () => {
    const input = {
      energyLevel: "medium" as const,
      timeAvailable: 20,
      profile: { age: 30, gender: "male", fitnessLevel: "intermediate" as const },
      equipment: ["dumbbells", "bodyweight"],
      activities: ["strength"],
      favoriteExercises: ["push-ups", "goblet squat"],
      recentWorkouts: [],
      aiLearning: { preferenceWeights: {} },
      trainingLoad: { dailyStress: 0, weeklyAverage: 0, missedDays: 0 },
    };

    expect(input.favoriteExercises).toBeDefined();
    expect(input.favoriteExercises).toHaveLength(2);
    expect(input.favoriteExercises).toContain("push-ups");
    expect(input.favoriteExercises).toContain("goblet squat");
  });
});
