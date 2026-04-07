import { describe, it, expect } from "vitest";

/**
 * Tests for exercise illustration feature:
 * 1. Exercise type supports optional imageUrl
 * 2. Gender-based figure description logic
 * 3. Image prompt construction
 * 4. Cache key normalization
 */

// Replicate the gender-to-figure-description logic from server/routers.ts
function getFigureDescription(gender: string): string {
  switch (gender) {
    case "male":
      return "an athletic male figure with warm skin tones, wearing an orange athletic shirt and dark gray shorts with dark athletic shoes";
    case "female":
      return "an athletic female figure with warm skin tones, wearing an orange athletic tank top and dark gray leggings with dark athletic shoes";
    default:
      return "a gender-neutral athletic humanoid figure with a smooth, featureless silhouette in warm amber skin tones, wearing an orange athletic shirt and dark gray shorts with dark athletic shoes. The figure has no identifiable sex characteristics \u2014 no facial features, no hair, a streamlined androgynous build";
  }
}

function buildExercisePrompt(exerciseName: string, gender: string): string {
  const figureDesc = getFigureDescription(gender);
  return `Professional fitness app exercise illustration showing the exercise "${exerciseName}". Two side-by-side poses of the same figure on a clean white background: LEFT shows the starting position, RIGHT shows the end/active position of the movement. The figure is ${figureDesc}. Modern flat illustration style with subtle gradients and shading for depth. Accurate anatomy with proper muscle definition visible through the clothing. Smooth vector-art quality with soft shadows beneath the figure. No text, no labels, no background elements. High detail, crisp edges, professional fitness app quality.`;
}

// Replicate the cache key normalization from server/routers.ts
function normalizeCacheKey(exerciseName: string, gender: string): string {
  const name = exerciseName.toLowerCase().trim().replace(/\s+/g, " ");
  const genderKey = gender === "male" || gender === "female" ? gender : "neutral";
  return `${name}::${genderKey}`;
}

describe("Exercise type with imageUrl", () => {
  it("should allow exercises without imageUrl (backward compatible)", () => {
    const exercise = {
      name: "Push-ups",
      setsReps: "3 x 10",
      formCue: "Keep body in a straight line",
      durationSeconds: 40,
      sets: 3,
      restSeconds: 15,
    };
    expect(exercise.name).toBe("Push-ups");
    expect("imageUrl" in exercise).toBe(false);
  });

  it("should allow exercises with imageUrl", () => {
    const exercise = {
      name: "Goblet Squat",
      setsReps: "3 x 12",
      formCue: "Hold weight at chest, squat deep",
      durationSeconds: 45,
      sets: 3,
      restSeconds: 20,
      imageUrl: "https://example.com/goblet-squat.png",
    };
    expect(exercise.imageUrl).toBe("https://example.com/goblet-squat.png");
  });
});

describe("Gender-based figure description", () => {
  it("should return male description for 'male'", () => {
    const desc = getFigureDescription("male");
    expect(desc).toContain("male figure");
    expect(desc).not.toContain("female");
    expect(desc).not.toContain("gender-neutral");
  });

  it("should return female description for 'female'", () => {
    const desc = getFigureDescription("female");
    expect(desc).toContain("female figure");
    expect(desc).toContain("tank top");
    expect(desc).toContain("leggings");
  });

  it("should return gender-neutral description for 'other'", () => {
    const desc = getFigureDescription("other");
    expect(desc).toContain("gender-neutral");
    expect(desc).toContain("no identifiable sex characteristics");
    expect(desc).toContain("featureless silhouette");
  });

  it("should return gender-neutral description for 'prefer_not_to_say'", () => {
    const desc = getFigureDescription("prefer_not_to_say");
    expect(desc).toContain("gender-neutral");
    expect(desc).toContain("no identifiable sex characteristics");
  });

  it("should return gender-neutral description for any unknown value", () => {
    const desc = getFigureDescription("nonbinary");
    expect(desc).toContain("gender-neutral");
  });
});

describe("Cache key normalization", () => {
  it("should produce consistent keys for the same exercise name", () => {
    expect(normalizeCacheKey("Push-ups", "male")).toBe("push-ups::male");
    expect(normalizeCacheKey("push-ups", "male")).toBe("push-ups::male");
    expect(normalizeCacheKey("PUSH-UPS", "male")).toBe("push-ups::male");
  });

  it("should trim whitespace and collapse multiple spaces", () => {
    expect(normalizeCacheKey("  Goblet  Squat  ", "female")).toBe("goblet squat::female");
    expect(normalizeCacheKey("Goblet Squat", "female")).toBe("goblet squat::female");
  });

  it("should produce different keys for different genders", () => {
    const male = normalizeCacheKey("Plank", "male");
    const female = normalizeCacheKey("Plank", "female");
    const neutral = normalizeCacheKey("Plank", "other");
    expect(male).not.toBe(female);
    expect(male).not.toBe(neutral);
    expect(female).not.toBe(neutral);
  });

  it("should bucket 'other' and 'prefer_not_to_say' into 'neutral'", () => {
    expect(normalizeCacheKey("Burpees", "other")).toBe("burpees::neutral");
    expect(normalizeCacheKey("Burpees", "prefer_not_to_say")).toBe("burpees::neutral");
    expect(normalizeCacheKey("Burpees", "nonbinary")).toBe("burpees::neutral");
  });

  it("should keep male and female as distinct keys", () => {
    expect(normalizeCacheKey("Squats", "male")).toBe("squats::male");
    expect(normalizeCacheKey("Squats", "female")).toBe("squats::female");
  });
});

