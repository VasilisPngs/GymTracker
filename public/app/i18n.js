const STORAGE_KEY = "gymtracker.lang";
const LANGUAGES = ["en", "el"];

const STRINGS = {
  tabWorkout: ["Workout", "Προπόνηση"],
  tabExercises: ["Exercises", "Ασκήσεις"],
  tabStats: ["Stats", "Στατιστικά"],
  tabSettings: ["Settings", "Ρυθμίσεις"],

  statusSignIn: ["Sign in", "Σύνδεση"],
  sessionExpired: ["Your Cloudflare Access session expired. Your changes are safe and queued.", "Η σύνδεση στο Cloudflare Access έληξε. Οι αλλαγές σου είναι ασφαλείς και σε ουρά."],
  reload: ["Reload", "Επαναφόρτωση"],
  storageBlocked: [
    "Another GymTracker window is open with an older version. Close every other tab and reload.",
    "Ένα άλλο παράθυρο GymTracker είναι ανοιχτό με παλιότερη έκδοση. Κλείσε τις άλλες καρτέλες και φόρτωσε ξανά."
  ],
  storageFailed: ["Local storage could not be opened.", "Δεν άνοιξε η τοπική αποθήκευση."],

  delete: ["Delete", "Διαγραφή"],
  rename: ["Rename", "Μετονομασία"],
  namePlaceholder: ["Name", "Όνομα"],
  all: ["All", "Όλες"],

  exercisesTitle: ["Exercises", "Ασκήσεις"],
  newExercise: ["New exercise", "Νέα άσκηση"],
  muscleGroup: ["Muscle group", "Μυϊκή ομάδα"],
  chooseGroup: ["Choose", "Επιλογή"],
  noExercises: ["No exercises yet", "Καμία άσκηση ακόμα"],
  noExercisesHint: ["Add your first exercise to start.", "Πρόσθεσε την πρώτη σου άσκηση για να ξεκινήσεις."],
  exerciseNotFound: ["Exercise not found.", "Η άσκηση δεν βρέθηκε."],
  lastDone: ["Last done {when}", "Τελευταία φορά {when}"],
  neverDone: ["Not done yet", "Δεν έχει γίνει ακόμα"],

  machineSettings: ["Machine settings", "Ρυθμίσεις μηχανήματος"],
  settingsPlaceholder: ["seat 4, back 3", "κάθισμα 4, πλάτη 3"],
  addSettings: ["Add machine settings", "Προσθήκη ρυθμίσεων"],
  notes: ["Notes", "Σημειώσεις"],
  addNotes: ["Add notes", "Προσθήκη σημειώσεων"],
  setsHeading: ["Sets", "Σετ"],
  colSet: ["#", "#"],
  colWeight: ["Weight (kg)", "Κιλά"],
  colReps: ["Reps", "Επαναλήψεις"],
  addSet: ["Add set", "Προσθήκη σετ"],
  deleteSet: ["Delete set", "Διαγραφή σετ"],
  rest: ["Rest", "Διάλειμμα"],
  restOff: ["Off", "Χωρίς"],
  restHint: ["Starts when you tick a set. 0:00 turns it off.", "Ξεκινά όταν τικάρεις ένα σετ. Με 0:00 απενεργοποιείται."],

  moveUp: ["Move up", "Μετακίνηση πάνω"],
  moveDown: ["Move down", "Μετακίνηση κάτω"],
  deleteExercise: ["Delete exercise", "Διαγραφή άσκησης"],
  deleteExerciseBody: ["Its sets, settings and notes are deleted too.", "Διαγράφονται και τα σετ, οι ρυθμίσεις και οι σημειώσεις της."],
  historyLoss: ["It also removes {sets} in {workouts} from History.", "Σβήνονται επίσης {sets} σε {workouts} του Ιστορικού."],

  settingsTitle: ["Settings", "Ρυθμίσεις"],
  preferences: ["Preferences", "Προτιμήσεις"],
  language: ["Language", "Γλώσσα"],
  theme: ["Theme", "Θέμα"],
  themeSystem: ["System", "Σύστημα"],
  themeLight: ["Light", "Φωτεινό"],
  themeDark: ["Dark", "Σκούρο"],
  backup: ["Backup", "Αντίγραφο"],
  exportBackup: ["Export backup (JSON)", "Εξαγωγή αντιγράφου (JSON)"],
  importBackup: ["Import backup (JSON)", "Εισαγωγή αντιγράφου (JSON)"],
  importAction: ["Import", "Εισαγωγή"],
  backupInvalid: ["This file is not a GymTracker backup.", "Το αρχείο δεν είναι αντίγραφο του GymTracker."],
  backupNothingNew: ["Nothing new in this backup, everything is already here.", "Δεν βρέθηκε τίποτα καινούργιο, όλα υπάρχουν ήδη."],
  backupImportBody: ["Adds {items}. Nothing you already have is changed or deleted.", "Θα προστεθούν {items}. Τίποτα από όσα έχεις δεν αλλάζει ή σβήνεται."],
  backupImported: ["Backup imported", "Το αντίγραφο εισήχθη"],
  backupExported: ["Backup exported", "Το αντίγραφο κατέβηκε"],
  unsyncedOne: ["{count} change hasn't synced yet.", "{count} αλλαγή δεν έχει συγχρονιστεί."],
  unsyncedOther: ["{count} changes haven't synced yet.", "{count} αλλαγές δεν έχουν συγχρονιστεί."],
  syncNow: ["Sync now", "Συγχρονισμός τώρα"],
  muscleGroups: ["Muscle groups", "Μυϊκές ομάδες"],
  groupOrderNote: ["Drag ≡ to change the order of the groups on Exercises.", "Σύρε το ≡ για να αλλάξεις τη σειρά των ομάδων στις Ασκήσεις."],
  addGroup: ["Add muscle group", "Προσθήκη μυϊκής ομάδας"],
  deleteGroup: ["Delete muscle group", "Διαγραφή μυϊκής ομάδας"],
  deleteGroupBodyOne: ["Its exercise and sets are deleted too.", "Διαγράφεται και η άσκησή της με τα σετ."],
  deleteGroupBodyOther: ["Its {count} exercises and their sets are deleted too.", "Διαγράφονται και οι {count} ασκήσεις της με τα σετ τους."],
  otherGroup: ["Other", "Άλλο"],
  restoreGroups: ["Restore default groups", "Επαναφορά προεπιλεγμένων ομάδων"],
  notifications: ["Notifications", "Ειδοποιήσεις"],
  restAlerts: ["End of rest", "Τέλος διαλείμματος"],
  restAlertsNote: ["Notifies you when rest ends, even in the background or with the phone locked.", "Σε ειδοποιεί όταν τελειώνει το διάλειμμα, ακόμα και στο παρασκήνιο ή με κλειδωμένο το κινητό."],
  notificationsBlocked: ["Notifications for GymTracker are off in iPhone Settings.", "Οι ειδοποιήσεις του GymTracker είναι κλειστές στις Ρυθμίσεις του iPhone."],
  notificationsFailed: ["Notifications could not be turned on.", "Δεν ενεργοποιήθηκαν οι ειδοποιήσεις."],
  restOver: ["Rest is over", "Τέλος διαλείμματος"],

  timerSkip: ["Skip", "Παράλειψη"],

  workoutTitle: ["Workout", "Προπόνηση"],
  newProgram: ["New program", "Νέο πρόγραμμα"],
  noPrograms: ["No programs yet", "Κανένα πρόγραμμα ακόμα"],
  noProgramsHint: ["Make a program with the exercises of one day.", "Φτιάξε ένα πρόγραμμα με τις ασκήσεις μιας μέρας."],
  programEmpty: ["Add the exercises you do on this day.", "Πρόσθεσε τις ασκήσεις που κάνεις αυτή τη μέρα."],
  startWorkout: ["Start", "Έναρξη"],
  startEmpty: ["Empty workout", "Ελεύθερη προπόνηση"],
  addExercise: ["Add exercise", "Προσθήκη άσκησης"],
  remove: ["Remove", "Αφαίρεση"],
  moveLeft: ["Move left", "Μετακίνηση αριστερά"],
  moveRight: ["Move right", "Μετακίνηση δεξιά"],
  deleteProgram: ["Delete program", "Διαγραφή προγράμματος"],
  deleteProgramBody: ["Its finished workouts stay in Stats.", "Οι ολοκληρωμένες προπονήσεις του μένουν στα Στατιστικά."],
  workoutEmpty: ["Add the first exercise with the button below.", "Πρόσθεσε την πρώτη άσκηση με το κουμπί από κάτω."],
  finishShort: ["Finish", "Τέλος"],
  finishWorkout: ["Finish workout", "Ολοκλήρωση προπόνησης"],
  finishWorkoutBody: ["Ticked sets update the exercise cards. Sets without a tick are removed.", "Τα σετ με τικ ενημερώνουν τις κάρτες των ασκήσεων. Όσα δεν έχουν τικ αφαιρούνται."],
  finishAction: ["Finish", "Ολοκλήρωση"],
  workoutFinished: ["Workout finished", "Η προπόνηση ολοκληρώθηκε"],
  discardWorkout: ["Discard workout", "Απόρριψη προπόνησης"],
  discardWorkoutBody: ["Its sets are deleted and the exercise cards stay as they are.", "Τα σετ της διαγράφονται και οι κάρτες των ασκήσεων μένουν όπως είναι."],
  nothingTicked: ["No set is ticked, so there is nothing to save.", "Κανένα σετ δεν έχει τικ, οπότε δεν υπάρχει κάτι να αποθηκευτεί."],
  discard: ["Discard", "Απόρριψη"],
  removeFromWorkout: ["Remove from workout", "Αφαίρεση από την προπόνηση"],
  exerciseCard: ["Exercise card", "Κάρτα άσκησης"],
  statsTitle: ["Stats", "Στατιστικά"],
  lastWeek: ["Last 7 days", "Τελευταίες 7 μέρες"],
  statWorkouts: ["Workouts", "Προπονήσεις"],
  statSets: ["Sets", "Σετ"],
  baselineWas: ["Weekly average before: {workouts} · {sets}", "Εβδομαδιαίος μέσος όρος πριν: {workouts} · {sets}"],
  setsPerGroup: ["Sets per muscle group", "Σετ ανά μυϊκή ομάδα"],
  groupNote: ["Last 7 days, compared with your weekly average before them.", "Τελευταίες 7 μέρες, σε σύγκριση με τον εβδομαδιαίο μέσο όρο πριν από αυτές."],
  groupNoteNew: ["Last 7 days.", "Τελευταίες 7 μέρες."],
  progressPerExercise: ["Progress per exercise", "Πρόοδος ανά άσκηση"],
  progressNote: ["The line follows the heaviest set of each workout. At the same weight, more reps count as progress.", "Η γραμμή ακολουθεί το βαρύτερο σετ κάθε προπόνησης. Με τα ίδια κιλά, μετράνε οι περισσότερες επαναλήψεις."],
  noStats: ["No stats yet", "Δεν υπάρχουν στατιστικά ακόμα"],
  noStatsHint: ["Finish a workout and they show up here.", "Ολοκλήρωσε μια προπόνηση και θα εμφανιστούν εδώ."],
  showAll: ["Show All", "Εμφάνιση όλων"],
  historyTitle: ["History", "Ιστορικό"],
  historyEmpty: ["No workouts yet", "Καμία προπόνηση ακόμα"],
  historyEmptyHint: ["Finished workouts show up here.", "Οι ολοκληρωμένες προπονήσεις εμφανίζονται εδώ."],
  workoutNotFound: ["Workout not found.", "Η προπόνηση δεν βρέθηκε."],
  deleteWorkout: ["Delete workout", "Διαγραφή προπόνησης"],
  deleteWorkoutBody: ["It leaves Stats and History. The exercise cards stay as they are.", "Φεύγει από τα Στατιστικά και το Ιστορικό. Οι κάρτες των ασκήσεων μένουν όπως είναι."],
  recordNote: ["Corrections here change Stats only. The exercise cards stay as they are.", "Οι διορθώσεις εδώ αλλάζουν μόνο τα Στατιστικά. Οι κάρτες των ασκήσεων μένουν όπως είναι."],
  heaviestSet: ["Heaviest set", "Βαρύτερο σετ"],
  chartSummary: ["{name}: from {from} on {start} to {to} on {end}.", "{name}: από {from} στις {start} σε {to} στις {end}."],
  chartSingle: ["{name}: {value} on {date}.", "{name}: {value} στις {date}."],
  mostReps: ["Most reps", "Περισσότερες επαναλήψεις"],
  repsNote: ["The line follows the set with the most reps in each workout.", "Η γραμμή ακολουθεί το σετ με τις περισσότερες επαναλήψεις σε κάθε προπόνηση."]
};

