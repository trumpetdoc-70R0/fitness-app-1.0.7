import {
  Text,
  View,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from "react-native";
import { useState, useEffect, useMemo } from "react";
import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";
import * as Haptics from "expo-haptics";
import { useApp } from "@/lib/app-context";
import {
  EQUIPMENT_OPTIONS,
  ACTIVITY_OPTIONS,
  REST_TIME_OPTIONS,
  DEFAULT_REST_BETWEEN_SETS,
  DEFAULT_REST_BETWEEN_EXERCISES,
  getRestBetweenSets,
  saveRestBetweenSets,
  getRestBetweenExercises,
  saveRestBetweenExercises,
  calculateAgeFromBirthday,
  type EquipmentId,
  type ActivityId,
  type FitnessLevel,
  type Gender,
} from "@/lib/storage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { AdBanner } from "@/components/ad-banner";
import { useAds } from "@/lib/ad-context";
import { purchaseRemoveAds, restorePurchases } from "@/lib/iap";
import { useThemeContext } from "@/lib/theme-provider";
import type { ThemePreference } from "@/lib/storage";

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: string }[] = [
  { value: "system", label: "System", icon: "settings-brightness" },
  { value: "light", label: "Light", icon: "light-mode" },
  { value: "dark", label: "Dark", icon: "dark-mode" },
];

