import { sqliteTable, text, integer, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";
export const users = sqliteTable("users", {
  id: text("id").primaryKey(), email: text("email").notNull(),
  name: text("name").notNull(),
  nameKana: text("name_kana").notNull().default(""),
  preferHiragana: integer("prefer_hiragana").notNull().default(0),
  location: text("location").notNull().default(""),
  role: text("role").notNull().default("participant"),
  createdAt: text("created_at").notNull(),
  pinHash: text("pin_hash").notNull().default(""),
  pinSalt: text("pin_salt").notNull().default(""),
  pinFailedAttempts: integer("pin_failed_attempts").notNull().default(0),
  pinLockedUntilMs: integer("pin_locked_until_ms").notNull().default(0),
});
export const entries = sqliteTable("entries", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  planned: integer("planned", { mode: "boolean" }).notNull().default(false),
  attended: text("attended").notNull().default("unset"),
  health: text("health").notNull().default(""),
  healthScore: integer("health_score"),
  symptomCategory: text("symptom_category").notNull().default(""),
  symptomDetail: text("symptom_detail").notNull().default(""),
  wantsInterview: integer("wants_interview").notNull().default(0),
  healthSource: text("health_source").notNull().default(""),
  comment: text("comment").notNull().default(""),
  updatedAt: text("updated_at").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.date] })]);

export const guestEntries = sqliteTable("guest_entries", {
  id: text("id").primaryKey(),
  date: text("date").notNull(),
  name: text("name").notNull(),
  planned: integer("planned", { mode: "boolean" }).notNull().default(true),
  attended: text("attended").notNull().default("unset"),
  updatedAt: text("updated_at").notNull(),
}, (table) => [uniqueIndex("guest_entries_date_name_unique").on(table.date, table.name)]);
