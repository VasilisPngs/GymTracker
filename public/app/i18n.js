const STRINGS = {
  tabWorkout: "Προπόνηση",
  tabExercises: "Ασκήσεις",
  tabStats: "Στατιστικά",
  tabSettings: "Ρυθμίσεις",

  statusSignIn: "Σύνδεση",
  sessionExpired: "Η σύνδεση στο Cloudflare Access έληξε. Οι αλλαγές σας είναι ασφαλείς και σε ουρά.",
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
  noExercisesHint: "Προσθέστε την πρώτη σας άσκηση για να ξεκινήσετε",
  exerciseNotFound: "Η άσκηση δεν βρέθηκε",
  removedElsewhere: "Μπορεί να διαγράφηκε σε άλλη συσκευή",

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
  restHint: "Ξεκινά όταν τικάρετε ένα σετ. Με 0:00 απενεργοποιείται.",

  moveUp: "Μετακίνηση επάνω",
  moveDown: "Μετακίνηση κάτω",
  deleteExercise: "Διαγραφή άσκησης",
  deleteExerciseBody: "Διαγράφονται και τα σετ, οι ρυθμίσεις και οι σημειώσεις της",
  historyLoss: "Σβήνονται επίσης {sets} σε {workouts} του Ιστορικού",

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
  backupNothingNew: "Δεν βρέθηκε τίποτα καινούργιο, όλα υπάρχουν ήδη",
  backupImportBody: "Θα προστεθούν {items}. Τίποτα από όσα έχετε δεν αλλάζει ή σβήνεται.",
  backupImported: "Το αντίγραφο ασφαλείας εισήχθη",
  backupExported: "Το αντίγραφο ασφαλείας κατέβηκε",
  unsyncedOne: "{count} αλλαγή δεν έχει συγχρονιστεί",
  unsyncedOther: "{count} αλλαγές δεν έχουν συγχρονιστεί",
  syncNow: "Συγχρονισμός τώρα",
  muscleGroups: "Μυϊκές ομάδες",
  addGroup: "Νέα ομάδα",
  noGroups: "Καμία μυϊκή ομάδα ακόμα",
  noGroupsHint: "Προσθέστε μια μυϊκή ομάδα για να οργανώσετε τις ασκήσεις σας",
  deleteGroup: "Διαγραφή μυϊκής ομάδας",
  deleteGroupBodyOne: "Διαγράφεται και η άσκησή της με τα σετ",
  deleteGroupBodyOther: "Διαγράφονται και οι {count} ασκήσεις της με τα σετ τους",
  otherGroup: "Άλλο",
  notifications: "Ειδοποιήσεις",
  restAlerts: "Τέλος διαλείμματος",
  restAlertsNote: "Σας ειδοποιεί όταν τελειώνει το διάλειμμα, ακόμα και στο παρασκήνιο ή με κλειδωμένο το κινητό",
  notificationsBlocked: "Οι ειδοποιήσεις του GymTracker είναι κλειστές σε αυτή τη συσκευή",
  notificationsFailed: "Δεν ενεργοποιήθηκαν οι ειδοποιήσεις",
  notificationsExpired: "Ενεργοποιήστε ξανά τις ειδοποιήσεις στις Ρυθμίσεις",
  restAlertFailed: "Δεν προγραμματίστηκε η ειδοποίηση διαλείμματος",
  restOver: "Τέλος διαλείμματος",

  timerSkip: "Παράβλεψη",

  workoutTitle: "Προπόνηση",
  programsTitle: "Προγράμματα",
  newProgram: "Νέο πρόγραμμα",
  noPrograms: "Κανένα πρόγραμμα ακόμα",
  noProgramsHint: "Φτιάξτε ένα πρόγραμμα με τις ασκήσεις μιας μέρας",
  startWorkout: "Έναρξη",
  startEmpty: "Ελεύθερη προπόνηση",
  addExercise: "Προσθήκη άσκησης",
  remove: "Κατάργηση",
  moveLeft: "Μετακίνηση αριστερά",
  moveRight: "Μετακίνηση δεξιά",
  deleteProgram: "Διαγραφή προγράμματος",
  deleteProgramBody: "Οι ολοκληρωμένες προπονήσεις του μένουν στα Στατιστικά",
  finishShort: "Τέλος",
  finishWorkout: "Ολοκλήρωση προπόνησης",
  finishWorkoutBody: "Τα σετ με τικ ενημερώνουν τις κάρτες των ασκήσεων",
  finishUntickedOne: "1 σετ δεν έχει τικ και δεν θα αποθηκευτεί",
  finishUntickedOther: "{count} σετ δεν έχουν τικ και δεν θα αποθηκευτούν",
  finishAction: "Ολοκλήρωση",
  workoutFinished: "Η προπόνηση ολοκληρώθηκε",
  discardWorkout: "Απόρριψη προπόνησης",
  discardWorkoutBody: "Τα σετ της διαγράφονται και οι κάρτες των ασκήσεων μένουν όπως είναι",
  nothingTicked: "Κανένα σετ δεν έχει τικ, οπότε δεν υπάρχει κάτι να αποθηκευτεί",
  discard: "Απόρριψη",
  removeFromWorkout: "Κατάργηση από την προπόνηση",
  exerciseCard: "Κάρτα άσκησης",
  statsTitle: "Στατιστικά",
  lastWeek: "Τελευταίες 7 μέρες",
  statWorkouts: "Προπονήσεις",
  statSets: "Σετ",
  averageBefore: "Μέσος όρος πριν: {value}",
  setsPerGroup: "Σετ ανά μυϊκή ομάδα",
  progressPerExercise: "Πρόοδος ανά άσκηση",
  progressNote: "Η γραμμή ακολουθεί το βαρύτερο σετ κάθε προπόνησης. Με τα ίδια κιλά, οι περισσότερες επαναλήψεις ανεβάζουν λίγο την τελεία.",
  noStats: "Δεν υπάρχουν στατιστικά ακόμα",
  noStatsHint: "Ολοκληρώστε μια προπόνηση και θα εμφανιστούν εδώ",
  showAll: "Εμφάνιση όλων",
  historyTitle: "Ιστορικό",
  historyEmpty: "Καμία προπόνηση ακόμα",
  historyEmptyHint: "Οι ολοκληρωμένες προπονήσεις εμφανίζονται εδώ",
  workoutNotFound: "Η προπόνηση δεν βρέθηκε",
  deleteWorkout: "Διαγραφή προπόνησης",
  deleteWorkoutBody: "Φεύγει από τα Στατιστικά και το Ιστορικό. Οι κάρτες των ασκήσεων μένουν όπως είναι.",
  duration: "Διάρκεια",
  durationHint: "Συνολική διάρκεια προπόνησης σε λεπτά",
  recordNote: "Οι διορθώσεις εδώ αλλάζουν μόνο τα Στατιστικά. Οι κάρτες των ασκήσεων μένουν όπως είναι.",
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
  mostReps: "Περισσότερες επαναλήψεις",
  repsNote: "Η γραμμή ακολουθεί το σετ με τις περισσότερες επαναλήψεις σε κάθε προπόνηση"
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
