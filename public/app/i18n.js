const STORAGE_KEY = "gymtracker.lang";
const LANGUAGES = ["en", "el"];

const STRINGS = {
  tabExercises: ["Exercises", "Ασκήσεις"],
  tabSettings: ["Settings", "Ρυθμίσεις"],

  statusSynced: ["Synced", "Συγχρονισμένο"],
  statusSyncing: ["Syncing", "Συγχρονισμός"],
  statusOffline: ["Offline", "Εκτός σύνδεσης"],
  statusRetry: ["Retrying", "Επανάληψη"],
  statusQueued: ["Queued", "Σε ουρά"],
  statusSignIn: ["Sign in", "Σύνδεση"],
  sessionExpired: ["Your Cloudflare Access session expired. Your changes are safe and queued.", "Η σύνδεση στο Cloudflare Access έληξε. Οι αλλαγές σου είναι ασφαλείς και σε ουρά."],
  reload: ["Reload", "Επαναφόρτωση"],
  storageBlocked: [
    "Another GymTracker window is open with an older version. Close every other tab and reload.",
    "Ένα άλλο παράθυρο GymTracker είναι ανοιχτό με παλιότερη έκδοση. Κλείσε τις άλλες καρτέλες και φόρτωσε ξανά."
  ],
  storageFailed: ["Local storage could not be opened.", "Δεν άνοιξε η τοπική αποθήκευση."],

  cancel: ["Cancel", "Άκυρο"],
  delete: ["Delete", "Διαγραφή"],
  create: ["Create", "Δημιουργία"],
  rename: ["Rename", "Μετονομασία"],
  save: ["Save", "Αποθήκευση"],
  done: ["Done", "Τέλος"],
  all: ["All", "Όλες"],

  exercisesTitle: ["Exercises", "Ασκήσεις"],
  newExercise: ["New exercise", "Νέα άσκηση"],
  exerciseNamePlaceholder: ["Name (e.g. Chest press, upstairs)", "Όνομα (π.χ. Πρέσα στήθους, πάνω)"],
  muscleGroup: ["Muscle group", "Μυϊκή ομάδα"],
  noExercises: ["No exercises yet. Add the first one.", "Καμία άσκηση ακόμα. Πρόσθεσε την πρώτη."],
  exerciseNotFound: ["Exercise not found.", "Η άσκηση δεν βρέθηκε."],
  lastDone: ["Last done {when}", "Τελευταία φορά {when}"],
  neverDone: ["Not done yet", "Δεν έχει γίνει ακόμα"],
  today: ["today", "σήμερα"],
  yesterday: ["yesterday", "χθες"],
  daysAgo: ["{days} days ago", "πριν από {days} μέρες"],

  machineSettings: ["Machine settings", "Ρυθμίσεις μηχανήματος"],
  settingsPlaceholder: ["e.g. seat 4, back 3", "π.χ. κάθισμα 4, πλάτη 3"],
  addSettings: ["Add machine settings", "Προσθήκη ρυθμίσεων"],
  note: ["Note", "Σημείωση"],
  addNote: ["Add note", "Προσθήκη σημείωσης"],
  editNote: ["Edit note", "Επεξεργασία σημείωσης"],
  setsHeading: ["Sets", "Σετ"],
  setsNote: ["Ticks clear by themselves 12 hours after the last one.", "Τα τικ σβήνουν μόνα τους 12 ώρες μετά το τελευταίο."],
  colSet: ["#", "#"],
  colWeight: ["Weight ({unit})", "Βάρος ({unit})"],
  colReps: ["Reps", "Επαναλήψεις"],
  addSet: ["Add set", "Προσθήκη σετ"],
  setOptions: ["Set {n}", "Σετ {n}"],
  deleteSet: ["Delete set", "Διαγραφή σετ"],
  rest: ["Rest", "Διάλειμμα"],
  restOff: ["Off", "Χωρίς"],
  restHint: ["Starts when you tick a set. 0:00 turns it off.", "Ξεκινά όταν τικάρεις ένα σετ. Με 0:00 απενεργοποιείται."],

  exerciseOptions: ["Exercise options", "Επιλογές άσκησης"],
  moveUp: ["Move up", "Μετακίνηση πάνω"],
  moveDown: ["Move down", "Μετακίνηση κάτω"],
  deleteExercise: ["Delete exercise", "Διαγραφή άσκησης"],
  deleteExerciseBody: ["Its sets, settings and note are deleted too.", "Διαγράφονται και τα σετ, οι ρυθμίσεις και η σημείωσή της."],

  settingsTitle: ["Settings", "Ρυθμίσεις"],
  preferences: ["Preferences", "Προτιμήσεις"],
  weightUnit: ["Weight unit", "Μονάδα βάρους"],
  unitKg: ["Kilograms (kg)", "Κιλά (kg)"],
  unitLb: ["Pounds (lb)", "Λίβρες (lb)"],
  language: ["Language", "Γλώσσα"],
  theme: ["Theme", "Θέμα"],
  themeSystem: ["System", "Σύστημα"],
  themeLight: ["Light", "Φωτεινό"],
  themeDark: ["Dark", "Σκούρο"],
  themeBlack: ["Black", "Μαύρο"],
  backup: ["Backup", "Αντίγραφο"],
  exportBackup: ["Export backup (JSON)", "Εξαγωγή αντιγράφου (JSON)"],
  importBackup: ["Import backup (JSON)", "Εισαγωγή αντιγράφου (JSON)"],
  importAction: ["Import", "Εισαγωγή"],
  backupInvalid: ["This file is not a GymTracker backup.", "Το αρχείο δεν είναι αντίγραφο του GymTracker."],
  backupNothingNew: ["Nothing new in this backup, everything is already here.", "Δεν βρέθηκε τίποτα καινούργιο, όλα υπάρχουν ήδη."],
  backupImportBody: ["Adds {items}. Nothing you already have is changed or deleted.", "Θα προστεθούν {items}. Τίποτα από όσα έχεις δεν αλλάζει ή σβήνεται."],
  backupImported: ["Backup imported", "Το αντίγραφο εισήχθη"],
  backupExported: ["Backup exported", "Το αντίγραφο κατέβηκε"],

  ariaDecrease: ["decrease", "μείωση"],
  ariaIncrease: ["increase", "αύξηση"],
  ariaCompleteSet: ["complete set", "ολοκλήρωση σετ"],

  timerSkip: ["Skip", "Παράλειψη"]
};

const PLURALS = {
  set: [["set", "sets"], ["σετ", "σετ"]],
  exercise: [["exercise", "exercises"], ["άσκηση", "ασκήσεις"]]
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

export function relativeDay(timestamp) {
  const day = new Date(timestamp);
  day.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today - day) / 86400000);
  if (days <= 0) return t("today");
  if (days === 1) return t("yesterday");
  return t("daysAgo", { days });
}

export const muscleGroupName = (value) => (current === "el" ? translateFrom(MUSCLE_GROUPS, value) : MUSCLE_NAMES_EN[value] || value);
