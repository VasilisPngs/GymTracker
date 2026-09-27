import { showsAreas } from "./prefs.js";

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
  colTargetReps: ["Reps", "Επαναλήψεις"],
  colTargetWeight: ["Kg", "Κιλά"],
  colRest: ["Rest (seconds)", "Διάλειμμα (δευτερόλεπτα)"],
  restAfterSet: ["Rest after set {n}", "Διάλειμμα μετά το σετ {n}"],
  addRest: ["Rest", "Διάλειμμα"],
  restBeforeNext: ["Rest before the next exercise", "Διάλειμμα πριν την επόμενη άσκηση"],
  topSet: ["Top set", "Βαρύτερο σετ"],
  setupPlaceholder: ["Note for this exercise", "Σχόλιο για τη συγκεκριμένη άσκηση"],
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
  workoutFinished: ["Workout finished", "Η προπόνηση ολοκληρώθηκε"],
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
  colKg: ["Kg", "Κιλά"],
  colReps: ["Reps", "Επαναλήψεις"],
  setOptions: ["Set options", "Επιλογές σετ"],
  markWorking: ["Mark as working set", "Ορισμός ως κύριο σετ"],
  markWarmup: ["Mark as warm-up", "Ορισμός ως ζέσταμα"],
  deleteSet: ["Delete set", "Διαγραφή σετ"],
  openExerciseHistory: ["Open exercise history", "Άνοιγμα ιστορικού άσκησης"],
  moveUp: ["Move up", "Μετακίνηση πάνω"],
  moveDown: ["Move down", "Μετακίνηση κάτω"],
  moveEarlier: ["Move earlier", "Μετακίνηση πιο μπροστά"],
  replace: ["Replace", "Αλλαγή"],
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
  heaviest: ["Heaviest (kg)", "Μέγιστα κιλά"],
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
  workoutsThisWeek: ["Workouts this week", "Προπονήσεις αυτή την εβδομάδα"],
  workingSetsLabel: ["Working sets", "Κύρια σετ"],
  setsPerMuscle: ["Sets per muscle", "Σετ ανά μυϊκή ομάδα"],
  muscleGroup: ["Muscle group", "Μυϊκή ομάδα"],
  muscleRegion: ["Area (optional)", "Περιοχή (προαιρετικό)"],
  alsoWorks: ["Also works (optional, counts as half a set)", "Δουλεύει και (προαιρετικό, μετράει μισό σετ)"],
  generalRegion: ["General", "Γενικά"],
  progressPerExercise: ["Progress per exercise", "Πρόοδος ανά άσκηση"],
  lastWeekWas: ["Last week: {sessions} · {sets}", "Προηγούμενη εβδομάδα: {sessions} · {sets}"],
  thisWeek: ["This week (previous)", "Αυτή (προηγούμενη)"],
  previousWeeks: ["Previous weeks", "Προηγούμενες εβδομάδες"],
  settingsTitle: ["Settings", "Ρυθμίσεις"],
  appearance: ["Appearance", "Εμφάνιση"],
  backup: ["Backup", "Αντίγραφο"],
  language: ["Language", "Γλώσσα"],
  theme: ["Theme", "Θέμα"],
  muscleDetail: ["Muscle detail", "Ανάλυση μυών"],
  detailBasic: ["Basic: muscle groups", "Βασική: μυϊκές ομάδες"],
  detailAdvanced: ["Advanced: areas within each muscle", "Λεπτομερής: περιοχές κάθε μυός"],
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
  Abs: "Κοιλιακοί"
};

const MUSCLE_NAMES_EN = { LowerBack: "Lower back" };

