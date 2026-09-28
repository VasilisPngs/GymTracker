const STORAGE_KEY = "gymtracker.lang";
const LANGUAGES = ["en", "el"];

const STRINGS = {
  tabWorkout: ["Workout", "Προπόνηση"],
  tabSettings: ["Settings", "Ρυθμίσεις"],
  tabStats: ["Stats", "Στατιστικά"],

  statusSynced: ["Synced", "Συγχρονισμένο"],
  statusSyncing: ["Syncing", "Συγχρονισμός"],
  statusOffline: ["Offline", "Εκτός σύνδεσης"],
  statusRetry: ["Retrying", "Επανάληψη"],
  statusQueued: ["Queued", "Σε ουρά"],
  statusSignIn: ["Sign in", "Σύνδεση"],
  sessionExpired: ["Your Cloudflare Access session expired. Your sets are safe and queued.", "Η σύνδεση στο Cloudflare Access έληξε. Τα σετ σου είναι ασφαλή και σε ουρά."],
  reload: ["Reload", "Επαναφόρτωση"],
  storageBlocked: [
    "Another GymTracker window is open with an older version. Close every other tab and reload.",
    "Ένα άλλο παράθυρο GymTracker είναι ανοιχτό με παλιότερη έκδοση. Κλείσε τις άλλες καρτέλες και φόρτωσε ξανά."
  ],
  storageFailed: ["Local storage could not be opened.", "Δεν άνοιξε η τοπική αποθήκευση."],

  clearSearch: ["Clear search", "Καθαρισμός αναζήτησης"],
  cancel: ["Cancel", "Άκυρο"],
  delete: ["Delete", "Διαγραφή"],
  create: ["Create", "Δημιουργία"],
  remove: ["Remove", "Αφαίρεση"],
  rename: ["Rename", "Μετονομασία"],
  save: ["Save", "Αποθήκευση"],
  done: ["Done", "Τέλος"],
  edit: ["Edit", "Επεξεργασία"],
  all: ["All", "Όλες"],
  nameRequired: ["Name is required", "Το όνομα είναι υποχρεωτικό"],

  programs: ["Programs", "Προγράμματα"],
  newProgram: ["New program", "Νέο πρόγραμμα"],
  programNamePlaceholder: ["Name (e.g. Chest)", "Όνομα (π.χ. Στήθος)"],
  programEmpty: ["No exercises in this program yet.", "Καμία άσκηση σε αυτό το πρόγραμμα ακόμα."],
  programOptions: ["Program options", "Επιλογές προγράμματος"],
  deleteProgram: ["Delete program", "Διαγραφή προγράμματος"],
  deleteProgramBody: [
    "\u00ab{name}\u00bb will be removed. Finished workouts stay.",
    "Το \u00ab{name}\u00bb θα αφαιρεθεί. Οι ολοκληρωμένες προπονήσεις παραμένουν."
  ],
  startNow: ["Start now", "Έναρξη τώρα"],
  startEmpty: ["Start empty workout", "Ελεύθερη προπόνηση"],
  shareProgram: ["Share program", "Κοινοποίηση προγράμματος"],
  shareAllPrograms: ["Share all programs", "Κοινοποίηση όλων των προγραμμάτων"],
  linkCopied: ["Link copied", "Ο σύνδεσμος αντιγράφηκε"],
  shareFailed: ["Could not create the link", "Δεν δημιουργήθηκε ο σύνδεσμος"],
  sharedProgram: ["Shared program", "Κοινοποιημένο πρόγραμμα"],
  sharedPrograms: ["Shared programs", "Κοινοποιημένα προγράμματα"],
  sharedHint: ["They are added to your programs. You set the weights yourself.", "Προστίθενται στα προγράμματά σου. Τα κιλά τα βάζεις εσύ."],
  importPrograms: ["Import", "Εισαγωγή"],
  programsImported: ["Added to your programs", "Προστέθηκαν στα προγράμματά σου"],
  invalidShare: ["This link is not valid or was cut off.", "Ο σύνδεσμος δεν είναι έγκυρος ή έχει κοπεί."],
  alreadyYours: ["already in your exercises", "υπάρχει ήδη στις ασκήσεις σου"],
  colSets: ["Sets", "Σετ"],
  colWeight: ["Weight ({unit})", "Βάρος ({unit})"],
  colSignedWeight: ["± Weight ({unit})", "± Βάρος ({unit})"],
  colTime: ["Time", "Χρόνος"],
  colDistance: ["Distance ({unit})", "Απόσταση ({unit})"],
  exerciseType: ["Type", "Τύπος"],
  typeWeightReps: ["Weight & reps", "Βάρος & επαναλήψεις"],
  typeBodyweight: ["Bodyweight", "Σωματικό βάρος"],
  typeDuration: ["Time", "Χρόνος"],
  typeDistanceDuration: ["Distance & time", "Απόσταση & χρόνος"],
  typeWeightDistance: ["Weight & distance", "Βάρος & απόσταση"],
  typeLocked: ["Once sets are logged, only weight and bodyweight can switch.", "Αφού καταγραφούν σετ, αλλάζει μόνο μεταξύ βάρους και σωματικού βάρους."],
  signedHint: ["+ adds weight, − is assistance.", "Το + είναι επιπλέον βάρος, το − υποβοήθηση."],
  colRest: ["Rest", "Διάλειμμα"],
  restAfterSet: ["Rest after set {n}", "Διάλειμμα μετά το σετ {n}"],
  addRest: ["Rest", "Διάλειμμα"],
  restBeforeNext: ["Rest before the next exercise", "Διάλειμμα πριν την επόμενη άσκηση"],
  setupPlaceholder: ["Note for this exercise", "Σχόλιο για τη συγκεκριμένη άσκηση"],
  addNote: ["Add note", "Προσθήκη σημείωσης"],
  editNote: ["Edit note", "Επεξεργασία σημείωσης"],
  neverTrained: ["Never", "Ποτέ"],
  trainedToday: ["Today", "Σήμερα"],
  trainedYesterday: ["Yesterday", "Χθες"],
  trainedDaysAgo: ["{days} days ago", "Πριν από {days} μέρες"],
  createNamed: ["Create \u00ab{name}\u00bb", "Δημιουργία \u00ab{name}\u00bb"],
  workout: ["Workout", "Προπόνηση"],
  sessionNamePlaceholder: ["Session name (e.g. Chest)", "Όνομα προπόνησης (π.χ. Στήθος)"],
  sessionNotes: ["Session notes", "Σημειώσεις προπόνησης"],
  addExercise: ["Add exercise", "Προσθήκη άσκησης"],
  noExercisesYet: ["No exercises yet. Add the first one below.", "Καμία άσκηση ακόμα. Πρόσθεσε την πρώτη παρακάτω."],
  finishWorkout: ["Finish workout", "Ολοκλήρωση προπόνησης"],
  finishShort: ["Finish", "Τέλος"],
  workoutFinished: ["Workout finished", "Η προπόνηση ολοκληρώθηκε"],
  discardWorkout: ["Discard empty workout?", "Απόρριψη άδειας προπόνησης;"],
  discardWorkoutBody: ["No set was completed, so there is nothing to save.", "Δεν ολοκληρώθηκε κανένα σετ, οπότε δεν υπάρχει κάτι να αποθηκευτεί."],
  discard: ["Discard", "Απόρριψη"],
  finished: ["Finished", "Ολοκληρωμένη"],
  workoutOptions: ["Workout options", "Επιλογές προπόνησης"],
  reopenWorkout: ["Reopen workout", "Άνοιγμα ξανά"],
  deleteWorkout: ["Delete workout", "Διαγραφή προπόνησης"],
  deleteWorkoutBody: ["This removes the session and all of its sets.", "Αφαιρεί την προπόνηση και όλα τα σετ της."],
  noWorkingSets: ["no working sets yet", "κανένα κύριο σετ ακόμα"],
  lastSession: ["Last {date}: {sets}", "Τελευταία {date}: {sets}"],
  addSet: ["Set", "Σετ"],
  addWarmup: ["Warm-up", "Ζέσταμα"],
  warmupMark: ["W", "Ζ"],
  colSet: ["#", "#"],
  colReps: ["Reps", "Επαναλήψεις"],
  setOptions: ["Set options", "Επιλογές σετ"],
  markWorking: ["Mark as working set", "Ορισμός ως κύριο σετ"],
  markWarmup: ["Mark as warm-up", "Ορισμός ως ζέσταμα"],
  deleteSet: ["Delete set", "Διαγραφή σετ"],
  openExerciseHistory: ["Open exercise history", "Άνοιγμα ιστορικού άσκησης"],
  moveUp: ["Move up", "Μετακίνηση πάνω"],
  moveDown: ["Move down", "Μετακίνηση κάτω"],
  moveEarlier: ["Move earlier", "Μετακίνηση πιο μπροστά"],
  replaceExercise: ["Replace exercise", "Αλλαγή άσκησης"],
  moveLater: ["Move later", "Μετακίνηση πιο μετά"],
  removeFromWorkout: ["Remove from workout", "Αφαίρεση από την προπόνηση"],
  removeExercise: ["Remove exercise", "Αφαίρεση άσκησης"],
  removeExerciseBody: ["Remove {name} and its sets from this workout?", "Να αφαιρεθεί η {name} και τα σετ της από αυτή την προπόνηση;"],
  searchExercises: ["Search exercises", "Αναζήτηση ασκήσεων"],
  noExerciseMatch: ["No exercise matches.", "Καμία άσκηση δεν ταιριάζει."],
  createNewExercise: ["Create new exercise", "Δημιουργία νέας άσκησης"],
  newExercise: ["New exercise", "Νέα άσκηση"],
  exerciseNamePlaceholder: ["Exercise name", "Όνομα άσκησης"],


  search: ["Search", "Αναζήτηση"],
  exerciseNotFound: ["Exercise not found.", "Η άσκηση δεν βρέθηκε."],
  heaviest: ["Heaviest ({unit})", "Μέγιστο βάρος ({unit})"],
  mostReps: ["Most reps", "Περισσότερες επαναλήψεις"],
  longestTime: ["Longest time", "Μεγαλύτερος χρόνος"],
  longestDistance: ["Longest distance ({unit})", "Μεγαλύτερη απόσταση ({unit})"],
  cardio: ["Cardio", "Αερόβια"],
  cardioTime: ["Time", "Χρόνος"],
  cardioDistance: ["Distance", "Απόσταση"],
  sessionsLabel: ["Sessions", "Προπονήσεις"],
  sessionsHeading: ["Sessions", "Προπονήσεις"],
  noLoggedSets: ["No logged sets for this exercise.", "Δεν υπάρχουν καταγεγραμμένα σετ για αυτή την άσκηση."],
  exerciseOptions: ["Exercise options", "Επιλογές άσκησης"],
  deleteExercise: ["Delete exercise", "Διαγραφή άσκησης"],
  deleteExerciseBody: [
    "Every set logged for it is deleted too.",
    "Διαγράφονται και όλα τα σετ που έχεις καταγράψει."
  ],

  statsTitle: ["Stats", "Στατιστικά"],
  workoutsRecent: ["Workouts in 7 days", "Προπονήσεις σε 7 μέρες"],
  setsRecent: ["Working sets in 7 days", "Κύρια σετ σε 7 μέρες"],
  setsPerMuscle: ["Sets per muscle", "Σετ ανά μυϊκή ομάδα"],
  muscleGroup: ["Primary muscle group", "Κύρια μυϊκή ομάδα"],
  secondaryMuscles: ["Secondary muscles (optional, count as half a set)", "Δευτερεύοντες μύες (προαιρετικό, μετράνε μισό σετ)"],
  progressPerExercise: ["Progress per exercise", "Πρόοδος ανά άσκηση"],
  baselineWas: ["Weekly average before: {sessions} · {sets}", "Εβδομαδιαίος μέσος όρος πριν: {sessions} · {sets}"],
  muscleNote: ["Last 7 days, compared with your weekly average before them.", "Τελευταίες 7 μέρες, σε σύγκριση με τον εβδομαδιαίο μέσο όρο πριν από αυτές."],
  muscleNoteNew: ["Last 7 days.", "Τελευταίες 7 μέρες."],
  showAll: ["Show all ({n})", "Εμφάνιση όλων ({n})"],
  previousWeeks: ["Previous weeks", "Προηγούμενες εβδομάδες"],
  settingsTitle: ["Settings", "Ρυθμίσεις"],
  preferences: ["Preferences", "Προτιμήσεις"],
  weightUnit: ["Units", "Μονάδες"],
  unitKg: ["Metric (kg, km)", "Μετρικό (kg, km)"],
  unitLb: ["Imperial (lb, mi)", "Αγγλοσαξονικό (lb, mi)"],
  backup: ["Backup", "Αντίγραφο"],
  language: ["Language", "Γλώσσα"],
  theme: ["Theme", "Θέμα"],
  themeSystem: ["System", "Σύστημα"],
  themeLight: ["Light", "Φωτεινό"],
  themeDark: ["Dark", "Σκούρο"],
  themeBlack: ["Black", "Μαύρο"],
  exportBackup: ["Export backup (JSON)", "Εξαγωγή αντιγράφου (JSON)"],
  importBackup: ["Import backup (JSON)", "Εισαγωγή αντιγράφου (JSON)"],
  backupInvalid: ["This file is not a GymTracker backup.", "Το αρχείο δεν είναι αντίγραφο του GymTracker."],
  backupNothingNew: ["Nothing new in this backup, everything is already here.", "Δεν βρέθηκε τίποτα καινούργιο, όλα υπάρχουν ήδη."],
  backupImportBody: ["Adds {items}. Nothing you already have is changed or deleted.", "Θα προστεθούν {items}. Τίποτα από όσα έχεις δεν αλλάζει ή σβήνεται."],
  backupImportDetails: ["Adds missing details to what you already have. Nothing is changed or deleted.", "Θα προστεθούν στοιχεία που λείπουν. Τίποτα δεν αλλάζει ή σβήνεται."],
  backupImported: ["Backup imported", "Το αντίγραφο εισήχθη"],
  backupExported: ["Backup exported", "Το αντίγραφο κατέβηκε"],

  ariaDecrease: ["decrease", "μείωση"],
  ariaIncrease: ["increase", "αύξηση"],
  ariaCompleteSet: ["complete set", "ολοκλήρωση σετ"],
  ariaExerciseOptions: ["exercise options", "επιλογές άσκησης"],
  ariaWorkoutOptions: ["workout options", "επιλογές προπόνησης"],
  workoutDuration: ["Workout duration", "Διάρκεια προπόνησης"],
  workoutDate: ["Workout date", "Ημερομηνία προπόνησης"],

  timerSkip: ["Skip", "Παράλειψη"]
};