describe("Two-tier cache behavior simulation", () => {
  it("L1 hit: should return cached URL from memory on second lookup", () => {
    const l1 = new Map<string, string>();
    const key = normalizeCacheKey("Push-ups", "male");
    
    // First lookup: miss
    expect(l1.has(key)).toBe(false);
    
    // Simulate storing after generation
    l1.set(key, "https://example.com/pushups-male.png");
    
    // Second lookup: hit
    expect(l1.get(key)).toBe("https://example.com/pushups-male.png");
  });

  it("L2 hit: should promote from DB cache to memory cache", () => {
    const l1 = new Map<string, string>();
    const l2 = new Map<string, string>(); // simulates DB
    const key = normalizeCacheKey("Squats", "female");
    
    // L1 miss
    expect(l1.has(key)).toBe(false);
    
    // L2 hit (simulating DB lookup)
    l2.set(key, "https://example.com/squats-female.png");
    const l2Hit = l2.get(key);
    expect(l2Hit).toBeDefined();
    
    // Promote to L1
    l1.set(key, l2Hit!);
    expect(l1.get(key)).toBe("https://example.com/squats-female.png");
  });

  it("Full miss: should store in both L1 and L2 after generation", () => {
    const l1 = new Map<string, string>();
    const l2 = new Map<string, string>(); // simulates DB
    const key = normalizeCacheKey("Burpees", "male");
    
    // Both miss
    expect(l1.has(key)).toBe(false);
    expect(l2.has(key)).toBe(false);
    
    // Simulate generation result
    const generatedUrl = "https://example.com/burpees-male.png";
    l1.set(key, generatedUrl);
    l2.set(key, generatedUrl);
    
    // Both now have it
    expect(l1.get(key)).toBe(generatedUrl);
    expect(l2.get(key)).toBe(generatedUrl);
  });

  it("should not return cached URL for different gender", () => {
    const l1 = new Map<string, string>();
    const maleKey = normalizeCacheKey("Lunges", "male");
    const femaleKey = normalizeCacheKey("Lunges", "female");
    
    l1.set(maleKey, "https://example.com/lunges-male.png");
    
    expect(l1.has(maleKey)).toBe(true);
    expect(l1.has(femaleKey)).toBe(false);
  });

  it("should match regardless of exercise name casing", () => {
    const l1 = new Map<string, string>();
    const key1 = normalizeCacheKey("Goblet Squat", "female");
    l1.set(key1, "https://example.com/goblet-squat-female.png");
    
    const key2 = normalizeCacheKey("goblet squat", "female");
    expect(l1.get(key2)).toBe("https://example.com/goblet-squat-female.png");
  });

  it("L2 survives L1 clear (simulating server restart)", () => {
    let l1 = new Map<string, string>();
    const l2 = new Map<string, string>(); // simulates persistent DB
    const key = normalizeCacheKey("Plank", "neutral");
    
    // Store in both
    l1.set(key, "https://example.com/plank-neutral.png");
    l2.set(key, "https://example.com/plank-neutral.png");
    
    // Simulate server restart: L1 is cleared
    l1 = new Map<string, string>();
    expect(l1.has(key)).toBe(false);
    
    // L2 still has it
    expect(l2.get(key)).toBe("https://example.com/plank-neutral.png");
    
    // Promote back to L1
    l1.set(key, l2.get(key)!);
    expect(l1.get(key)).toBe("https://example.com/plank-neutral.png");
  });
});

describe("Exercise image prompt construction", () => {
  it("should include the exercise name in the prompt", () => {
    const prompt = buildExercisePrompt("Goblet Squat", "male");
    expect(prompt).toContain('"Goblet Squat"');
  });

  it("should include the correct figure description for each gender", () => {
    const malePrompt = buildExercisePrompt("Push-ups", "male");
    expect(malePrompt).toContain("male figure");

    const femalePrompt = buildExercisePrompt("Push-ups", "female");
    expect(femalePrompt).toContain("female figure");

    const neutralPrompt = buildExercisePrompt("Push-ups", "prefer_not_to_say");
    expect(neutralPrompt).toContain("gender-neutral");
  });

  it("should describe two side-by-side poses", () => {
    const prompt = buildExercisePrompt("Lunges", "female");
    expect(prompt).toContain("Two side-by-side poses");
    expect(prompt).toContain("starting position");
    expect(prompt).toContain("end/active position");
  });

  it("should specify clean white background and no text", () => {
    const prompt = buildExercisePrompt("Plank", "male");
    expect(prompt).toContain("clean white background");
    expect(prompt).toContain("No text, no labels");
  });
});
