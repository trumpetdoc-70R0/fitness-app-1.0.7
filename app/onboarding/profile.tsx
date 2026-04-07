import { Text, View, Pressable, ScrollView, StyleSheet, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useState, useMemo } from "react";
import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";
import * as Haptics from "expo-haptics";
import type { Gender, FitnessLevel } from "@/lib/storage";
import { calculateAgeFromBirthday } from "@/lib/storage";
import { useApp } from "@/lib/app-context";

const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

const FITNESS_LEVELS: { value: FitnessLevel; label: string; desc: string }[] = [
  { value: "beginner", label: "Beginner", desc: "New to exercise or returning after a long break" },
  { value: "intermediate", label: "Intermediate", desc: "Exercise regularly, comfortable with most movements" },
  { value: "advanced", label: "Advanced", desc: "Experienced athlete, ready for intense workouts" },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function getDaysInMonth(month: number, year: number): number {
  return new Date(year, month, 0).getDate();
}

export default function ProfileSetupScreen() {
  const router = useRouter();
  const colors = useColors();
  const { updateProfile } = useApp();

  const currentYear = new Date().getFullYear();

  const [birthMonth, setBirthMonth] = useState<number | null>(null);
  const [birthDay, setBirthDay] = useState<number | null>(null);
  const [birthYear, setBirthYear] = useState<number | null>(null);
  const [gender, setGender] = useState<Gender | null>(null);
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel | null>(null);

  // Show pickers
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(false);

  const daysInMonth = useMemo(() => {
    if (birthMonth && birthYear) return getDaysInMonth(birthMonth, birthYear);
    if (birthMonth) return getDaysInMonth(birthMonth, currentYear);
    return 31;
  }, [birthMonth, birthYear, currentYear]);

  // Reset day if it exceeds the days in the selected month
  if (birthDay && birthDay > daysInMonth) {
    setBirthDay(null);
  }

  const birthdayString = useMemo(() => {
    if (birthMonth && birthDay && birthYear) {
      const m = String(birthMonth).padStart(2, "0");
      const d = String(birthDay).padStart(2, "0");
      return `${birthYear}-${m}-${d}`;
    }
    return null;
  }, [birthMonth, birthDay, birthYear]);

  const calculatedAge = useMemo(() => {
    if (!birthdayString) return null;
    const age = calculateAgeFromBirthday(birthdayString);
    return age >= 0 && age < 120 ? age : null;
  }, [birthdayString]);

  const isValid = calculatedAge !== null && calculatedAge > 0 && calculatedAge < 120 && gender && fitnessLevel;

  const handleNext = async () => {
    if (!isValid || !gender || !fitnessLevel || !birthdayString || calculatedAge === null) return;
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    await updateProfile({
      age: calculatedAge,
      gender,
      fitnessLevel,
      onboardingComplete: false,
      createdAt: new Date().toISOString(),
      birthday: birthdayString,
    });
    router.push("/onboarding/equipment" as any);
  };

  const years: number[] = [];
  for (let y = currentYear - 13; y >= currentYear - 100; y--) {
    years.push(y);
  }

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.stepLabel, { color: colors.primary }]}>Step 1 of 3</Text>
        <Text style={[styles.title, { color: colors.foreground }]}>About You</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          Help us personalize your workouts
        </Text>

        {/* Birthday Input */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Birthday</Text>
          <View style={styles.dateRow}>
            {/* Month */}
            <Pressable
              onPress={() => {
                setShowMonthPicker(!showMonthPicker);
                setShowDayPicker(false);
                setShowYearPicker(false);
              }}
              style={({ pressed }) => [
                styles.dateField,
                styles.dateFieldMonth,
                {
                  backgroundColor: colors.surface,
                  borderColor: showMonthPicker ? colors.primary : colors.border,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={[styles.dateFieldText, { color: birthMonth ? colors.foreground : colors.muted }]}>
                {birthMonth ? MONTHS[birthMonth - 1] : "Month"}
              </Text>
            </Pressable>

            {/* Day */}
            <Pressable
              onPress={() => {
                setShowDayPicker(!showDayPicker);
                setShowMonthPicker(false);
                setShowYearPicker(false);
              }}
              style={({ pressed }) => [
                styles.dateField,
                styles.dateFieldSmall,
                {
                  backgroundColor: colors.surface,
                  borderColor: showDayPicker ? colors.primary : colors.border,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={[styles.dateFieldText, { color: birthDay ? colors.foreground : colors.muted }]}>
                {birthDay ?? "Day"}
              </Text>
            </Pressable>

            {/* Year */}
            <Pressable
              onPress={() => {
                setShowYearPicker(!showYearPicker);
                setShowMonthPicker(false);
                setShowDayPicker(false);
              }}
              style={({ pressed }) => [
                styles.dateField,
                styles.dateFieldSmall,
                {
                  backgroundColor: colors.surface,
                  borderColor: showYearPicker ? colors.primary : colors.border,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={[styles.dateFieldText, { color: birthYear ? colors.foreground : colors.muted }]}>
                {birthYear ?? "Year"}
              </Text>
            </Pressable>
          </View>

          {/* Month Picker */}
          {showMonthPicker && (
            <View style={[styles.pickerContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                {MONTHS.map((month, idx) => (
                  <Pressable
                    key={month}
                    onPress={() => {
                      setBirthMonth(idx + 1);
                      setShowMonthPicker(false);
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.pickerItem,
                      birthMonth === idx + 1 && { backgroundColor: colors.primary + "20" },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text style={[
                      styles.pickerItemText,
                      { color: birthMonth === idx + 1 ? colors.primary : colors.foreground },
                      birthMonth === idx + 1 && { fontWeight: "700" },
                    ]}>
                      {month}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Day Picker */}
          {showDayPicker && (
            <View style={[styles.pickerContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => (
                  <Pressable
                    key={day}
                    onPress={() => {
                      setBirthDay(day);
                      setShowDayPicker(false);
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.pickerItem,
                      birthDay === day && { backgroundColor: colors.primary + "20" },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text style={[
                      styles.pickerItemText,
                      { color: birthDay === day ? colors.primary : colors.foreground },
                      birthDay === day && { fontWeight: "700" },
                    ]}>
                      {day}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Year Picker */}
          {showYearPicker && (
            <View style={[styles.pickerContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                {years.map((year) => (
                  <Pressable
                    key={year}
                    onPress={() => {
                      setBirthYear(year);
                      setShowYearPicker(false);
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.pickerItem,
                      birthYear === year && { backgroundColor: colors.primary + "20" },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text style={[
                      styles.pickerItemText,
                      { color: birthYear === year ? colors.primary : colors.foreground },
                      birthYear === year && { fontWeight: "700" },
                    ]}>
                      {year}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Age preview */}
          {calculatedAge !== null && calculatedAge > 0 && (
            <Text style={[styles.agePreview, { color: colors.muted }]}>
              Age: {calculatedAge}
            </Text>
          )}
        </View>

        {/* Gender Selection */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Gender</Text>
          <View style={styles.optionGrid}>
            {GENDER_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                onPress={() => {
                  setGender(option.value);
                  if (Platform.OS !== "web") {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }
                }}
                style={({ pressed }) => [
                  styles.optionChip,
                  {
                    backgroundColor: gender === option.value ? colors.primary : colors.surface,
                    borderColor: gender === option.value ? colors.primary : colors.border,
                  },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text
                  style={[
                    styles.optionChipText,
                    { color: gender === option.value ? "#FFFFFF" : colors.foreground },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Fitness Level Selection */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Fitness Level</Text>
          {FITNESS_LEVELS.map((level) => (
            <Pressable
              key={level.value}
              onPress={() => {
                setFitnessLevel(level.value);
                if (Platform.OS !== "web") {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }
              }}
              style={({ pressed }) => [
                styles.levelCard,
                {
                  backgroundColor: fitnessLevel === level.value ? colors.primary : colors.surface,
                  borderColor: fitnessLevel === level.value ? colors.primary : colors.border,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text
                style={[
                  styles.levelLabel,
                  { color: fitnessLevel === level.value ? "#FFFFFF" : colors.foreground },
                ]}
              >
                {level.label}
              </Text>
              <Text
                style={[
                  styles.levelDesc,
                  { color: fitnessLevel === level.value ? "rgba(255,255,255,0.8)" : colors.muted },
                ]}
              >
                {level.desc}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        <Pressable
          onPress={handleNext}
          disabled={!isValid}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: isValid ? colors.primary : colors.border },
            pressed && isValid && { transform: [{ scale: 0.97 }], opacity: 0.9 },
          ]}
        >
          <Text style={[styles.buttonText, { opacity: isValid ? 1 : 0.5 }]}>Next</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 16,
  },
  stepLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16,
    marginTop: 8,
    marginBottom: 32,
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 12,
  },
  dateRow: {
    flexDirection: "row",
    gap: 10,
  },
  dateField: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  dateFieldMonth: {
    flex: 2,
  },
  dateFieldSmall: {
    flex: 1,
    alignItems: "center",
  },
  dateFieldText: {
    fontSize: 16,
  },
  pickerContainer: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  pickerScroll: {
    maxHeight: 200,
  },
  pickerItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  pickerItemText: {
    fontSize: 16,
  },
  agePreview: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: "500",
  },
  optionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  optionChip: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  optionChipText: {
    fontSize: 15,
    fontWeight: "600",
  },
  levelCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  levelLabel: {
    fontSize: 17,
    fontWeight: "700",
  },
  levelDesc: {
    fontSize: 14,
    marginTop: 4,
    lineHeight: 20,
  },
  footer: {
    padding: 24,
    paddingTop: 16,
    borderTopWidth: 0.5,
  },
  button: {
    height: 56,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
  },
});
