const STRINGS = {
  tabWorkout: "Προπόνηση",
  tabExercises: "Ασκήσεις",
  tabStats: "Στατιστικά",
  tabSettings: "Ρυθμίσεις",

  statusSignIn: "Σύνδεση",
  sessionExpired: "Η συνεδρία έληξε. Οι αλλαγές αποθηκεύονται τοπικά.",
  reload: "Επαναφόρτωση",
  storageBlocked: "Ένα άλλο παράθυρο GymTracker είναι ανοιχτό με παλιότερη έκδοση. Κλείστε τις άλλες καρτέλες και φορτώστε ξανά.",
  storageFailed: "Δεν άνοιξε η τοπική αποθήκευση",

  delete: "Διαγραφή",
  cancel: "Ακύρωση",
  ok: "Εντάξει",
  save: "Αποθήκευση",
  add: "Προσθήκη",
  done: "Τέλος",
  rename: "Μετονομασία",
  namePlaceholder: "Όνομα",
  all: "Όλες",
  undo: "Αναίρεση",
  setDeleted: "Το σετ διαγράφηκε",
  exerciseRemoved: "Η άσκηση αφαιρέθηκε",

  exercisesTitle: "Ασκήσεις",
  newExercise: "Νέα άσκηση",
  muscleGroup: "Μυϊκή ομάδα",
  noExercises: "Καμία άσκηση ακόμα",
  exerciseNotFound: "Η άσκηση δεν βρέθηκε",
  removedElsewhere: "Μπορεί να έχει διαγραφεί",

  machineSettings: "Ρυθμίσεις μηχανήματος",
  addSettings: "Προσθήκη ρυθμίσεων",
  notes: "Σημειώσεις",
  addNotes: "Προσθήκη σημειώσεων",
  setsHeading: "Σετ",
  colSet: "#",
  colWeight: "Κιλά",
  colReps: "Επαναλήψεις",
  addSet: "Προσθήκη σετ",
  deleteSet: "Διαγραφή σετ",
  rest: "Διάλειμμα",
  restOff: "Χωρίς",
  restHint: "Ξεκινά όταν ολοκληρώνετε ένα σετ. Με 0:00 απενεργοποιείται.",

  moveUp: "Μετακίνηση επάνω",
  moveDown: "Μετακίνηση κάτω",
  deleteExercise: "Διαγραφή άσκησης",
  deleteExerciseBody: "Αφαιρείται από τα προγράμματα και διαγράφονται τα στοιχεία της",
  historyLoss: "Διαγράφονται επίσης {sets} από {workouts} στο Ιστορικό",

  settingsTitle: "Ρυθμίσεις",
  preferences: "Προτιμήσεις",
  theme: "Θέμα",
  themeSystem: "Προεπιλογή συστήματος",
  themeLight: "Φωτεινό",
  themeDark: "Σκούρο",
  backup: "Αντίγραφο ασφαλείας",
  exportBackup: "Εξαγωγή αντιγράφου ασφαλείας",
  importBackup: "Εισαγωγή αντιγράφου ασφαλείας",
  importAction: "Εισαγωγή",
  backupInvalid: "Το αρχείο δεν είναι αντίγραφο ασφαλείας του GymTracker",
  backupNothingNew: "Όλα τα δεδομένα υπάρχουν ήδη",
  backupImportBody: "Θα προστεθούν {items}. Τα υπάρχοντα δεδομένα δεν αλλάζουν.",
  backupImported: "Το αντίγραφο ασφαλείας εισήχθη",
  backupExported: "Το αντίγραφο ασφαλείας κατέβηκε",
  unsyncedOne: "{count} αλλαγή δεν έχει συγχρονιστεί",
  unsyncedOther: "{count} αλλαγές δεν έχουν συγχρονιστεί",
  syncNow: "Συγχρονισμός τώρα",
  muscleGroups: "Μυϊκές ομάδες",
  addGroup: "Νέα ομάδα",
  noGroups: "Καμία μυϊκή ομάδα ακόμα",
  deleteGroup: "Διαγραφή μυϊκής ομάδας",
  deleteGroupBodyOne: "Διαγράφεται και η άσκησή της με τα σετ",
  deleteGroupBodyOther: "Διαγράφονται και οι {count} ασκήσεις της με τα σετ τους",
  otherGroup: "Άλλο",
  notifications: "Ειδοποιήσεις",
  restAlerts: "Τέλος διαλείμματος",
  restAlertsNote: "Και στο παρασκήνιο ή με κλειδωμένη οθόνη",
  notificationsBlocked: "Ενεργοποιήστε τις ειδοποιήσεις στις ρυθμίσεις της συσκευής",
  notificationsFailed: "Δεν ενεργοποιήθηκαν οι ειδοποιήσεις",
  notificationsExpired: "Ενεργοποιήστε ξανά τις ειδοποιήσεις στις Ρυθμίσεις",
  restAlertFailed: "Δεν προγραμματίστηκε η ειδοποίηση διαλείμματος",
  restOver: "Τέλος διαλείμματος",

  timerSkip: "Παράβλεψη",

  workoutTitle: "Προπόνηση",
  programsTitle: "Προγράμματα",
  newProgram: "Νέο πρόγραμμα",
  noPrograms: "Κανένα πρόγραμμα ακόμα",
  startWorkout: "Έναρξη",
  startEmpty: "Ελεύθερη προπόνηση",
  addExercise: "Προσθήκη άσκησης",
  remove: "Κατάργηση",
  moveLeft: "Μετακίνηση αριστερά",
  moveRight: "Μετακίνηση δεξιά",
  deleteProgram: "Διαγραφή προγράμματος",
  deleteProgramBody: "Οι ολοκληρωμένες προπονήσεις του διατηρούνται",
  finishShort: "Τέλος",
  finishWorkout: "Ολοκλήρωση προπόνησης",
  finishWorkoutBody: "Τα ολοκληρωμένα σετ ενημερώνουν τις Ασκήσεις",
  finishUntickedOne: "1 σετ δεν έχει ολοκληρωθεί και δεν θα αποθηκευτεί",
  finishUntickedOther: "{count} σετ δεν έχουν ολοκληρωθεί και δεν θα αποθηκευτούν",
  finishAction: "Ολοκλήρωση",
  workoutFinished: "Η προπόνηση ολοκληρώθηκε",
  discardWorkout: "Απόρριψη προπόνησης",
  discardWorkoutBody: "Τα σετ της διαγράφονται. Οι Ασκήσεις μένουν όπως είναι.",
  nothingTicked: "Κανένα σετ δεν έχει ολοκληρωθεί για αποθήκευση",
  discard: "Απόρριψη",
  removeFromWorkout: "Κατάργηση από την προπόνηση",
  exerciseCard: "Άνοιγμα άσκησης",
  statsTitle: "Στατιστικά",
  lastWeek: "Τελευταίες 7 μέρες",
  statWorkouts: "Προπονήσεις",
  statSets: "Σετ",
  averageBefore: "Μέσος όρος εβδομάδας: {value}",
  setsPerGroup: "Σετ ανά μυϊκή ομάδα",
  progressPerExercise: "Πρόοδος ανά άσκηση",
  progressNote: "Βαρύτερο σετ ανά προπόνηση. Στα ίδια κιλά, οι περισσότερες επαναλήψεις ανεβάζουν τη γραμμή.",
  noStats: "Δεν υπάρχουν στατιστικά ακόμα",
  noStatsHint: "Εμφανίζονται αφού ολοκληρώσετε μια προπόνηση",
  showAll: "Εμφάνιση όλων",
  historyTitle: "Ιστορικό",
  historyEmpty: "Καμία προπόνηση ακόμα",
  historyEmptyHint: "Οι ολοκληρωμένες προπονήσεις εμφανίζονται εδώ",
  workoutNotFound: "Η προπόνηση δεν βρέθηκε",
  deleteWorkout: "Διαγραφή προπόνησης",
  deleteWorkoutBody: "Διαγράφεται από το Ιστορικό και τα Στατιστικά. Οι Ασκήσεις μένουν όπως είναι.",
  duration: "Διάρκεια",
  durationHint: "Σε λεπτά",
  recordNote: "Οι αλλαγές εδώ δεν επηρεάζουν τις Ασκήσεις",
  heaviestSet: "Βαρύτερο σετ",
  modeBodyweight: "Σωματικό βάρος",
  back: "Πίσω",
  close: "Κλείσιμο",
  moreOptions: "Περισσότερες επιλογές",
  moreFor: "Επιλογές για \"{name}\"",
  removeNamed: "Κατάργηση \"{name}\"",
  deleteNamed: "Διαγραφή \"{name}\"",
  moveNamed: "Μετακίνηση \"{name}\"",
  setNumber: "Σετ {n}",
  setDone: "Σετ {n} ολοκληρώθηκε",
  increase: "Αύξηση",
  decrease: "Μείωση",
  restLess: "30 δευτερόλεπτα λιγότερα",
  restMore: "30 δευτερόλεπτα περισσότερα",
  mostReps: "Περισσότερες επαναλήψεις"
};

