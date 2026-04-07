import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { invokeLLM } from "./_core/llm";
import { generateImage } from "./_core/imageGeneration";
import { getCachedExerciseImage, setCachedExerciseImage } from "./db";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  workout: router({
    generate: publicProcedure
      .input(
        z.object({
          energyLevel: z.enum(["low", "medium", "high"]),
          timeAvailable: z.number().int().min(10).max(30),
          profile: z.object({
            age: z.number(),
            gender: z.string(),
            fitnessLevel: z.enum(["beginner", "intermediate", "advanced"]),
          }),
          generateImages: z.boolean().optional(),
          equipment: z.array(z.string()),
          activities: z.array(z.string()),
          favoriteExercises: z.array(z.string()).optional(),
          favoritesOnly: z.boolean().optional(),
          recentWorkouts: z.array(
            z.object({
              type: z.string(),
              date: z.string(),
              duration: z.number(),
            })
          ),
          aiLearning: z.object({
            preferenceWeights: z.record(z.string(), z.number()),
          }),
          trainingLoad: z.object({
            dailyStress: z.number(),
            weeklyAverage: z.number(),
            missedDays: z.number(),
          }),
        })
      )
      .mutation(async ({ input }) => {
        const {
          energyLevel,
          timeAvailable,
          profile,
          equipment,
          activities,
          favoriteExercises,
          favoritesOnly,
          recentWorkouts,
          aiLearning,
          trainingLoad,
        } = input;

        // Build the prompt for the LLM
        const recentTypes = recentWorkouts.map((w) => w.type);
        const avoidTypes = recentTypes.length > 0
          ? `AVOID these workout types (done recently): ${recentTypes.join(", ")}.`
          : "";

        const preferredActivities = Object.entries(aiLearning.preferenceWeights)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 3)
          .map(([type]) => type);

        const preferenceHint = preferredActivities.length > 0
          ? `User tends to prefer: ${preferredActivities.join(", ")}.`
          : "";

        const favoritesHint = favoriteExercises && favoriteExercises.length > 0
          ? favoritesOnly
            ? `FAVORITES ONLY MODE: The user wants a workout built EXCLUSIVELY from their favorited exercises: ${favoriteExercises.join(", ")}. You MUST only use exercises from this list — do NOT add any exercises that are not on this list. Select the ones that best fit the energy level, time, and equipment. If the list is short, vary sets/reps/duration to fill the time.`
            : `User has FAVORITED these exercises and enjoys doing them: ${favoriteExercises.join(", ")}. When appropriate for the workout type, energy level, and available equipment, try to include 1-3 of these favorites. Do NOT force all of them in — only include ones that fit the workout naturally.`
          : "";

        let intensityGuidance = "";
        if (trainingLoad.weeklyAverage > 25) {
          intensityGuidance = "User has been training hard this week. Consider a lighter session.";
        }
        if (trainingLoad.missedDays >= 3) {
          intensityGuidance = "User has missed several days. Ease them back in gently.";
        }

        const systemPrompt = `You are a fitness coach AI. Generate a single workout plan as JSON.

RULES:
- Keep instructions extremely simple, clear, and short
- Each exercise description should be ONE short sentence for form cue
- Match the workout to the user's energy level, time, fitness level, and available equipment
- For "low" energy: gentle, recovery-focused (yoga, stretching, easy walk)
- For "medium" energy: moderate intensity (light strength, moderate cardio)
- For "high" energy: intense (HIIT, heavy strength, sprints)
- Duration must fit within ${timeAvailable} minutes
- Only use equipment the user has
${avoidTypes}
${preferenceHint}
${intensityGuidance}
${favoritesHint}

Return ONLY valid JSON with this exact structure:
{
  "type": "string (workout category like 'yoga', 'hiit', 'strength', 'cardio', 'stretching', 'core', 'bodyweight')",
  "title": "string (catchy short workout name, 3-5 words)",
  "exercises": [
    {
      "name": "string (exercise name)",
      "setsReps": "string (e.g. '3 x 10' or '30 seconds' or '2 minutes')",
      "formCue": "string (one short sentence about form)",
      "durationSeconds": "number (seconds per set, e.g. 40 for timed exercises, or estimate 3-5 sec per rep for rep-based)",
      "sets": "number (number of sets, e.g. 3)",
      "restSeconds": "number (rest between sets in seconds, 10-30 depending on intensity)"
    }
  ]
}

TIMING RULES:
- The total of all (durationSeconds * sets) + rest times MUST fit within ${timeAvailable} minutes
- For timed exercises (e.g. plank, wall sit): durationSeconds = the hold time
- For rep-based exercises: estimate ~4 seconds per rep (e.g. 10 reps = 40 seconds)
- Include 15-30 second rest between sets (shorter for low intensity, longer for high)
- Include 4-8 exercises depending on time available. No warm-up or cool-down unless it IS the workout type.`;

        const userMessage = `Generate a ${timeAvailable}-minute workout for:
- Age: ${profile.age}, Gender: ${profile.gender}
- Fitness Level: ${profile.fitnessLevel}
- Energy Level: ${energyLevel}
- Available Equipment: ${equipment.join(", ") || "bodyweight only"}
- Preferred Activities: ${activities.join(", ") || "any"}`;

        try {
          const response = await invokeLLM({
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userMessage },
            ],
            response_format: { type: "json_object" },
          });

          const content = response.choices[0]?.message?.content;
          if (!content || typeof content !== "string") {
            throw new Error("No content in LLM response");
          }

          const parsed = JSON.parse(content);

          // Validate the response structure
          const result = {
            type: String(parsed.type || "general"),
            title: String(parsed.title || "Quick Workout"),
            exercises: Array.isArray(parsed.exercises)
              ? parsed.exercises.map((e: any) => ({
                  name: String(e.name || "Exercise"),
                  setsReps: String(e.setsReps || e.sets_reps || "1 set"),
                  formCue: String(e.formCue || e.form_cue || "Focus on form"),
                  durationSeconds: Number(e.durationSeconds || e.duration_seconds || 40),
                  sets: Number(e.sets || 1),
                  restSeconds: Number(e.restSeconds || e.rest_seconds || 15),
                }))
              : [],
          };

          // Generate exercise illustrations if requested
          if (input.generateImages !== false) {
            try {
              const illustratedExercises = await generateExerciseImages(
                result.exercises,
                profile.gender
              );
              result.exercises = illustratedExercises;
            } catch (imgError) {
              console.error("Exercise image generation failed (non-fatal):", imgError);
              // Continue without images — exercises still have all other data
            }
          }

          return result;
        } catch (error) {
          console.error("LLM workout generation failed:", error);
          // Fallback workout
          return generateFallbackWorkout(energyLevel, timeAvailable, equipment, profile.fitnessLevel);
        }
      }),
  }),
});