const PLURALS = {
  set: [["set", "sets"], ["σετ", "σετ"]],
  exercise: [["exercise", "exercises"], ["άσκηση", "ασκήσεις"]],
  workout: [["workout", "workouts"], ["προπόνηση", "προπονήσεις"]],
  rep: [["rep", "reps"], ["επανάληψη", "επαναλήψεις"]],
  program: [["program", "programs"], ["πρόγραμμα", "προγράμματα"]]
};

const MUSCLE_GROUPS = {
  Chest: "Στήθος",
  Back: "Πλάτη",
  LowerBack: "Ραχιαίοι",
  Shoulders: "Ώμοι",
  Traps: "Τραπεζοειδείς",
  Neck: "Αυχένας",
  Biceps: "Δικέφαλοι",
  Triceps: "Τρικέφαλοι",
  Forearms: "Πήχεις",
  Quads: "Τετρακέφαλα",
  Hamstrings: "Δικέφαλα μηριαία",
  Glutes: "Γλουτοί",
  Adductors: "Προσαγωγοί",
  Abductors: "Απαγωγοί",
  Calves: "Γάμπες",
  Abs: "Κοιλιακοί",
  Cardio: "Αερόβια"
};

const MUSCLE_NAMES_EN = { LowerBack: "Lower back" };

