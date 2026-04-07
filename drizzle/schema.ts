import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Persistent cache for AI-generated exercise illustrations.
 * Key: normalized exercise name + gender bucket (male/female/neutral).
 * Survives server restarts and deployments.
 */
export const exerciseImageCache = mysqlTable("exercise_image_cache", {
  id: int("id").autoincrement().primaryKey(),
  /** Normalized cache key: "exercise-name::gender" */
  cacheKey: varchar("cacheKey", { length: 512 }).notNull().unique(),
  /** The exercise name (original, for readability) */
  exerciseName: varchar("exerciseName", { length: 255 }).notNull(),
  /** Gender bucket: male, female, or neutral */
  gender: varchar("gender", { length: 16 }).notNull(),
  /** S3 URL of the generated illustration */
  imageUrl: text("imageUrl").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ExerciseImageCacheEntry = typeof exerciseImageCache.$inferSelect;
export type InsertExerciseImageCacheEntry = typeof exerciseImageCache.$inferInsert;