// ============ Exercise Image Cache (Two-Tier: L1 Memory + L2 Database) ============

/**
 * L1: In-memory cache for exercise illustrations.
 * Provides instant lookups within the same server process.
 * Populated from L2 (database) on cache miss, so it warms up over time.
 */
const memoryCache = new Map<string, string>();

/** Normalize an exercise name for cache lookup (lowercase, trimmed, collapsed whitespace). */
function normalizeCacheKey(exerciseName: string, gender: string): string {
  const name = exerciseName.toLowerCase().trim().replace(/\s+/g, " ");
  // Map non-standard genders to "neutral" so they share the same cache bucket
  const genderKey = gender === "male" || gender === "female" ? gender : "neutral";
  return `${name}::${genderKey}`;
}

/** Get the figure description string based on user gender. */
function getFigureDescForGender(gender: string): string {
  switch (gender) {
    case "male":
      return "an athletic male figure with warm skin tones, wearing an orange athletic shirt and dark gray shorts with dark athletic shoes";
    case "female":
      return "an athletic female figure with warm skin tones, wearing an orange athletic tank top and dark gray leggings with dark athletic shoes";
    default:
      return "a gender-neutral athletic humanoid figure with a smooth, featureless silhouette in warm amber skin tones, wearing an orange athletic shirt and dark gray shorts with dark athletic shoes. The figure has no identifiable sex characteristics \u2014 no facial features, no hair, a streamlined androgynous build";
  }
}

/**
 * Generate exercise illustrations in parallel using AI image generation.
 * Two-tier cache: L1 (in-memory Map) → L2 (database) → generate new.
 * On hit at any level, the result is promoted to L1 for future instant access.
 */
