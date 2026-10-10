const STORAGE_KEY = "gymnotes.lang";
const LANGUAGES = ["en", "el"];

const STRINGS = {
  tabExercises: ["Exercises", "Ασκήσεις"],
  tabSettings: ["Settings", "Ρυθμίσεις"],

  statusSignIn: ["Sign in", "Σύνδεση"],
  sessionExpired: ["Your Cloudflare Access session expired. Your changes are safe and queued.", "Η σύνδεση στο Cloudflare Access έληξε. Οι αλλαγές σου είναι ασφαλείς και σε ουρά."],
  reload: ["Reload", "Επαναφόρτωση"],
  storageBlocked: [
    "Another GymNotes window is open with an older version. Close every other tab and reload.",
    "Ένα άλλο παράθυρο GymNotes είναι ανοιχτό με παλιότερη έκδοση. Κλείσε τις άλλες καρτέλες και φόρτωσε ξανά."
  ],
  storageFailed: ["Local storage could not be opened.", "Δεν άνοιξε η τοπική αποθήκευση."],

  delete: ["Delete", "Διαγραφή"],
  rename: ["Rename", "Μετονομασία"],
  all: ["All", "Όλες"],

  exercisesTitle: ["Exercises", "Ασκήσεις"],
  newExercise: ["New exercise", "Νέα άσκηση"],
  exerciseNamePlaceholder: ["e.g. Chest press, upstairs", "π.χ. Πρέσα στήθους, πάνω"],
  muscleGroup: ["Muscle group", "Μυϊκή ομάδα"],
  chooseGroup: ["Choose", "Επιλογή"],
  noExercises: ["No exercises yet", "Καμία άσκηση ακόμα"],
  noExercisesHint: ["Add your first exercise to start.", "Πρόσθεσε την πρώτη σου άσκηση για να ξεκινήσεις."],
  exerciseNotFound: ["Exercise not found.", "Η άσκηση δεν βρέθηκε."],
  lastDone: ["Last done {when}", "Τελευταία φορά {when}"],
  neverDone: ["Not done yet", "Δεν έχει γίνει ακόμα"],

  machineSettings: ["Machine settings", "Ρυθμίσεις μηχανήματος"],
  settingsPlaceholder: ["e.g. seat 4, back 3", "π.χ. κάθισμα 4, πλάτη 3"],
  addSettings: ["Add machine settings", "Προσθήκη ρυθμίσεων"],
  notes: ["Notes", "Σημειώσεις"],
  notesPlaceholder: ["e.g. slow negative, pause at the bottom", "π.χ. αργή κάθοδος, παύση κάτω"],
  addNotes: ["Add notes", "Προσθήκη σημειώσεων"],
  setsHeading: ["Sets", "Σετ"],
  setsNote: ["Ticks clear by themselves 12 hours after the last one.", "Τα τικ σβήνουν μόνα τους 12 ώρες μετά το τελευταίο."],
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
  backupInvalid: ["This file is not a GymNotes backup.", "Το αρχείο δεν είναι αντίγραφο του GymNotes."],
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
  groupNamePlaceholder: ["Name", "Όνομα"],
  deleteGroup: ["Delete muscle group", "Διαγραφή μυϊκής ομάδας"],
  deleteGroupBodyOne: ["Its exercise and sets are deleted too.", "Διαγράφεται και η άσκησή της με τα σετ."],
  deleteGroupBodyOther: ["Its {count} exercises and their sets are deleted too.", "Διαγράφονται και οι {count} ασκήσεις της με τα σετ τους."],
  otherGroup: ["Other", "Άλλο"],
  restoreGroups: ["Restore default groups", "Επαναφορά προεπιλεγμένων ομάδων"],
  notifications: ["Notifications", "Ειδοποιήσεις"],
  restAlerts: ["End of rest", "Τέλος διαλείμματος"],
  restAlertsNote: ["Notifies you when rest ends, even in the background or with the phone locked.", "Σε ειδοποιεί όταν τελειώνει το διάλειμμα, ακόμα και στο παρασκήνιο ή με κλειδωμένο το κινητό."],
  notificationsBlocked: ["Notifications for GymNotes are off in iPhone Settings.", "Οι ειδοποιήσεις του GymNotes είναι κλειστές στις Ρυθμίσεις του iPhone."],
  notificationsFailed: ["Notifications could not be turned on.", "Δεν ενεργοποιήθηκαν οι ειδοποιήσεις."],
  restOver: ["Rest is over", "Τέλος διαλείμματος"],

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

const isOne = (count) => new Intl.PluralRules(locale()).select(count) === "one";

export function tn(count, key) {
  const forms = PLURALS[key][index];
  return `${count} ${isOne(count) ? forms[0] : forms[1]}`;
}

export const tc = (count, key) => t(`${key}${isOne(count) ? "One" : "Other"}`, { count });

export function relativeDay(timestamp) {
  const day = new Date(timestamp);
  day.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((today - day) / 86400000));
  return new Intl.RelativeTimeFormat(locale(), { numeric: "auto" }).format(-days, "day");
}

export const muscleGroupName = (value) => (current === "el" ? MUSCLE_GROUPS[value] : MUSCLE_NAMES_EN[value]) || value;