const FITNESS_LEVELS: { value: FitnessLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function getDaysInMonth(month: number, year: number): number {
  return new Date(year, month, 0).getDate();
}

export default function ProfileScreen() {
  const colors = useColors();
  const { state, updateProfile, updateEquipment, updateActivities, toggleFavoriteExercise } = useApp();
  const { isAdFree, setAdFree, showAds } = useAds();
  const { themePreference, setThemePreference } = useThemeContext();

  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restBetweenSets, setRestBetweenSets] = useState(DEFAULT_REST_BETWEEN_SETS);
  const [restBetweenExercises, setRestBetweenExercises] = useState(DEFAULT_REST_BETWEEN_EXERCISES);


  // Local edit states
  const [editEquipment, setEditEquipment] = useState<Set<EquipmentId>>(new Set());
  const [editActivities, setEditActivities] = useState<Set<ActivityId>>(new Set());
  const [editFitnessLevel, setEditFitnessLevel] = useState<FitnessLevel>("beginner");

  // About You edit states
  const currentYear = new Date().getFullYear();
  const [editBirthMonth, setEditBirthMonth] = useState<number | null>(null);
  const [editBirthDay, setEditBirthDay] = useState<number | null>(null);
  const [editBirthYear, setEditBirthYear] = useState<number | null>(null);
  const [editGender, setEditGender] = useState<Gender>("prefer_not_to_say");
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(false);

  const editDaysInMonth = useMemo(() => {
    if (editBirthMonth && editBirthYear) return getDaysInMonth(editBirthMonth, editBirthYear);
    if (editBirthMonth) return getDaysInMonth(editBirthMonth, currentYear);
    return 31;
  }, [editBirthMonth, editBirthYear, currentYear]);

  // Reset day if it exceeds the days in the selected month
  useEffect(() => {
    if (editBirthDay && editBirthDay > editDaysInMonth) {
      setEditBirthDay(null);
    }
  }, [editDaysInMonth]);

  const editBirthdayString = useMemo(() => {
    if (editBirthMonth && editBirthDay && editBirthYear) {
      const m = String(editBirthMonth).padStart(2, "0");
      const d = String(editBirthDay).padStart(2, "0");
      return `${editBirthYear}-${m}-${d}`;
    }
    return null;
  }, [editBirthMonth, editBirthDay, editBirthYear]);

  const editCalculatedAge = useMemo(() => {
    if (!editBirthdayString) return null;
    const age = calculateAgeFromBirthday(editBirthdayString);
    return age >= 0 && age < 120 ? age : null;
  }, [editBirthdayString]);

  const editYears: number[] = useMemo(() => {
    const yrs: number[] = [];
    for (let y = currentYear - 13; y >= currentYear - 100; y--) {
      yrs.push(y);
    }
    return yrs;
  }, [currentYear]);

  useEffect(() => {
    setEditEquipment(new Set(state.equipment));
    setEditActivities(new Set(state.activities));
    if (state.profile) {
      setEditFitnessLevel(state.profile.fitnessLevel);
      setEditGender(state.profile.gender);
      if (state.profile.birthday) {
        const parts = state.profile.birthday.split("-");
        setEditBirthYear(parseInt(parts[0], 10));
        setEditBirthMonth(parseInt(parts[1], 10));
        setEditBirthDay(parseInt(parts[2], 10));
      }
    }
  }, [state.equipment, state.activities, state.profile]);

  // Load rest time preferences
  useEffect(() => {
    (async () => {
      const sets = await getRestBetweenSets();
      const exercises = await getRestBetweenExercises();
      setRestBetweenSets(sets);
      setRestBetweenExercises(exercises);
    })();
  }, []);

  const handleRestBetweenSetsChange = async (value: number) => {
    setRestBetweenSets(value);
    await saveRestBetweenSets(value);
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleRestBetweenExercisesChange = async (value: number) => {
    setRestBetweenExercises(value);
    await saveRestBetweenExercises(value);
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleSaveEquipment = async () => {
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    await updateEquipment(Array.from(editEquipment));
    setEditingSection(null);
  };

  const handleSaveActivities = async () => {
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    await updateActivities(Array.from(editActivities));
    setEditingSection(null);
  };

  const handleSaveFitnessLevel = async () => {
    if (state.profile) {
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      await updateProfile({ ...state.profile, fitnessLevel: editFitnessLevel });
      setEditingSection(null);
    }
  };

  const handleSaveAboutYou = async () => {
    if (!state.profile) return;
    const updatedProfile = { ...state.profile, gender: editGender, fitnessLevel: editFitnessLevel };
    if (editBirthdayString && editCalculatedAge !== null && editCalculatedAge > 0 && editCalculatedAge < 120) {
      updatedProfile.birthday = editBirthdayString;
      updatedProfile.age = editCalculatedAge;
    }
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    await updateProfile(updatedProfile);
    setShowMonthPicker(false);
    setShowDayPicker(false);
    setShowYearPicker(false);
    setEditingSection(null);
  };

  const handleCancelAboutYou = () => {
    // Reset edit state back to current profile
    if (state.profile) {
      setEditGender(state.profile.gender);
      setEditFitnessLevel(state.profile.fitnessLevel);
      if (state.profile.birthday) {
        const parts = state.profile.birthday.split("-");
        setEditBirthYear(parseInt(parts[0], 10));
        setEditBirthMonth(parseInt(parts[1], 10));
        setEditBirthDay(parseInt(parts[2], 10));
      } else {
        setEditBirthMonth(null);
        setEditBirthDay(null);
        setEditBirthYear(null);
      }
    }
    setShowMonthPicker(false);
    setShowDayPicker(false);
    setShowYearPicker(false);
    setEditingSection(null);
  };



  if (!state.profile) return null;

  return (
    <ScreenContainer>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.foreground }]}>Profile</Text>

        </View>

        {/* Appearance Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>Appearance</Text>
          </View>
          <View style={styles.themeToggleRow}>
            {THEME_OPTIONS.map((option) => {
              const isSelected = themePreference === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setThemePreference(option.value);
                    if (Platform.OS !== "web") {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.themeOption,
                    {
                      backgroundColor: isSelected ? colors.primary : colors.background,
                      borderColor: isSelected ? colors.primary : colors.border,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <MaterialIcons
                    name={option.icon as any}
                    size={20}
                    color={isSelected ? "#FFFFFF" : colors.muted}
                  />
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: isSelected ? "#FFFFFF" : colors.foreground },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Rest Time Settings Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>Rest Timers</Text>
            <MaterialIcons name="timer" size={20} color={colors.muted} />
          </View>

          <Text style={[styles.restLabel, { color: colors.foreground }]}>Between Sets</Text>
          <Text style={[styles.restDescription, { color: colors.muted }]}>
            Rest time between sets of the same exercise
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.restOptionsScroll}>
            <View style={styles.restOptionsRow}>
              {REST_TIME_OPTIONS.map((seconds) => {
                const isSelected = restBetweenSets === seconds;
                return (
                  <Pressable
                    key={`sets-${seconds}`}
                    onPress={() => handleRestBetweenSetsChange(seconds)}
                    style={({ pressed }) => [
                      styles.restOption,
                      {
                        backgroundColor: isSelected ? colors.primary : colors.background,
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.restOptionText,
                        { color: isSelected ? "#FFFFFF" : colors.foreground },
                      ]}
                    >
                      {seconds}s
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={[styles.restDivider, { backgroundColor: colors.border }]} />

          <Text style={[styles.restLabel, { color: colors.foreground }]}>Between Exercises</Text>
          <Text style={[styles.restDescription, { color: colors.muted }]}>
            Transition time between different exercises
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.restOptionsScroll}>
            <View style={styles.restOptionsRow}>
              {REST_TIME_OPTIONS.map((seconds) => {
                const isSelected = restBetweenExercises === seconds;
                return (
                  <Pressable
                    key={`exercises-${seconds}`}
                    onPress={() => handleRestBetweenExercisesChange(seconds)}
                    style={({ pressed }) => [
                      styles.restOption,
                      {
                        backgroundColor: isSelected ? colors.primary : colors.background,
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.restOptionText,
                        { color: isSelected ? "#FFFFFF" : colors.foreground },
                      ]}
                    >
                      {seconds}s
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>

        {/* User Info Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>About You</Text>
            <Pressable
              onPress={() => {
                if (editingSection === "aboutYou") {
                  handleCancelAboutYou();
                } else {
                  setEditingSection("aboutYou");
                }
              }}
              style={({ pressed }) => [pressed && { opacity: 0.6 }]}
            >
              <Text style={[styles.editButton, { color: colors.primary }]}>
                {editingSection === "aboutYou" ? "Cancel" : "Edit"}
              </Text>
            </Pressable>
          </View>

          {editingSection === "aboutYou" ? (
            <View style={styles.editSection}>
              {/* Birthday Editing */}
              <Text style={[styles.aboutYouLabel, { color: colors.foreground }]}>Birthday</Text>
              <View style={styles.aboutYouDateRow}>
                {/* Month */}
                <Pressable
                  onPress={() => {
                    setShowMonthPicker(!showMonthPicker);
                    setShowDayPicker(false);
                    setShowYearPicker(false);
                  }}
                  style={({ pressed }) => [
                    styles.aboutYouDateField,
                    styles.aboutYouDateFieldMonth,
                    {
                      backgroundColor: colors.background,
                      borderColor: showMonthPicker ? colors.primary : colors.border,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={[styles.aboutYouDateFieldText, { color: editBirthMonth ? colors.foreground : colors.muted }]}>
                    {editBirthMonth ? MONTHS[editBirthMonth - 1] : "Month"}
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
                    styles.aboutYouDateField,
                    styles.aboutYouDateFieldSmall,
                    {
                      backgroundColor: colors.background,
                      borderColor: showDayPicker ? colors.primary : colors.border,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={[styles.aboutYouDateFieldText, { color: editBirthDay ? colors.foreground : colors.muted }]}>
                    {editBirthDay ?? "Day"}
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
                    styles.aboutYouDateField,
                    styles.aboutYouDateFieldSmall,
                    {
                      backgroundColor: colors.background,
                      borderColor: showYearPicker ? colors.primary : colors.border,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={[styles.aboutYouDateFieldText, { color: editBirthYear ? colors.foreground : colors.muted }]}>
                    {editBirthYear ?? "Year"}
                  </Text>
                </Pressable>
              </View>

              {/* Month Picker */}
              {showMonthPicker && (
                <View style={[styles.aboutYouPickerContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <ScrollView style={styles.aboutYouPickerScroll} nestedScrollEnabled>
                    {MONTHS.map((month, idx) => (
                      <Pressable
                        key={month}
                        onPress={() => {
                          setEditBirthMonth(idx + 1);
                          setShowMonthPicker(false);
                          if (Platform.OS !== "web") {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          }
                        }}
                        style={({ pressed }) => [
                          styles.aboutYouPickerItem,
                          editBirthMonth === idx + 1 && { backgroundColor: colors.primary + "20" },
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <Text style={[
                          styles.aboutYouPickerItemText,
                          { color: editBirthMonth === idx + 1 ? colors.primary : colors.foreground },
                          editBirthMonth === idx + 1 && { fontWeight: "700" },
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
                <View style={[styles.aboutYouPickerContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <ScrollView style={styles.aboutYouPickerScroll} nestedScrollEnabled>
                    {Array.from({ length: editDaysInMonth }, (_, i) => i + 1).map((day) => (
                      <Pressable
                        key={day}
                        onPress={() => {
                          setEditBirthDay(day);
                          setShowDayPicker(false);
                          if (Platform.OS !== "web") {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          }
                        }}
                        style={({ pressed }) => [
                          styles.aboutYouPickerItem,
                          editBirthDay === day && { backgroundColor: colors.primary + "20" },
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <Text style={[
                          styles.aboutYouPickerItemText,
                          { color: editBirthDay === day ? colors.primary : colors.foreground },
                          editBirthDay === day && { fontWeight: "700" },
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
                <View style={[styles.aboutYouPickerContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <ScrollView style={styles.aboutYouPickerScroll} nestedScrollEnabled>
                    {editYears.map((year) => (
                      <Pressable
                        key={year}
                        onPress={() => {
                          setEditBirthYear(year);
                          setShowYearPicker(false);
                          if (Platform.OS !== "web") {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          }
                        }}
                        style={({ pressed }) => [
                          styles.aboutYouPickerItem,
                          editBirthYear === year && { backgroundColor: colors.primary + "20" },
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <Text style={[
                          styles.aboutYouPickerItemText,
                          { color: editBirthYear === year ? colors.primary : colors.foreground },
                          editBirthYear === year && { fontWeight: "700" },
                        ]}>
                          {year}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Age Preview */}
              {editCalculatedAge !== null && (
                <Text style={[styles.aboutYouAgePreview, { color: colors.muted }]}>
                  Age: {editCalculatedAge}
                </Text>
              )}

              {/* Gender Editing */}
              <Text style={[styles.aboutYouLabel, { color: colors.foreground, marginTop: 16 }]}>Gender</Text>
              <View style={styles.chipGrid}>
                {GENDER_OPTIONS.map((option) => (
                  <Pressable
                    key={option.value}
                    onPress={() => {
                      setEditGender(option.value);
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.editChip,
                      {
                        backgroundColor: editGender === option.value ? colors.primary : colors.background,
                        borderColor: editGender === option.value ? colors.primary : colors.border,
                      },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.editChipText,
                        { color: editGender === option.value ? "#FFFFFF" : colors.foreground },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Fitness Level Editing */}
              <Text style={[styles.aboutYouLabel, { color: colors.foreground, marginTop: 16 }]}>Fitness Level</Text>
              <View style={styles.chipGrid}>
                {FITNESS_LEVELS.map((level) => (
                  <Pressable
                    key={level.value}
                    onPress={() => {
                      setEditFitnessLevel(level.value);
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.editChip,
                      {
                        backgroundColor: editFitnessLevel === level.value ? colors.primary : colors.background,
                        borderColor: editFitnessLevel === level.value ? colors.primary : colors.border,
                      },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.editChipText,
                        { color: editFitnessLevel === level.value ? "#FFFFFF" : colors.foreground },
                      ]}
                    >
                      {level.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Save Button */}
              <Pressable
                onPress={handleSaveAboutYou}
                style={({ pressed }) => [
                  styles.saveButton,
                  { backgroundColor: colors.primary },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Text style={styles.saveButtonText}>Save</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.infoRow}>
                <Text style={[styles.infoLabel, { color: colors.muted }]}>Birthday</Text>
                <Text style={[styles.infoValue, { color: colors.foreground }]}>
                  {state.profile.birthday
                    ? new Date(state.profile.birthday + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
                    : "Not set"}
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.infoRow}>
                <Text style={[styles.infoLabel, { color: colors.muted }]}>Age</Text>
                <Text style={[styles.infoValue, { color: colors.foreground }]}>
                  {state.profile.birthday
                    ? calculateAgeFromBirthday(state.profile.birthday)
                    : state.profile.age}
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.infoRow}>
                <Text style={[styles.infoLabel, { color: colors.muted }]}>Gender</Text>
                <Text style={[styles.infoValue, { color: colors.foreground }]}>
                  {state.profile.gender.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())}
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.infoRow}>
                <Text style={[styles.infoLabel, { color: colors.muted }]}>Fitness Level</Text>
                <Text style={[styles.infoValue, { color: colors.foreground }]}>
                  {state.profile.fitnessLevel.charAt(0).toUpperCase() + state.profile.fitnessLevel.slice(1)}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* Equipment Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>Equipment</Text>
            <Pressable
              onPress={() => setEditingSection(editingSection === "equipment" ? null : "equipment")}
              style={({ pressed }) => [pressed && { opacity: 0.6 }]}
            >
              <Text style={[styles.editButton, { color: colors.primary }]}>
                {editingSection === "equipment" ? "Cancel" : "Edit"}
              </Text>
            </Pressable>
          </View>
          {editingSection === "equipment" ? (
            <View style={styles.editSection}>
              <View style={styles.chipGrid}>
                {EQUIPMENT_OPTIONS.map((item) => {
                  const isSelected = editEquipment.has(item.id);
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setEditEquipment((prev) => {
                          const next = new Set(prev);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        });
                        if (Platform.OS !== "web") {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        }
                      }}
                      style={({ pressed }) => [
                        styles.editChip,
                        {
                          backgroundColor: isSelected ? colors.primary : colors.background,
                          borderColor: isSelected ? colors.primary : colors.border,
                        },
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.editChipText,
                          { color: isSelected ? "#FFFFFF" : colors.foreground },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                onPress={handleSaveEquipment}
                style={({ pressed }) => [
                  styles.saveButton,
                  { backgroundColor: colors.primary },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Text style={styles.saveButtonText}>Save</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.chipGrid}>
              {state.equipment.map((id) => {
                const item = EQUIPMENT_OPTIONS.find((e) => e.id === id);
                return item ? (
                  <View
                    key={id}
                    style={[styles.displayChip, { backgroundColor: colors.background, borderColor: colors.border }]}
                  >
                    <Text style={[styles.displayChipText, { color: colors.foreground }]}>
                      {item.label}
                    </Text>
                  </View>
                ) : null;
              })}
              {state.equipment.length === 0 && (
                <Text style={[styles.emptyText, { color: colors.muted }]}>No equipment selected</Text>
              )}
            </View>
          )}
        </View>

        {/* Activities Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>Preferred Activities</Text>
            <Pressable
              onPress={() => setEditingSection(editingSection === "activities" ? null : "activities")}
              style={({ pressed }) => [pressed && { opacity: 0.6 }]}
            >
              <Text style={[styles.editButton, { color: colors.primary }]}>
                {editingSection === "activities" ? "Cancel" : "Edit"}
              </Text>
            </Pressable>
          </View>
          {editingSection === "activities" ? (
            <View style={styles.editSection}>
              <View style={styles.chipGrid}>
                {ACTIVITY_OPTIONS.map((item) => {
                  const isSelected = editActivities.has(item.id);
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setEditActivities((prev) => {
                          const next = new Set(prev);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        });
                        if (Platform.OS !== "web") {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        }
                      }}
                      style={({ pressed }) => [
                        styles.editChip,
                        {
                          backgroundColor: isSelected ? colors.primary : colors.background,
                          borderColor: isSelected ? colors.primary : colors.border,
                        },
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.editChipText,
                          { color: isSelected ? "#FFFFFF" : colors.foreground },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                onPress={handleSaveActivities}
                style={({ pressed }) => [
                  styles.saveButton,
                  { backgroundColor: colors.primary },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Text style={styles.saveButtonText}>Save</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.chipGrid}>
              {state.activities.map((id) => {
                const item = ACTIVITY_OPTIONS.find((a) => a.id === id);
                return item ? (
                  <View
                    key={id}
                    style={[styles.displayChip, { backgroundColor: colors.background, borderColor: colors.border }]}
                  >
                    <Text style={[styles.displayChipText, { color: colors.foreground }]}>
                      {item.label}
                    </Text>
                  </View>
                ) : null;
              })}
              {state.activities.length === 0 && (
                <Text style={[styles.emptyText, { color: colors.muted }]}>No activities selected</Text>
              )}
            </View>
          )}
        </View>

        {/* Favorite Exercises Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>Favorite Exercises</Text>
            <MaterialIcons name="favorite" size={20} color="#FF3B30" />
          </View>
          {state.favoriteExercises.length === 0 ? (
            <View style={styles.favoritesEmpty}>
              <MaterialIcons name="favorite-border" size={36} color={colors.border} />
              <Text style={[styles.favoritesEmptyTitle, { color: colors.muted }]}>
                No favorites yet
              </Text>
              <Text style={[styles.favoritesEmptySubtitle, { color: colors.muted }]}>
                Tap the heart icon on any exercise during a workout to save it here.
              </Text>
            </View>
          ) : (
            <View style={styles.favoritesList}>
              {state.favoriteExercises.map((name) => (
                <View
                  key={name}
                  style={[styles.favoriteItem, { borderBottomColor: colors.border }]}
                >
                  <Text style={[styles.favoriteItemName, { color: colors.foreground }]}>
                    {name.replace(/\b\w/g, (l) => l.toUpperCase())}
                  </Text>
                  <Pressable
                    onPress={async () => {
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                      await toggleFavoriteExercise(name);
                    }}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.favoriteRemoveButton,
                      pressed && { opacity: 0.5 },
                    ]}
                  >
                    <MaterialIcons name="close" size={18} color={colors.muted} />
                  </Pressable>
                </View>
              ))}
              <Text style={[styles.favoritesHint, { color: colors.muted }]}>
                The AI will try to include your favorites when they fit the workout.
              </Text>
            </View>
          )}
        </View>

        {/* Remove Ads Card */}
        {!isAdFree && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: colors.foreground }]}>Remove Ads</Text>
            </View>
            <Text style={[styles.removeAdsDescription, { color: colors.muted }]}>
              Enjoy goRep without ads for a one-time purchase of $9.99
            </Text>
            <Pressable
              onPress={async () => {
                if (Platform.OS !== "web") {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                }
                setPurchasing(true);
                try {
                  const result = await purchaseRemoveAds();
                  if (result.success) {
                    await setAdFree(true);
                    if (Platform.OS !== "web") {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    }
                  }
                } catch (e) {
                  console.log("Purchase error:", e);
                } finally {
                  setPurchasing(false);
                }
              }}
              disabled={purchasing}
              style={({ pressed }) => [
                styles.purchaseButton,
                { backgroundColor: colors.primary },
                pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] },
                purchasing && { opacity: 0.6 },
              ]}
            >
              <MaterialIcons name="block" size={20} color="#FFFFFF" />
              <Text style={styles.purchaseButtonText}>
                {purchasing ? "Processing..." : "Remove Ads — $9.99"}
              </Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                setRestoring(true);
                try {
                  const restored = await restorePurchases();
                  if (restored) {
                    await setAdFree(true);
                    if (Platform.OS !== "web") {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    }
                  }
                } catch (e) {
                  console.log("Restore error:", e);
                } finally {
                  setRestoring(false);
                }
              }}
              disabled={restoring}
              style={({ pressed }) => [
                styles.restoreButton,
                pressed && { opacity: 0.6 },
              ]}
            >
              <Text style={[styles.restoreButtonText, { color: colors.primary }]}>
                {restoring ? "Restoring..." : "Restore Purchase"}
              </Text>
            </Pressable>
          </View>
        )}

        {isAdFree && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <MaterialIcons name="check-circle" size={22} color={colors.success} />
              <Text style={[styles.cardTitle, { color: colors.foreground }]}>Ad-Free</Text>
            </View>
            <Text style={[styles.removeAdsDescription, { color: colors.muted, marginTop: 4 }]}>
              You're enjoying goRep without ads. Thank you for your support!
            </Text>
          </View>
        )}

        <View style={styles.bottomSpacer} />
      </ScrollView>
      <AdBanner style={{ marginBottom: 4 }} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    paddingBottom: 20,
  },
  title: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -0.5,
  },

  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  editButton: {
    fontSize: 15,
    fontWeight: "600",
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  infoLabel: {
    fontSize: 15,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: "600",
  },
  divider: {
    height: 0.5,
  },
  currentValue: {
    fontSize: 16,
    fontWeight: "600",
  },
  editSection: {
    gap: 12,
  },
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  editChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  editChipText: {
    fontSize: 14,
    fontWeight: "600",
  },
  displayChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  displayChipText: {
    fontSize: 13,
    fontWeight: "500",
  },
  emptyText: {
    fontSize: 14,
  },
  saveButton: {
    height: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 4,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },

  removeAdsDescription: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
  },
  purchaseButton: {
    height: 48,
    borderRadius: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  purchaseButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  restoreButton: {
    alignItems: "center",
    paddingVertical: 12,
    marginTop: 4,
  },
  restoreButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  favoritesEmpty: {
    alignItems: "center" as const,
    paddingVertical: 20,
    gap: 8,
  },
  favoritesEmptyTitle: {
    fontSize: 15,
    fontWeight: "600" as const,
  },
  favoritesEmptySubtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center" as const,
    paddingHorizontal: 16,
  },
  favoritesList: {
    gap: 0,
  },
  favoriteItem: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  favoriteItemName: {
    fontSize: 15,
    fontWeight: "500" as const,
    flex: 1,
  },
  favoriteRemoveButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center" as const,
    alignItems: "center" as const,
  },
  favoritesHint: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 10,
    fontStyle: "italic" as const,
  },
  bottomSpacer: {
    height: 20,
  },
  themeToggleRow: {
    flexDirection: "row",
    gap: 10,
  },
  themeOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  themeOptionText: {
    fontSize: 14,
    fontWeight: "600",
  },
  restLabel: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 2,
  },
  restDescription: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  restOptionsScroll: {
    marginBottom: 4,
  },
  restOptionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  restOption: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    minWidth: 52,
    alignItems: "center",
  },
  restOptionText: {
    fontSize: 14,
    fontWeight: "600",
  },
  restDivider: {
    height: 0.5,
    marginVertical: 14,
  },
  aboutYouLabel: {
    fontSize: 15,
    fontWeight: "600" as const,
    marginBottom: 8,
  },
  aboutYouDateRow: {
    flexDirection: "row" as const,
    gap: 10,
  },
  aboutYouDateField: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: "center" as const,
    paddingHorizontal: 14,
  },
  aboutYouDateFieldMonth: {
    flex: 2,
  },
  aboutYouDateFieldSmall: {
    flex: 1,
    alignItems: "center" as const,
  },
  aboutYouDateFieldText: {
    fontSize: 15,
  },
  aboutYouPickerContainer: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden" as const,
  },
  aboutYouPickerScroll: {
    maxHeight: 180,
  },
  aboutYouPickerItem: {
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  aboutYouPickerItemText: {
    fontSize: 15,
  },
  aboutYouAgePreview: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "500" as const,
  },
});