async function generateExerciseImages(
  exercises: Array<{
    name: string;
    setsReps: string;
    formCue: string;
    durationSeconds: number;
    sets: number;
    restSeconds: number;
    imageUrl?: string;
  }>,
  gender: string
): Promise<typeof exercises> {
  const figureDesc = getFigureDescForGender(gender);
  const genderKey = gender === "male" || gender === "female" ? gender : "neutral";

  const imagePromises = exercises.map(async (exercise) => {
    const cacheKey = normalizeCacheKey(exercise.name, gender);

    // L1: Check in-memory cache
    const l1Hit = memoryCache.get(cacheKey);
    if (l1Hit) {
      console.log(`[ImageCache] L1 HIT for "${exercise.name}" (${gender})`);
      return { ...exercise, imageUrl: l1Hit };
    }

    // L2: Check database cache
    const l2Hit = await getCachedExerciseImage(cacheKey);
    if (l2Hit) {
      console.log(`[ImageCache] L2 HIT for "${exercise.name}" (${gender}), promoting to L1`);
      memoryCache.set(cacheKey, l2Hit);
      return { ...exercise, imageUrl: l2Hit };
    }

    // Cache miss at both levels — generate a new image
    console.log(`[ImageCache] MISS for "${exercise.name}" (${gender}), generating...`);
    try {
      const prompt = `Professional fitness app exercise illustration showing the exercise "${exercise.name}". Two side-by-side poses of the same figure on a clean white background: LEFT shows the starting position, RIGHT shows the end/active position of the movement. The figure is ${figureDesc}. Modern flat illustration style with subtle gradients and shading for depth. Accurate anatomy with proper muscle definition visible through the clothing. Smooth vector-art quality with soft shadows beneath the figure. No text, no labels, no background elements. High detail, crisp edges, professional fitness app quality.`;

      const { url } = await generateImage({ prompt });
      if (url) {
        // Store in both L1 and L2
        memoryCache.set(cacheKey, url);
        await setCachedExerciseImage(cacheKey, exercise.name, genderKey, url);
        console.log(`[ImageCache] Stored "${exercise.name}" (${gender}) in L1+L2 → ${url.slice(0, 60)}...`);
      }
      return { ...exercise, imageUrl: url };
    } catch (err) {
      console.error(`Image generation failed for "${exercise.name}":`, err);
      return exercise; // Return exercise without image on failure
    }
  });

  return Promise.all(imagePromises);
}

function generateFallbackWorkout(
  energy: string,
  duration: number,
  equipment: string[],
  level: string
) {
  const workouts: Record<string, any> = {
    low: {
      type: "stretching",
      title: "Gentle Recovery Flow",
      exercises: [
        { name: "Cat-Cow Stretch", setsReps: "10 reps", formCue: "Move slowly with your breath", durationSeconds: 40, sets: 1, restSeconds: 10 },
        { name: "Child's Pose", setsReps: "60 seconds", formCue: "Relax your hips back toward heels", durationSeconds: 60, sets: 1, restSeconds: 10 },
        { name: "Standing Forward Fold", setsReps: "45 seconds", formCue: "Bend knees slightly, let head hang", durationSeconds: 45, sets: 1, restSeconds: 10 },
        { name: "Seated Spinal Twist", setsReps: "30 sec each side", formCue: "Sit tall, twist from your mid-back", durationSeconds: 30, sets: 2, restSeconds: 10 },
        { name: "Supine Figure Four", setsReps: "45 sec each side", formCue: "Keep lower back on the floor", durationSeconds: 45, sets: 2, restSeconds: 10 },
      ],
    },
    medium: {
      type: "bodyweight",
      title: "Balanced Body Burn",
      exercises: [
        { name: "Jumping Jacks", setsReps: "2 x 30 seconds", formCue: "Land softly on the balls of your feet", durationSeconds: 30, sets: 2, restSeconds: 15 },
        { name: "Bodyweight Squats", setsReps: "3 x 12", formCue: "Push knees out, chest up", durationSeconds: 45, sets: 3, restSeconds: 20 },
        { name: "Push-ups", setsReps: "3 x 8", formCue: "Keep body in a straight line", durationSeconds: 35, sets: 3, restSeconds: 20 },
        { name: "Reverse Lunges", setsReps: "3 x 10 each leg", formCue: "Step back, lower knee toward floor", durationSeconds: 40, sets: 3, restSeconds: 20 },
        { name: "Plank Hold", setsReps: "3 x 30 seconds", formCue: "Squeeze glutes, don't let hips sag", durationSeconds: 30, sets: 3, restSeconds: 15 },
        { name: "Mountain Climbers", setsReps: "2 x 20", formCue: "Drive knees to chest quickly", durationSeconds: 30, sets: 2, restSeconds: 15 },
      ],
    },
    high: {
      type: "hiit",
      title: "Full Throttle HIIT",
      exercises: [
        { name: "Burpees", setsReps: "3 x 10", formCue: "Explosive jump at the top", durationSeconds: 40, sets: 3, restSeconds: 20 },
        { name: "Jump Squats", setsReps: "3 x 12", formCue: "Land soft, immediately drop into next squat", durationSeconds: 45, sets: 3, restSeconds: 20 },
        { name: "Push-up to Shoulder Tap", setsReps: "3 x 8", formCue: "Minimize hip rotation on the tap", durationSeconds: 35, sets: 3, restSeconds: 20 },
        { name: "High Knees", setsReps: "3 x 30 seconds", formCue: "Drive knees above hip height", durationSeconds: 30, sets: 3, restSeconds: 15 },
        { name: "Tuck Jumps", setsReps: "3 x 8", formCue: "Pull knees to chest at peak", durationSeconds: 30, sets: 3, restSeconds: 25 },
        { name: "Plank Jacks", setsReps: "3 x 15", formCue: "Keep core tight, jump feet in and out", durationSeconds: 35, sets: 3, restSeconds: 15 },
      ],
    },
  };

  return workouts[energy] || workouts.medium;
}

export type AppRouter = typeof appRouter;