export const i18nEvents = new EventTarget();

function detect() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.includes(stored)) return stored;
  } catch {}
  return (navigator.language || "en").toLowerCase().startsWith("el") ? "el" : "en";
}

let current = detect();
let index = LANGUAGES.indexOf(current);

export const language = () => current;
export const languages = () => [...LANGUAGES];
export const locale = () => (current === "el" ? "el-GR" : "en-GB");

export function setLanguage(next) {
  if (!LANGUAGES.includes(next) || next === current) return;
  current = next;
  index = LANGUAGES.indexOf(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {}
  document.documentElement.lang = next;
  i18nEvents.dispatchEvent(new CustomEvent("changed"));
}

export function applyLanguage() {
  document.documentElement.lang = current;
}

export function t(key, params) {
  const entry = STRINGS[key];
  if (!entry) return key;
  const value = entry[index] || entry[0];
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])));
}

const isOne = (count) => new Intl.PluralRules(locale()).select(count) === "one";

export const number = (value) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value);

export const weightFormat = () => new Intl.NumberFormat(locale(), { style: "unit", unit: "kilogram", maximumFractionDigits: 2, useGrouping: false });

export const pluralForm = (count, key) => PLURALS[key][index][isOne(count) ? 0 : 1];

export const tn = (count, key) => `${number(count)} ${pluralForm(count, key)}`;

export const tc = (count, key) => t(`${key}${isOne(count) ? "One" : "Other"}`, { count });

export const historyLoss = ({ sets, workouts }) => (sets ? t("historyLoss", { sets: tn(sets, "set"), workouts: tn(workouts, "workout") }) : "");

export function dayStart(time, offset = 0) {
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + offset);
  return day.getTime();
}

export const daysBetween = (from, to) => Math.round((dayStart(to) - dayStart(from)) / 86400000);

export function relativeDay(timestamp) {
  const days = Math.max(0, daysBetween(timestamp, Date.now()));
  return new Intl.RelativeTimeFormat(locale(), { numeric: "auto" }).format(-days, "day");
}

export const muscleGroupName = (value) => (current === "el" ? MUSCLE_GROUPS[value] : MUSCLE_NAMES_EN[value]) || value;