const PLURALS = {
  set: ["σετ", "σετ"],
  exercise: ["άσκηση", "ασκήσεις"],
  workout: ["προπόνηση", "προπονήσεις"],
  rep: ["επανάληψη", "επαναλήψεις"],
  program: ["πρόγραμμα", "προγράμματα"]
};

export const LOCALE = "el-GR";

const formatters = new Map();

export function formatter(Type, options = {}) {
  return formatters.getOrInsertComputed(`${Type.name}|${JSON.stringify(options)}`, () => new Type(LOCALE, options));
}

export function t(key, params) {
  const value = STRINGS[key];
  if (!value) return key;
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])));
}

const isOne = (count) => formatter(Intl.PluralRules).select(count) === "one";

export const number = (value) => formatter(Intl.NumberFormat, { maximumFractionDigits: 1 }).format(value);

export const weightFormat = () => formatter(Intl.NumberFormat, { style: "unit", unit: "kilogram", maximumFractionDigits: 2, useGrouping: false });

export const pluralForm = (count, key) => PLURALS[key][isOne(count) ? 0 : 1];

export const tn = (count, key) => `${number(count)} ${pluralForm(count, key)}`;

export const tc = (count, key) => t(`${key}${isOne(count) ? "One" : "Other"}`, { count });

export const historyLoss = ({ sets, workouts }) => (sets ? t("historyLoss", { sets: tn(sets, "set"), workouts: tn(workouts, "workout") }) : "");

export const sentences = (parts) => {
  const list = parts.filter(Boolean);
  return list.length > 1 ? list.map((part) => `${part}.`).join(" ") : list.join("");
};

export function dayStart(time, offset = 0) {
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + offset);
  return day.getTime();
}

export const daysBetween = (from, to) => Math.round((dayStart(to) - dayStart(from)) / 86400000);

export function relativeDay(timestamp) {
  const days = Math.max(0, daysBetween(timestamp, Date.now()));
  return formatter(Intl.RelativeTimeFormat, { numeric: "auto" }).format(-days, "day");
}