const MUSCLE_PARTS = {
  "Chest.Upper": [["Upper", "Άνω"], ["Upper chest", "Άνω στήθος"]],
  "Chest.Middle": [["Middle", "Μέσο"], ["Middle chest", "Μέσο στήθος"]],
  "Chest.Lower": [["Lower", "Κάτω"], ["Lower chest", "Κάτω στήθος"]],
  "Back.UpperLats": [["Upper lats", "Άνω πλατύς"], ["Upper lats", "Άνω πλατύς"]],
  "Back.LowerLats": [["Lower lats", "Κάτω πλατύς"], ["Lower lats", "Κάτω πλατύς"]],
  "Back.Rhomboids": [["Rhomboids", "Ρομβοειδείς"], ["Rhomboids", "Ρομβοειδείς"]],
  "Shoulders.Front": [["Front", "Εμπρός"], ["Front delts", "Εμπρός ώμοι"]],
  "Shoulders.Side": [["Side", "Πλάγιοι"], ["Side delts", "Πλάγιοι ώμοι"]],
  "Shoulders.Rear": [["Rear", "Πίσω"], ["Rear delts", "Πίσω ώμοι"]],
  "Traps.Upper": [["Upper", "Άνω"], ["Upper traps", "Άνω τραπεζοειδείς"]],
  "Traps.Middle": [["Middle", "Μέσοι"], ["Middle traps", "Μέσοι τραπεζοειδείς"]],
  "Traps.Lower": [["Lower", "Κάτω"], ["Lower traps", "Κάτω τραπεζοειδείς"]],
  "Neck.Front": [["Front", "Μπροστά"], ["Front of neck", "Αυχένας μπροστά"]],
  "Neck.Back": [["Back", "Πίσω"], ["Back of neck", "Αυχένας πίσω"]],
  "Neck.Side": [["Side", "Πλάγια"], ["Side of neck", "Αυχένας πλάγια"]],
  "Biceps.LongHead": [["Outer", "Εξωτερικός"], ["Outer biceps", "Εξωτερικός δικέφαλος"]],
  "Biceps.ShortHead": [["Inner", "Εσωτερικός"], ["Inner biceps", "Εσωτερικός δικέφαλος"]],
  "Biceps.Brachialis": [["Underneath", "Βραχιόνιος"], ["Underneath biceps", "Βραχιόνιος"]],
  "Biceps.Brachioradialis": [["Forearm peak", "Βραχιονοκερκιδικός"], ["Forearm peak", "Βραχιονοκερκιδικός"]],
  "Triceps.LongHead": [["Long head", "Μακριά κεφαλή"], ["Triceps long head", "Μακριά κεφαλή τρικεφάλου"]],
  "Triceps.LateralHead": [["Outer", "Εξωτερικός"], ["Outer triceps", "Εξωτερικός τρικέφαλος"]],
  "Triceps.MedialHead": [["Inner", "Εσωτερικός"], ["Inner triceps", "Εσωτερικός τρικέφαλος"]],
  "Forearms.Flexors": [["Flexors", "Καμπτήρες"], ["Forearm flexors", "Καμπτήρες πήχη"]],
  "Forearms.Extensors": [["Extensors", "Εκτείνοντες"], ["Forearm extensors", "Εκτείνοντες πήχη"]],
  "Quads.RectusFemoris": [["Middle", "Ορθός μηριαίος"], ["Middle quad", "Ορθός μηριαίος"]],
  "Quads.Outer": [["Outer", "Εξωτερικό"], ["Outer quad", "Εξωτερικό τετρακέφαλο"]],
  "Quads.Inner": [["Teardrop", "Σταγόνα"], ["Inner quad (teardrop)", "Σταγόνα (εσωτερικό τετρακέφαλο)"]],
  "Quads.Deep": [["Deep", "Βαθύ"], ["Deep quad", "Βαθύ τετρακέφαλο"]],
  "Hamstrings.Outer": [["Outer", "Εξωτερικά"], ["Outer hamstring", "Εξωτερικά δικέφαλα μηριαία"]],
  "Hamstrings.Inner": [["Inner", "Εσωτερικά"], ["Inner hamstring", "Εσωτερικά δικέφαλα μηριαία"]],
  "Hamstrings.DeepInner": [["Deep inner", "Βαθιά εσωτερικά"], ["Deep inner hamstring", "Βαθιά εσωτερικά δικέφαλα μηριαία"]],
  "Glutes.Max": [["Glute max", "Μεγάλος"], ["Glute max", "Μεγάλος γλουτιαίος"]],
  "Glutes.Side": [["Side", "Πλάγιος"], ["Side glute", "Πλάγιος γλουτός"]],
  "Glutes.Deep": [["Deep", "Βαθύς"], ["Deep glute", "Βαθύς γλουτός"]],
  "Calves.Gastrocnemius": [["Calf", "Γαστροκνήμιος"], ["Calf", "Γαστροκνήμιος"]],
  "Calves.Soleus": [["Lower calf", "Κάτω γάμπα"], ["Lower calf", "Κάτω γάμπα"]],
  "Abs.Upper": [["Upper", "Άνω"], ["Upper abs", "Άνω κοιλιακοί"]],
  "Abs.Lower": [["Lower", "Κάτω"], ["Lower abs", "Κάτω κοιλιακοί"]],
  "Abs.Obliques": [["Obliques", "Πλάγιοι"], ["Obliques", "Πλάγιοι κοιλιακοί"]]
};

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

export const regionName = (group, region) => (MUSCLE_PARTS[`${group}.${region}`] || [[region, region]])[0][index];

export const exerciseMuscleName = (exercise) => {
  const part = showsAreas() && MUSCLE_PARTS[`${exercise.muscle_group}.${exercise.region}`];
  return part ? part[1][index] : muscleGroupName(exercise.muscle_group);
};
