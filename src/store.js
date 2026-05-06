const DB_KEY = "groupforge.db";
const SESSION_KEY = "groupforge.session";
const SHARED_API = "/api/db";

export function loadDb() {
  const sharedDb = requestSharedDb();
  if (sharedDb) {
    localStorage.setItem(DB_KEY, JSON.stringify(sharedDb));
    return normalizeDb(sharedDb);
  }

  const stored = localStorage.getItem(DB_KEY);
  if (!stored) return emptyDb();

  try {
    return normalizeDb(JSON.parse(stored));
  } catch {
    return emptyDb();
  }
}

export function saveDb(db) {
  const normalized = normalizeDb(db);
  localStorage.setItem(DB_KEY, JSON.stringify(normalized));
  saveSharedDb(normalized);
}

export function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY)) || {};
  } catch {
    return {};
  }
}

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createClassCode(db) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";

  do {
    code = Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  } while (db.classrooms.some((classroom) => classroom.classCode === code));

  return code;
}

export async function hashPassword(password) {
  const value = String(password || "");
  if (!crypto?.subtle) return btoa(value);

  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function findClassroomByCode(db, classCode) {
  return db.classrooms.find(
    (classroom) => classroom.classCode.toLowerCase() === String(classCode || "").trim().toLowerCase(),
  );
}

export function getTeacher(db, teacherId) {
  return db.teachers.find((teacher) => teacher.id === teacherId);
}

export function getClassroom(db, classroomId) {
  return db.classrooms.find((classroom) => classroom.id === classroomId);
}

export function getClassroomStudents(db, classroomId) {
  return db.students
    .filter((student) => student.classroomId === classroomId)
    .sort((first, second) => first.name.localeCompare(second.name));
}

export function getClassroomGroups(db, classroomId) {
  return db.groups
    .filter((group) => group.classroomId === classroomId)
    .sort((first, second) => first.sortOrder - second.sortOrder);
}

export function getGroupStudents(db, group) {
  return group.studentIds
    .map((studentId) => db.students.find((student) => student.id === studentId))
    .filter(Boolean)
    .sort((first, second) => first.name.localeCompare(second.name));
}

export function getGroupTasks(db, groupId) {
  return db.tasks
    .filter((task) => task.groupId === groupId)
    .sort((first, second) => new Date(second.updatedAt) - new Date(first.updatedAt));
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function emptyDb() {
  return {
    teachers: [],
    classrooms: [],
    students: [],
    groups: [],
    tasks: [],
  };
}

function normalizeDb(db) {
  return {
    ...emptyDb(),
    ...db,
    teachers: db?.teachers || [],
    classrooms: db?.classrooms || [],
    students: db?.students || [],
    groups: db?.groups || [],
    tasks: db?.tasks || [],
  };
}

function canUseSharedApi() {
  return location.protocol === "http:" || location.protocol === "https:";
}

function requestSharedDb() {
  if (!canUseSharedApi()) return null;

  try {
    const request = new XMLHttpRequest();
    request.open("GET", `${SHARED_API}?t=${Date.now()}`, false);
    request.setRequestHeader("Accept", "application/json");
    request.send();
    if (request.status !== 200) return null;
    return normalizeDb(JSON.parse(request.responseText));
  } catch {
    return null;
  }
}

function saveSharedDb(db) {
  if (!canUseSharedApi()) return;

  try {
    const request = new XMLHttpRequest();
    request.open("POST", SHARED_API, false);
    request.setRequestHeader("Content-Type", "application/json");
    request.send(JSON.stringify(db));
  } catch {
    // Keep localStorage fallback working if the shared API is unavailable.
  }
}