const PLURALS = {
  set: [["set", "sets"], ["σετ", "σετ"]],
  exercise: [["exercise", "exercises"], ["άσκηση", "ασκήσεις"]],
  workingSet: [["working set", "working sets"], ["κύριο σετ", "κύρια σετ"]],
  session: [["session", "sessions"], ["προπόνηση", "προπονήσεις"]],
  program: [["program", "programs"], ["πρόγραμμα", "προγράμματα"]],
  rep: [["rep", "reps"], ["επανάληψη", "επαναλήψεις"]]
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

export function tn(count, key) {
  const entry = PLURALS[key];
  if (!entry) return `${count} ${key}`;
  const forms = entry[index] || entry[0];
  return `${count} ${count === 1 ? forms[0] : forms[1]}`;
}

const translateFrom = (map, value) => (current === "el" && map[value] ? map[value] : value);

export function relativeDay(iso) {
  if (!iso) return t("neverTrained");
  const day = 86400000;
  const from = new Date(`${iso}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today - from) / day);
  if (days <= 0) return t("trainedToday");
  if (days === 1) return t("trainedYesterday");
  return t("trainedDaysAgo", { days });
}

export const muscleGroupName = (value) => (current === "el" ? translateFrom(MUSCLE_GROUPS, value) : MUSCLE_NAMES_EN[value] || value);

export const exerciseMuscleName = (exercise) => muscleGroupName(exercise.muscle_group);
