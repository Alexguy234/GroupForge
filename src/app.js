import {
  calculateTargetGroupSizes,
  evaluateGroup,
  generateGroups,
} from "./groupingAlgorithm.js";
import {
  clearSession,
  createClassCode,
  createId,
  findClassroomByCode,
  getClassroom,
  getClassroomGroups,
  getClassroomStudents,
  getGroupStudents,
  getGroupTasks,
  getTeacher,
  hashPassword,
  loadDb,
  loadSession,
  saveDb,
  saveSession,
  todayIso,
} from "./store.js";

const app = document.querySelector("#app");
let db = loadDb();
let session = loadSession();

const quizOptions = {
  workStyle: [
    "Leader / organizer",
    "Researcher",
    "Designer / creative",
    "Presenter",
    "Flexible helper",
  ],
  collaborationStyle: [
    "I like leading discussions",
    "I like sharing ideas equally",
    "I prefer clear assigned tasks",
    "I work best quietly and independently first",
  ],
  strongestSkill: [
    "Research",
    "Writing",
    "Slides / design",
    "Speaking / presenting",
    "Planning / organization",
  ],
};

const statusLabels = ["Not Started", "In Progress", "Done"];

window.addEventListener("hashchange", render);

document.addEventListener("click", (event) => {
  const routeButton = event.target.closest("[data-route]");
  if (routeButton) {
    event.preventDefault();
    routeTo(routeButton.dataset.route);
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;

  event.preventDefault();
  const { action } = actionButton.dataset;
  switch (action) {
    case "logout":
      clearSession();
      session = {};
      routeTo("landing");
      break;
    case "generate-groups":
      handleGenerateGroups(actionButton.dataset.classroomId);
      break;
    case "approve-groups":
      handleApproveGroups(actionButton.dataset.classroomId);
      break;
    case "edit-groups":
      handleEditGroups(actionButton.dataset.classroomId);
      break;
    case "toggle-lock":
      handleToggleLock(actionButton.dataset.classroomId);
      break;
    case "export-groups":
      handleExportGroups(actionButton.dataset.classroomId);
      break;
    case "copy-code":
      handleCopyCode(actionButton.dataset.code);
      break;
    case "kick-student":
      handleKickStudent(actionButton.dataset.studentId);
      break;
    case "seed-demo":
      handleSeedDemo();
      break;
  }
});

render();

function render() {
  db = loadDb();
  session = loadSession();

  const { name, id } = currentRoute();
  const view = getView(name, id);
  app.innerHTML = renderShell(view);
  bindRoute(name, id);
}

function getView(routeName, routeId) {
  if (routeName.startsWith("teacher") && !session.teacherId && routeName !== "teacher-login" && routeName !== "teacher-signup") {
    return teacherLoginView("Please log in to continue.");
  }

  if (routeName.startsWith("student") && !["student-join", "student-login"].includes(routeName) && !session.studentId) {
    return studentLoginView("Log back in to continue.");
  }

  switch (routeName) {
    case "teacher-signup":
      return teacherSignupView();
    case "teacher-login":
      return teacherLoginView();
    case "teacher-dashboard":
      return teacherDashboardView();
    case "teacher-classroom":
      return teacherClassroomView(routeId);
    case "teacher-progress":
      return teacherProgressView(routeId);
    case "student-join":
      return studentJoinView();
    case "student-login":
      return studentLoginView();
    case "student-quiz":
      return studentQuizView(routeId);
    case "student-workspace":
      return studentWorkspaceView(routeId);
    default:
      return landingView();
  }
}

function bindRoute(routeName, routeId) {
  if (routeName === "teacher-signup") bindTeacherSignup();
  if (routeName === "teacher-login") bindTeacherLogin();
  if (routeName === "teacher-dashboard") bindTeacherDashboard();
  if (routeName === "teacher-classroom") bindTeacherClassroom(routeId);
  if (routeName === "student-join") bindStudentJoin();
  if (routeName === "student-login") bindStudentLogin();
  if (routeName === "student-quiz") bindStudentQuiz(routeId);
  if (routeName === "student-workspace") bindStudentWorkspace(routeId);
}

function renderShell(view) {
  return `
    <header class="topbar">
      <button class="brand" data-route="landing" aria-label="GroupForge home">
        <span class="brand-mark">GF</span>
        <span>GroupForge</span>
      </button>
      <nav class="topnav">
        ${session.teacherId ? `<button class="ghost-button" data-route="teacher-dashboard">Dashboard</button>` : ""}
        ${session.studentId ? workspaceNavButton() : ""}
        ${
          session.teacherId || session.studentId
            ? `<button class="ghost-button" data-action="logout">Sign Out</button>`
            : `<button class="ghost-button" data-route="teacher-login">Teacher Login</button><button class="ghost-button" data-route="student-login">Returning Student</button><button class="primary-button" data-route="student-join">New Student</button>`
        }
      </nav>
    </header>
    <main>${view}</main>
  `;
}

function workspaceNavButton() {
  const student = db.students.find((item) => item.id === session.studentId);
  if (!student) return "";
  return `<button class="ghost-button" data-route="student-workspace/${student.id}">Workspace</button>`;
}

function landingView() {
  return `
    <section class="hero-band">
      <div class="hero-copy">
        <p class="eyebrow">Classroom Group Projects</p>
        <h1>GroupForge</h1>
        <p>Create balanced student teams, approve groups before students see them, and track project work as it happens.</p>
        <div class="button-row">
          <button class="primary-button" data-route="teacher-login">Teacher Login</button>
          <button class="secondary-button" data-route="student-join">New Student? Join a Class</button>
          <button class="ghost-button light" data-route="student-login">Returning Student? Log Back In</button>
        </div>
      </div>
      <div class="hero-panel" aria-label="GroupForge preview">
        <div class="preview-board">
          <div class="preview-classroom-card">
            <span>Period 3 Science</span>
            <strong>Code X7Q92B</strong>
          </div>
          <div class="preview-group">
            <span>Generated Group</span>
            <b>Alex, Maya, Jordan, Sam</b>
          </div>
          <div class="preview-progress">
            <span>Project Progress</span>
            <div class="progress-bar"><span style="width: 72%"></span></div>
            <b>72%</b>
          </div>
          <div class="preview-note">Balanced skills, real classmate choices, teacher approval, task tracking</div>
        </div>
      </div>
    </section>
    <section class="home-sections">
      <div class="home-section">
        <div>
          <p class="eyebrow">For Teachers</p>
          <h2>Make Groups Without the Guesswork</h2>
          <p>Create a classroom, share one clear class code, review student quiz responses, generate balanced groups, make edits, approve the final teams, and monitor contribution across every project group.</p>
        </div>
        <div class="step-list">
          ${homeStep("1", "Create a classroom and get a class code.")}
          ${homeStep("2", "Students join with the code and complete a short quiz.")}
          ${homeStep("3", "GroupForge balances skills, partner requests, and avoid-pair notes.")}
          ${homeStep("4", "Approve or edit groups, then track project progress.")}
        </div>
      </div>
      <div class="home-section">
        <div>
          <p class="eyebrow">For Students</p>
          <h2>Join Once, Return Anytime</h2>
          <p>Students create a simple PIN when joining. They can log back in later, finish the quiz, see their approved group, create their own tasks, and update progress without creating duplicates.</p>
        </div>
        <div class="preview-gallery">
          <article class="classroom-card sample-card">
            <h3>Example Classroom</h3>
            <div class="code-box">X7Q92B</div>
            <p>28 expected students, groups of 4</p>
          </article>
          <article class="group-card sample-card">
            <h3>Group 1</h3>
            <div class="chip-cloud">
              <span class="student-chip">Presenter</span>
              <span class="student-chip">Researcher</span>
              <span class="student-chip">Designer</span>
              <span class="student-chip">Organizer</span>
            </div>
            <div class="success-line">Different skills, no avoid-pair conflicts</div>
          </article>
          <article class="metric-card sample-card">
            <span>Group Progress</span>
            <strong>72%</strong>
            <div class="progress-bar"><span style="width: 72%"></span></div>
          </article>
        </div>
      </div>
    </section>
  `;
}

function homeStep(number, text) {
  return `
    <div class="home-step">
      <span>${number}</span>
      <p>${text}</p>
    </div>
  `;
}

function teacherSignupView() {
  return authPanel(
    "Create Teacher Account",
    "Set up your classroom workspace.",
    `
      <form id="teacher-signup-form" class="stacked-form">
        <label>Name<input name="name" required autocomplete="name" /></label>
        <label>Email<input name="email" required type="email" autocomplete="email" /></label>
        <label>Password<input name="password" required type="password" minlength="6" autocomplete="new-password" /></label>
        <label>Confirm Password<input name="confirmPassword" required type="password" minlength="6" autocomplete="new-password" /></label>
        <label>School name <span class="optional">optional</span><input name="schoolName" autocomplete="organization" /></label>
        <p id="auth-message" class="form-message"></p>
        <button class="primary-button wide" type="submit">Create Account</button>
      </form>
      <button class="text-button" data-route="teacher-login">Already Have an Account?</button>
    `,
  );
}

function teacherLoginView(message = "") {
  return authPanel(
    "Teacher Login",
    "Open your dashboard.",
    `
      <form id="teacher-login-form" class="stacked-form">
        <label>Email<input name="email" required type="email" autocomplete="email" /></label>
        <label>Password<input name="password" required type="password" autocomplete="current-password" /></label>
        <p id="auth-message" class="form-message ${message ? "is-visible" : ""}">${escapeHtml(message)}</p>
        <button class="primary-button wide" type="submit">Log In</button>
      </form>
      <div class="split-actions">
        <button class="text-button" data-route="teacher-signup">Create Account</button>
        <button class="text-button" data-action="seed-demo">Load Demo Classroom</button>
      </div>
    `,
  );
}

function authPanel(title, subtitle, content) {
  return `
    <section class="auth-layout">
      <div class="auth-card">
        <p class="eyebrow">GroupForge</p>
        <h1>${title}</h1>
        <p>${subtitle}</p>
        ${content}
      </div>
    </section>
  `;
}

function teacherDashboardView() {
  const teacher = getTeacher(db, session.teacherId);
  const classrooms = db.classrooms.filter((classroom) => classroom.teacherId === teacher?.id);

  return `
    <section class="page-grid">
      <div class="page-title">
        <div>
        <p class="eyebrow">Teacher Dashboard</p>
          <h1>Welcome, ${escapeHtml(teacher?.name || "teacher")}</h1>
        </div>
      </div>

      <section class="panel">
          <h2>Create Classroom</h2>
        <form id="classroom-form" class="classroom-form">
          <label>Class Name<input name="className" required placeholder="Period 3 Science" /></label>
          <label>Subject<input name="subject" required placeholder="Science" /></label>
          <label>Period <span class="optional">optional</span><input name="period" placeholder="3" /></label>
          <label>Expected Students<input name="expectedStudentCount" required type="number" min="1" value="28" /></label>
          <label>Students Per Group<input name="desiredGroupSize" required type="number" min="2" max="8" value="4" /></label>
          <label>Project Title <span class="optional">optional</span><input name="projectTitle" placeholder="Energy Systems Presentation" /></label>
          <label class="full-span">Project Description <span class="optional">optional</span><textarea name="projectDescription" rows="3"></textarea></label>
          <button class="primary-button" type="submit">Create Classroom</button>
        </form>
      </section>

      <section class="panel">
        <div class="section-heading">
          <h2>Your Classrooms</h2>
          <span class="count-pill">${classrooms.length}</span>
        </div>
        ${
          classrooms.length
            ? `<div class="classroom-grid">${classrooms.map(classroomCard).join("")}</div>`
            : `<div class="empty-state">Create your first classroom to generate a class code.</div>`
        }
      </section>
    </section>
  `;
}

function classroomCard(classroom) {
  const students = getClassroomStudents(db, classroom.id);
  const completed = students.filter((student) => student.quizCompleted).length;
  const groups = getClassroomGroups(db, classroom.id);
  const overExpected = students.length > classroom.expectedStudentCount;

  return `
    <article class="classroom-card">
      <div>
        <h3>${escapeHtml(classroom.className)}</h3>
        <p>${escapeHtml(classroom.subject)}${classroom.period ? ` - Period ${escapeHtml(classroom.period)}` : ""}</p>
      </div>
      <div class="code-box">${escapeHtml(classroom.classCode)}</div>
      <div class="stat-row">
        <span>${students.length}/${classroom.expectedStudentCount} students</span>
        <span>${completed} Quizzes</span>
        <span>${groups.length} Groups</span>
        <span>${classroom.groupsApproved ? "Approved" : "Not Approved"}</span>
      </div>
      ${overExpected ? `<p class="warning-text">Expected class size exceeded.</p>` : ""}
      <div class="button-row tight">
        <button class="primary-button small" data-route="teacher-classroom/${classroom.id}">Open</button>
        <button class="ghost-button small" data-route="teacher-progress/${classroom.id}">Progress</button>
      </div>
    </article>
  `;
}

function classCodeCard(classroom) {
  return `
    <section class="class-code-card">
      <div>
        <p class="eyebrow">Give This Code To Students</p>
        <h2>Class Code: <span>${escapeHtml(classroom.classCode)}</span></h2>
        <p>Students use this code to create their profile or log back in later.</p>
      </div>
      <button class="primary-button" data-action="copy-code" data-code="${escapeAttribute(classroom.classCode)}">Copy Code</button>
    </section>
  `;
}

function groupGeneratorPreview() {
  return `
    <div class="generator-preview">
      <h3>Example Grouping Preview</h3>
      <p class="section-help">The algorithm does more than keep the same list in order. It tests many possible groupings and keeps the strongest one.</p>
      <div class="mini-columns grouping-demo">
        <div>
          <strong>Before Grouping: Class List Order</strong>
          <span>Alex - Presenter</span>
          <span>Jordan - Designer</span>
          <span>Sam - Organizer</span>
          <span>Maya - Researcher</span>
          <span>Noah - Presenter</span>
          <span>Riley - Writer</span>
          <span>Taylor - Researcher</span>
          <span>Priya - Organizer</span>
        </div>
        <div>
          <strong>Generated Groups: Balanced Mix</strong>
          <span>Group 1: Alex, Maya, Jordan, Sam</span>
          <span>Why: presenter, researcher, designer, organizer</span>
          <span>Group 2: Noah, Riley, Taylor, Priya</span>
          <span>Why: presenter, writer, researcher, organizer</span>
        </div>
      </div>
      <div class="success-line">Groups are reordered for skill variety, avoid-pair safety, and the teacher’s group size setting.</div>
    </div>
  `;
}

function teacherClassroomView(classroomId) {
  const classroom = getClassroom(db, classroomId);
  if (!classroom) return notFoundView("Classroom not found.");

  const students = getClassroomStudents(db, classroom.id);
  const groups = getClassroomGroups(db, classroom.id);
  const quizCompleted = students.filter((student) => student.quizCompleted).length;
  const targetSizes = calculateTargetGroupSizes(
    students.length,
    classroom.desiredGroupSize,
    classroom.groupSettings || {},
  );
  const overExpected = students.length > classroom.expectedStudentCount;

  return `
    <section class="page-grid">
      <div class="page-title with-actions">
        <div>
          <p class="eyebrow">Teacher Classroom</p>
          <h1>${escapeHtml(classroom.className)}</h1>
          <p>${escapeHtml(classroom.subject)}${classroom.period ? ` - Period ${escapeHtml(classroom.period)}` : ""}</p>
        </div>
        <div class="button-row">
          <button class="ghost-button" data-route="teacher-dashboard">Dashboard</button>
          <button class="primary-button" data-route="teacher-progress/${classroom.id}">Progress</button>
        </div>
      </div>

      ${classCodeCard(classroom)}

      <section class="metrics-strip">
        ${metricCard("Students", `${students.length}/${classroom.expectedStudentCount}`, overExpected ? "warning" : "")}
        ${metricCard("Quiz Complete", `${quizCompleted}/${students.length || 0}`, "")}
        ${metricCard("Group Size", classroom.desiredGroupSize, "")}
        ${metricCard("Group Plan", targetSizes.length ? targetSizes.join(", ") : "No students", "")}
      </section>

      ${overExpected ? `<div class="alert-panel">This classroom has more joined students than expected. Group generation will include everyone who joined.</div>` : ""}

      <section class="two-column">
        <div class="panel">
          <div class="section-heading">
            <h2>Students</h2>
            <span class="count-pill">${students.length}</span>
          </div>
          ${studentRoster(students)}
        </div>

        <div class="panel">
          <div class="section-heading">
            <div>
              <h2>Choose How Groups Should Be Made</h2>
              <p class="section-help">Generate groups, review them, then approve them for students.</p>
            </div>
            <span class="status-pill ${classroom.groupsApproved ? "good" : ""}">${classroom.groupsApproved ? "Approved" : groups.length ? "Review Needed" : "Not Generated"}</span>
          </div>
          <form id="group-settings-form" class="settings-form">
            <label>Students Per Group<input name="desiredGroupSize" type="number" min="2" max="8" value="${classroom.desiredGroupSize}" /></label>
            ${checkbox("prioritizeBalancedSkills", "Balance Skills", "Try to make sure each group has different strengths, like research, writing, design, and presenting.", classroom.groupSettings?.prioritizeBalancedSkills !== false)}
            ${checkbox("prioritizeFriends", "Respect Preferred Partners", "Try to place students with classmates they requested, but only if it does not make groups unfair.", classroom.groupSettings?.prioritizeFriends !== false)}
            ${checkbox("enforceAvoidPairings", "Avoid Conflicts", "Do not place students together if one student listed the other as someone they prefer not to work with.", classroom.groupSettings?.enforceAvoidPairings !== false)}
            ${checkbox("allowSmallerLeftover", "Allow One Smaller Group", "Use a smaller final group when the class size does not divide evenly.", classroom.groupSettings?.allowSmallerLeftover !== false)}
            ${checkbox("balanceLeftoverStudents", "Keep Group Sizes Even", "Spread leftover students across groups instead of making one group much smaller.", classroom.groupSettings?.balanceLeftoverStudents !== false)}
            <button class="primary-button" type="button" data-action="generate-groups" data-classroom-id="${classroom.id}">${groups.length ? "Regenerate Groups" : "Generate Groups"}</button>
            <p class="button-help">Students will not see groups until you approve them.</p>
          </form>
          ${groupGeneratorPreview()}
        </div>
      </section>

      <section class="panel">
        <div class="section-heading">
          <h2>Project Details</h2>
          <span class="status-pill">${classroom.projectTitle ? "Ready" : "Draft"}</span>
        </div>
        <form id="project-form" class="project-form">
          <label>Project Title<input name="projectTitle" value="${escapeAttribute(classroom.projectTitle || "")}" /></label>
          <label>Project Description<textarea name="projectDescription" rows="3">${escapeHtml(classroom.projectDescription || "")}</textarea></label>
          <button class="secondary-button" type="submit">Save Project</button>
        </form>
      </section>

      <section class="panel">
        <div class="section-heading">
          <h2>Review Groups</h2>
          <div class="button-row tight">
            <button class="ghost-button small" type="button" data-action="edit-groups" data-classroom-id="${classroom.id}" ${groups.length ? "" : "disabled"}>Edit Groups</button>
            <button class="primary-button small" type="button" data-action="approve-groups" data-classroom-id="${classroom.id}" ${groups.length ? "" : "disabled"}>${classroom.groupsApproved ? "Approved" : "Approve Groups"}</button>
            <button class="ghost-button small" type="button" data-action="export-groups" data-classroom-id="${classroom.id}" ${groups.length ? "" : "disabled"}>Export Groups</button>
          </div>
        </div>
        ${
          groups.length
            ? `<div class="group-grid">${groups.map((group) => teacherGroupCard(classroom, group)).join("")}</div>`
            : `<div class="empty-state">Generate groups once students have joined and submitted quiz responses.</div>`
        }
      </section>
    </section>
  `;
}

function studentRoster(students) {
  if (!students.length) return `<div class="empty-state">Students will appear here after joining with the class code.</div>`;
  return `
    <div class="student-list">
      ${students.map(studentRosterItem).join("")}
    </div>
  `;
}

function studentRosterItem(student) {
  const answers = student.quizAnswers || {};
  return `
    <details class="student-row">
      <summary>
        <div>
          <strong>${escapeHtml(student.name)}</strong>
          <span>${student.quizCompleted ? "Quiz Complete" : "Quiz Pending"}</span>
        </div>
        <span class="status-pill ${student.groupId ? "good" : ""}">${student.groupId ? "Grouped" : "Ungrouped"}</span>
      </summary>
      ${
        student.quizCompleted
          ? `
            <div class="quiz-response-grid">
              <div><span>Role</span><strong>${escapeHtml(answers.workStyle)}</strong></div>
              <div><span>Collaboration</span><strong>${escapeHtml(answers.collaborationStyle)}</strong></div>
              <div><span>Strength</span><strong>${escapeHtml(answers.strongestSkill)}</strong></div>
              <div><span>Preferred</span><strong>${escapeHtml(formatPartnerList(answers.preferredPartners, student.classroomId) || "None Listed")}</strong></div>
              <div><span>Avoid</span><strong>${escapeHtml(formatPartnerList(answers.avoidPartners, student.classroomId) || "None Listed")}</strong></div>
            </div>
          `
          : `<div class="quiz-response-grid"><div><span>Status</span><strong>Waiting For Submission</strong></div></div>`
      }
      <div class="student-danger-zone">
        <button class="danger-button small" type="button" data-action="kick-student" data-student-id="${student.id}">Remove Student</button>
        <span>Use this for accidental duplicates, extra joins, or disruptive entries.</span>
      </div>
    </details>
  `;
}

function teacherGroupCard(classroom, group) {
  const students = getGroupStudents(db, group);
  const skillText = compact(students.map((student) => student.quizAnswers?.strongestSkill)).join(", ") || "No Skills Yet";
  const styleText = compact(students.map((student) => student.quizAnswers?.workStyle)).join(", ") || "No Roles Yet";
  const locked = classroom.groupsLocked;

  return `
    <article class="group-card" data-drop-group="${group.id}">
      <form class="rename-form" data-group-id="${group.id}">
        <input name="groupName" value="${escapeAttribute(group.name)}" aria-label="Group name" />
        <button class="ghost-button tiny" type="submit">Rename</button>
      </form>
      <div class="compatibility">
        <span>Compatibility</span>
        <strong>${group.compatibilityScore ?? 0}%</strong>
      </div>
      <div class="progress-bar thin"><span style="width: ${group.compatibilityScore || 0}%"></span></div>
      <div class="chip-cloud">
        ${students
          .map(
            (student) => `
              <span class="student-chip" draggable="${locked ? "false" : "true"}" data-student-id="${student.id}" data-from-group="${group.id}">
                ${escapeHtml(student.name)}
              </span>
            `,
          )
          .join("")}
      </div>
      <dl class="mini-list">
        <div><dt>Strengths</dt><dd>${escapeHtml(skillText)}</dd></div>
        <div><dt>Styles</dt><dd>${escapeHtml(styleText)}</dd></div>
      </dl>
      <p class="explanation">${escapeHtml(group.explanation || "")}</p>
      ${
        group.warnings?.length
          ? `<div class="warning-list">${group.warnings.map((warning) => `<span>${escapeHtml(warning)}</span>`).join("")}</div>`
          : `<div class="success-line">No Warning Flags</div>`
      }
    </article>
  `;
}

function studentJoinView(message = "") {
  return authPanel(
    "New Student? Join a Class",
    "Create one student profile with your class code and PIN.",
    `
      <form id="student-join-form" class="stacked-form">
        <label>Full Name<input name="name" required autocomplete="name" /></label>
        <label>Class Code<input name="classCode" required maxlength="8" class="code-input" /></label>
        <label>Create PIN or Password<input name="password" required type="password" minlength="3" autocomplete="new-password" /></label>
        <label>Confirm PIN or Password<input name="confirmPassword" required type="password" minlength="3" autocomplete="new-password" /></label>
        <p id="join-message" class="form-message ${message ? "is-visible" : ""}">${escapeHtml(message)}</p>
        <button class="primary-button wide" type="submit">Join Class</button>
      </form>
      <button class="text-button" data-route="student-login">Returning Student? Log Back In</button>
    `,
  );
}

function studentLoginView(message = "") {
  return authPanel(
    "Returning Student Login",
    "Use your class code, name, and PIN to open your workspace.",
    `
      <form id="student-login-form" class="stacked-form">
        <label>Class Code<input name="classCode" required maxlength="8" class="code-input" autocomplete="off" /></label>
        <label>Full Name<input name="name" required list="student-login-names" autocomplete="name" /></label>
        <datalist id="student-login-names"></datalist>
        <label>PIN or Password<input name="password" required type="password" autocomplete="current-password" /></label>
        <p id="student-login-message" class="form-message ${message ? "is-visible" : ""}">${escapeHtml(message)}</p>
        <button class="primary-button wide" type="submit">Log Back In</button>
      </form>
      <button class="text-button" data-route="student-join">New Student? Join a Class</button>
    `,
  );
}

function studentQuizView(studentId) {
  const student = db.students.find((item) => item.id === studentId);
  if (!student) return notFoundView("Student not found.");
  const classroom = getClassroom(db, student.classroomId);
  const classmates = getClassroomStudents(db, student.classroomId).filter((classmate) => classmate.id !== student.id);
  const preferredPartnerIds = normalizePartnerIds(student.quizAnswers?.preferredPartners, classmates);
  const avoidPartnerIds = normalizePartnerIds(student.quizAnswers?.avoidPartners, classmates);

  return `
    <section class="auth-layout wide-auth">
      <div class="auth-card quiz-card">
        <p class="eyebrow">${escapeHtml(classroom?.className || "Classroom")}</p>
        <h1>Group Preference Quiz</h1>
        <form id="student-quiz-form" class="quiz-form">
          ${radioGroup("workStyle", "When doing a group project, what role do you usually take?", quizOptions.workStyle, student.quizAnswers?.workStyle)}
          ${radioGroup("collaborationStyle", "How do you usually like to work?", quizOptions.collaborationStyle, student.quizAnswers?.collaborationStyle)}
          ${radioGroup("strongestSkill", "Which part of a project are you strongest at?", quizOptions.strongestSkill, student.quizAnswers?.strongestSkill)}
          ${partnerPicker("preferredPartners", "Preferred Partners", "Choose up to 3 classmates.", classmates, preferredPartnerIds, 3)}
          ${partnerPicker("avoidPartners", "Avoid Pairing", "Optional and private to your teacher.", classmates, avoidPartnerIds)}
          <p id="quiz-message" class="form-message"></p>
          <button class="primary-button wide" type="submit">Submit Quiz</button>
        </form>
      </div>
    </section>
  `;
}

function studentWorkspaceView(studentId) {
  const student = db.students.find((item) => item.id === studentId);
  if (!student) return notFoundView("Student not found.");
  const classroom = getClassroom(db, student.classroomId);
  const group = db.groups.find((item) => item.id === student.groupId);

  if (!student.quizCompleted) {
    return `
      <section class="auth-layout">
        <div class="auth-card">
          <p class="eyebrow">${escapeHtml(classroom?.className || "Classroom")}</p>
          <h1>Finish Your Quiz</h1>
          <button class="primary-button wide" data-route="student-quiz/${student.id}">Open Quiz</button>
        </div>
      </section>
    `;
  }

  if (!group || !classroom?.groupsApproved) {
    return `
      <section class="page-grid">
        <div class="page-title">
          <div>
            <p class="eyebrow">${escapeHtml(classroom?.className || "Classroom")}</p>
            <h1>Group Waiting Room</h1>
            <p>Hi, ${escapeHtml(student.name)}. Your quiz is complete. Your group workspace will appear after your teacher approves the groups.</p>
          </div>
        </div>
      </section>
    `;
  }

  const members = getGroupStudents(db, group);
  const tasks = getGroupTasks(db, group.id);
  const metrics = getGroupMetrics(group);

  return `
    <section class="page-grid">
      <div class="page-title with-actions">
        <div>
          <p class="eyebrow">Student Workspace</p>
          <h1>${escapeHtml(group.name)}</h1>
          <p>${escapeHtml(classroom?.projectTitle || "Group Project")}</p>
        </div>
        <div class="score-ring">${metrics.progress}%</div>
      </div>

      <section class="two-column">
        <div class="panel">
          <h2>Group Members</h2>
          <div class="member-grid">
            ${members
              .map(
                (member) => `
                  <div class="member-card ${member.id === student.id ? "current" : ""}">
                    <strong>${escapeHtml(member.name)}</strong>
                    <span>${escapeHtml(member.quizAnswers?.strongestSkill || "Quiz Pending")}</span>
                  </div>
                `,
              )
              .join("")}
          </div>
          <div class="project-brief">
            <h3>${escapeHtml(classroom?.projectTitle || "Project")}</h3>
            <p>${formatText(classroom?.projectDescription || "Your teacher has not added a project description yet.")}</p>
          </div>
        </div>

        <div class="panel">
          <h2>Create Your Task</h2>
          <form id="task-create-form" class="task-form">
            <label>Task Title<input name="title" required placeholder="Draft research notes" /></label>
            <label>Description<textarea name="description" rows="3"></textarea></label>
            <label>Due Date <span class="optional">optional</span><input name="dueDate" type="date" /></label>
            <button class="primary-button" type="submit">Add Task</button>
          </form>
        </div>
      </section>

      <section class="metrics-strip">
        ${metricCard("Total Tasks", metrics.totalTasks, "")}
        ${metricCard("Completed", metrics.completedTasks, "")}
        ${metricCard("Group Progress", `${metrics.progress}%`, "")}
        ${metricCard("Your Tasks", getStudentTaskSummary(tasks, student.id), "")}
      </section>

      <section class="task-board">
        ${statusLabels.map((status) => taskColumn(status, tasks.filter((task) => normalizeStatus(task.status) === status), student.id)).join("")}
      </section>
    </section>
  `;
}

function taskColumn(status, tasks, currentStudentId) {
  return `
    <section class="task-column">
      <div class="section-heading">
        <h2>${status}</h2>
        <span class="count-pill">${tasks.length}</span>
      </div>
      ${
        tasks.length
          ? tasks.map((task) => taskCard(task, currentStudentId)).join("")
          : `<div class="empty-task">No Tasks</div>`
      }
    </section>
  `;
}

function taskCard(task, currentStudentId) {
  const assignee = db.students.find((student) => student.id === task.assignedStudentId);
  const editable = task.assignedStudentId === currentStudentId;
  const overdue = task.dueDate && normalizeStatus(task.status) !== "Done" && task.dueDate < todayIso();

  return `
    <article class="task-card ${overdue ? "overdue" : ""}">
      <div class="task-title-row">
        <h3>${escapeHtml(task.title)}</h3>
        <span class="status-pill">${escapeHtml(assignee?.name || "Unassigned")}</span>
      </div>
      <p>${formatText(task.description || "No description")}</p>
      ${task.dueDate ? `<span class="due-date">Due ${escapeHtml(task.dueDate)}</span>` : ""}
      <div class="progress-bar"><span style="width: ${taskProgress(task)}%"></span></div>
      ${
        editable
          ? `
            <form class="task-update-form" data-task-id="${task.id}">
              <label>Status${select("status", statusLabels, task.status)}</label>
              <label>Progress<input name="progressPercent" type="range" min="0" max="100" value="${task.progressPercent || 0}" /></label>
              <label>Evidence/Notes<textarea name="evidenceNotes" rows="2">${escapeHtml(task.evidenceNotes || "")}</textarea></label>
              <button class="secondary-button small" type="submit">Save Update</button>
            </form>
          `
          : `<p class="readonly-note">Assigned to ${escapeHtml(assignee?.name || "another student")}</p>`
      }
    </article>
  `;
}

function teacherProgressView(classroomId) {
  const classroom = getClassroom(db, classroomId);
  if (!classroom) return notFoundView("Classroom not found.");
  const groups = getClassroomGroups(db, classroom.id);
  const allTasks = groups.flatMap((group) => getGroupTasks(db, group.id));
  const overallProgress = allTasks.length
    ? Math.round(allTasks.reduce((sum, task) => sum + taskProgress(task), 0) / allTasks.length)
    : 0;
  const warnings = groups.flatMap((group) => getProgressWarnings(group));

  return `
    <section class="page-grid">
      <div class="page-title with-actions">
        <div>
          <p class="eyebrow">Project Progress</p>
          <h1>${escapeHtml(classroom.className)}</h1>
        </div>
        <button class="ghost-button" data-route="teacher-classroom/${classroom.id}">Back To Classroom</button>
      </div>

      <section class="metrics-strip">
        ${metricCard("Groups", groups.length, "")}
        ${metricCard("Tasks", allTasks.length, "")}
        ${metricCard("Overall Progress", `${overallProgress}%`, "")}
        ${metricCard("Warnings", warnings.length, warnings.length ? "warning" : "")}
      </section>

      ${
        warnings.length
          ? `<section class="panel"><h2>Needs Attention</h2><div class="warning-feed">${warnings.map((warning) => `<div>${escapeHtml(warning)}</div>`).join("")}</div></section>`
          : `<section class="panel"><div class="success-line">No Progress Warnings Right Now</div></section>`
      }

      <section class="progress-grid">
        ${groups.map((group) => progressGroupCard(group)).join("") || `<div class="empty-state">Generate groups to begin tracking progress.</div>`}
      </section>
    </section>
  `;
}

function progressGroupCard(group) {
  const students = getGroupStudents(db, group);
  const tasks = getGroupTasks(db, group.id);
  const metrics = getGroupMetrics(group);

  return `
    <article class="panel progress-card">
      <div class="section-heading">
        <h2>${escapeHtml(group.name)}</h2>
        <span class="score-ring small-ring">${metrics.progress}%</span>
      </div>
      <div class="progress-bar"><span style="width: ${metrics.progress}%"></span></div>
      <p>${metrics.completedTasks}/${metrics.totalTasks} Tasks Completed</p>
      <div class="contribution-list">
        ${students
          .map((student) => {
            const assigned = tasks.filter((task) => task.assignedStudentId === student.id);
            const completed = assigned.filter((task) => normalizeStatus(task.status) === "Done").length;
            const percent = assigned.length ? Math.round((completed / assigned.length) * 100) : 0;
            return `
              <div class="contribution-row">
                <span>${escapeHtml(student.name)}</span>
                <strong>${completed}/${assigned.length}</strong>
                <div class="progress-bar thin"><span style="width: ${percent}%"></span></div>
              </div>
            `;
          })
          .join("")}
      </div>
    </article>
  `;
}

function bindTeacherSignup() {
  const form = document.querySelector("#teacher-signup-form");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const email = values.email.trim().toLowerCase();

    if (!values.password || values.password !== values.confirmPassword) {
      setFormMessage("auth-message", "Passwords do not match.");
      return;
    }

    if (db.teachers.some((teacher) => teacher.email === email)) {
      setFormMessage("auth-message", "A teacher account already exists for that email.");
      return;
    }

    const teacher = {
      id: createId("teacher"),
      name: values.name.trim(),
      email,
      passwordHash: await hashPassword(values.password),
      schoolName: values.schoolName.trim(),
      classroomsCreated: [],
      createdAt: new Date().toISOString(),
    };

    db.teachers.push(teacher);
    saveDb(db);
    session = { teacherId: teacher.id };
    saveSession(session);
    routeTo("teacher-dashboard");
  });
}

function bindTeacherLogin() {
  const form = document.querySelector("#teacher-login-form");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const email = values.email.trim().toLowerCase();
    const passwordHash = await hashPassword(values.password);
    const teacher = db.teachers.find((item) => item.email === email && item.passwordHash === passwordHash);

    if (!teacher) {
      setFormMessage("auth-message", "Email or password did not match.");
      return;
    }

    session = { teacherId: teacher.id };
    saveSession(session);
    routeTo("teacher-dashboard");
  });
}

function bindTeacherDashboard() {
  const form = document.querySelector("#classroom-form");
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const classroom = {
      id: createId("classroom"),
      teacherId: session.teacherId,
      className: values.className.trim(),
      subject: values.subject.trim(),
      period: values.period.trim(),
      expectedStudentCount: Number(values.expectedStudentCount),
      desiredGroupSize: Number(values.desiredGroupSize),
      classCode: createClassCode(db),
      students: [],
      groups: [],
      projectTitle: values.projectTitle.trim(),
      projectDescription: values.projectDescription.trim(),
      groupsLocked: false,
      groupsApproved: false,
      groupSettings: {
        desiredGroupSize: Number(values.desiredGroupSize),
        prioritizeFriends: true,
        prioritizeBalancedSkills: true,
        enforceAvoidPairings: true,
        allowSmallerLeftover: true,
        balanceLeftoverStudents: true,
      },
      createdAt: new Date().toISOString(),
    };
    const teacher = getTeacher(db, session.teacherId);
    teacher?.classroomsCreated.push(classroom.id);
    db.classrooms.push(classroom);
    saveDb(db);
    routeTo(`teacher-classroom/${classroom.id}`);
  });
}

function bindTeacherClassroom(classroomId) {
  const settingsForm = document.querySelector("#group-settings-form");
  settingsForm?.addEventListener("change", () => {
    const classroom = getClassroom(db, classroomId);
    if (!classroom) return;
    const settings = readGroupSettings(settingsForm);
    classroom.desiredGroupSize = settings.desiredGroupSize;
    classroom.groupSettings = settings;
    saveDb(db);
  });

  const projectForm = document.querySelector("#project-form");
  projectForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const classroom = getClassroom(db, classroomId);
    if (!classroom) return;
    const values = Object.fromEntries(new FormData(projectForm));
    classroom.projectTitle = values.projectTitle.trim();
    classroom.projectDescription = values.projectDescription.trim();
    saveDb(db);
    render();
  });

  document.querySelectorAll(".rename-form").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const group = db.groups.find((item) => item.id === form.dataset.groupId);
      if (!group) return;
      group.name = new FormData(form).get("groupName").trim() || group.name;
      saveDb(db);
      render();
    });
  });

  bindDragAndDrop(classroomId);
}

function bindStudentJoin() {
  const form = document.querySelector("#student-join-form");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const classroom = findClassroomByCode(db, values.classCode);

    if (!classroom) {
      setFormMessage("join-message", "That class code was not found.");
      return;
    }

    if (!values.password || values.password !== values.confirmPassword) {
      setFormMessage("join-message", "Passwords do not match.");
      return;
    }

    const name = values.name.trim();
    const existingStudent = db.students.find(
      (item) => item.classroomId === classroom.id && item.name.toLowerCase() === name.toLowerCase(),
    );

    if (existingStudent) {
      setFormMessage("join-message", "That name is already in this class. Use Returning Student login instead.");
      return;
    }

    const student = {
      id: createId("student"),
      classroomId: classroom.id,
      name,
      pinHash: await hashPassword(values.password),
      quizCompleted: false,
      quizAnswers: {},
      groupId: null,
      joinedAt: new Date().toISOString(),
    };
    db.students.push(student);
    classroom.students.push(student.id);
    saveDb(db);
    session = { studentId: student.id };
    saveSession(session);
    routeTo(student.quizCompleted ? `student-workspace/${student.id}` : `student-quiz/${student.id}`);
  });
}

function bindStudentLogin() {
  const form = document.querySelector("#student-login-form");
  const classCodeInput = form?.querySelector('[name="classCode"]');
  const datalist = document.querySelector("#student-login-names");

  classCodeInput?.addEventListener("input", () => {
    const classroom = findClassroomByCode(db, classCodeInput.value);
    const students = classroom ? getClassroomStudents(db, classroom.id) : [];
    if (datalist) {
      datalist.innerHTML = students.map((student) => `<option value="${escapeAttribute(student.name)}"></option>`).join("");
    }
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const classroom = findClassroomByCode(db, values.classCode);

    if (!classroom) {
      setFormMessage("student-login-message", "That class code was not found.");
      return;
    }

    const student = db.students.find(
      (item) =>
        item.classroomId === classroom.id &&
        item.name.toLowerCase() === values.name.trim().toLowerCase(),
    );

    if (!student) {
      setFormMessage("student-login-message", "No student profile with that name was found in this class.");
      return;
    }

    if (!student.pinHash) {
      student.pinHash = await hashPassword(values.password);
      saveDb(db);
    }

    const passwordHash = await hashPassword(values.password);
    if (student.pinHash !== passwordHash) {
      setFormMessage("student-login-message", "PIN or password did not match.");
      return;
    }

    session = { studentId: student.id };
    saveSession(session);
    routeTo(student.quizCompleted ? `student-workspace/${student.id}` : `student-quiz/${student.id}`);
  });
}

function bindStudentQuiz(studentId) {
  const form = document.querySelector("#student-quiz-form");
  bindPartnerPickers();
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const student = db.students.find((item) => item.id === studentId);
    if (!student) return;
    const values = Object.fromEntries(new FormData(form));

    if (!values.workStyle || !values.collaborationStyle || !values.strongestSkill) {
      setFormMessage("quiz-message", "Please answer the role, collaboration, and skill questions.");
      return;
    }

    student.quizAnswers = {
      workStyle: values.workStyle,
      collaborationStyle: values.collaborationStyle,
      strongestSkill: values.strongestSkill,
      preferredPartners: splitPartners(values.preferredPartners).slice(0, 3),
      avoidPartners: splitPartners(values.avoidPartners),
    };
    student.quizCompleted = true;
    saveDb(db);
    routeTo(`student-workspace/${student.id}`);
  });
}

function bindPartnerPickers() {
  const pickers = [...document.querySelectorAll("[data-partner-picker]")];

  const selectedIdsFor = (picker) =>
    [...picker.querySelectorAll("[data-partner-option]:checked")].map((input) => input.value);

  const syncPicker = (picker) => {
    const hiddenInput = picker.querySelector("[data-partner-value]");
    const selectedContainer = picker.querySelector("[data-partner-selected]");
    const classmates = JSON.parse(picker.dataset.classmates || "[]");
    const selectedIds = selectedIdsFor(picker);
    hiddenInput.value = selectedIds.join(",");
    selectedContainer.innerHTML =
      selectedIds
        .map((id) => classmates.find((classmate) => classmate.id === id))
        .filter(Boolean)
        .map((student) => partnerChip(student))
        .join("") || `<span class="empty-inline">None Selected</span>`;
  };

  const refreshDisabledStates = () => {
    const selectedByPicker = new Map(pickers.map((picker) => [picker, selectedIdsFor(picker)]));
    pickers.forEach((picker) => {
      const selectedElsewhere = new Set(
        pickers
          .filter((otherPicker) => otherPicker !== picker)
          .flatMap((otherPicker) => selectedByPicker.get(otherPicker)),
      );
      picker.querySelectorAll("[data-partner-option]").forEach((option) => {
        option.disabled = selectedElsewhere.has(option.value);
      });
      syncPicker(picker);
    });
  };

  pickers.forEach((picker) => {
    const searchInput = picker.querySelector("[data-partner-search]");
    const message = picker.querySelector("[data-partner-message]");
    const max = Number(picker.dataset.max) || Infinity;

    picker.addEventListener("change", (event) => {
      const option = event.target.closest("[data-partner-option]");
      if (!option) return;

      const selectedIds = selectedIdsFor(picker);
      if (option.checked && selectedIds.length > max) {
        option.checked = false;
        message.textContent = `You can choose up to ${max} students here.`;
      } else {
        message.textContent = "";
      }
      refreshDisabledStates();
    });

    searchInput?.addEventListener("input", () => {
      const query = searchInput.value.trim().toLowerCase();
      picker.querySelectorAll("[data-partner-row]").forEach((row) => {
        row.hidden = query && !row.dataset.partnerName.includes(query);
      });
    });
  });

  refreshDisabledStates();
}

function bindStudentWorkspace(studentId) {
  const form = document.querySelector("#task-create-form");
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const student = db.students.find((item) => item.id === studentId);
    if (!student?.groupId) return;
    const values = Object.fromEntries(new FormData(form));
    db.tasks.push({
      id: createId("task"),
      groupId: student.groupId,
      assignedStudentId: student.id,
      title: values.title.trim(),
      description: values.description.trim(),
      status: "Not Started",
      progressPercent: 0,
      dueDate: values.dueDate,
      evidenceNotes: "",
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    render();
  });

  document.querySelectorAll(".task-update-form").forEach((taskForm) => {
    taskForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const task = db.tasks.find((item) => item.id === taskForm.dataset.taskId);
      if (!task || task.assignedStudentId !== studentId) return;
      const values = Object.fromEntries(new FormData(taskForm));
      task.status = normalizeStatus(values.status);
      task.progressPercent = task.status === "Done" ? 100 : Number(values.progressPercent);
      task.evidenceNotes = values.evidenceNotes.trim();
      task.updatedAt = new Date().toISOString();
      saveDb(db);
      render();
    });
  });
}

function handleGenerateGroups(classroomId) {
  const classroom = getClassroom(db, classroomId);
  if (!classroom) return;
  const form = document.querySelector("#group-settings-form");
  const settings = readGroupSettings(form);
  const students = getClassroomStudents(db, classroom.id);
  const oldGroups = getClassroomGroups(db, classroom.id);
  const oldGroupIds = oldGroups.map((group) => group.id);
  const hasTasks = db.tasks.some((task) => oldGroupIds.includes(task.groupId));

  if (students.length < 2) {
    window.alert("Add at least two students before generating groups.");
    return;
  }

  if (hasTasks && !window.confirm("Regenerating groups will clear tasks attached to the current groups. Continue?")) {
    return;
  }

  classroom.desiredGroupSize = settings.desiredGroupSize;
  classroom.groupSettings = settings;
  classroom.groupsLocked = false;
  classroom.groupsApproved = false;

  const result = generateGroups(students, classroom, settings);
  db.groups = db.groups.filter((group) => group.classroomId !== classroom.id);
  db.tasks = db.tasks.filter((task) => !oldGroupIds.includes(task.groupId));

  const newGroups = result.groups.map((group, index) => {
    const groupId = createId("group");
    return {
      id: groupId,
      classroomId: classroom.id,
      name: group.name,
      studentIds: group.studentIds,
      compatibilityScore: group.compatibilityScore,
      rawScore: group.rawScore,
      explanation: group.explanation,
      warnings: group.warnings,
      sortOrder: index,
      createdAt: new Date().toISOString(),
    };
  });

  db.groups.push(...newGroups);
  classroom.groups = newGroups.map((group) => group.id);

  students.forEach((student) => {
    const group = newGroups.find((item) => item.studentIds.includes(student.id));
    student.groupId = group?.id || null;
  });

  saveDb(db);
  render();
}

function handleApproveGroups(classroomId) {
  const classroom = getClassroom(db, classroomId);
  const groups = getClassroomGroups(db, classroomId);
  if (!classroom || !groups.length) return;
  classroom.groupsApproved = true;
  classroom.groupsLocked = true;
  saveDb(db);
  window.alert("Groups approved. Students can now see their workspace.");
  render();
}

function handleEditGroups(classroomId) {
  const classroom = getClassroom(db, classroomId);
  if (!classroom) return;
  classroom.groupsApproved = false;
  classroom.groupsLocked = false;
  saveDb(db);
  window.alert("Groups are unlocked. Students will wait until you approve them again.");
  render();
}

function handleToggleLock(classroomId) {
  const classroom = getClassroom(db, classroomId);
  if (!classroom) return;
  classroom.groupsLocked = !classroom.groupsLocked;
  saveDb(db);
  render();
}

async function handleCopyCode(code) {
  try {
    await navigator.clipboard.writeText(code);
  } catch {
    const temporaryInput = document.createElement("input");
    temporaryInput.value = code;
    document.body.append(temporaryInput);
    temporaryInput.select();
    document.execCommand("copy");
    temporaryInput.remove();
  }
  window.alert(`Class code ${code} copied.`);
}

function handleExportGroups(classroomId) {
  const classroom = getClassroom(db, classroomId);
  if (!classroom) return;
  const groups = getClassroomGroups(db, classroom.id);
  if (!groups.length) {
    window.alert("Generate groups before exporting.");
    return;
  }
  const lines = [
    `${classroom.className} groups`,
    `Class code: ${classroom.classCode}`,
    "",
    ...groups.flatMap((group) => {
      const names = getGroupStudents(db, group).map((student) => student.name).join(", ");
      return [`${group.name} (${group.compatibilityScore}%): ${names}`, group.explanation, ""];
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${classroom.className.replace(/\W+/g, "-").toLowerCase()}-groups.txt`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function handleKickStudent(studentId) {
  const student = db.students.find((item) => item.id === studentId);
  if (!student) return;
  const classroom = getClassroom(db, student.classroomId);
  const message = `Remove ${student.name} from ${classroom?.className || "this class"}? This also removes their assigned tasks and unlocks group approval.`;

  if (!window.confirm(message)) return;

  db.tasks = db.tasks.filter((task) => task.assignedStudentId !== student.id);
  getClassroomGroups(db, student.classroomId).forEach((group) => {
    group.studentIds = group.studentIds.filter((id) => id !== student.id);
  });
  db.students
    .filter((classmate) => classmate.classroomId === student.classroomId && classmate.id !== student.id)
    .forEach((classmate) => {
      classmate.quizAnswers = {
        ...classmate.quizAnswers,
        preferredPartners: splitPartners(classmate.quizAnswers?.preferredPartners).filter((id) => id !== student.id),
        avoidPartners: splitPartners(classmate.quizAnswers?.avoidPartners).filter((id) => id !== student.id),
      };
    });

  if (classroom) {
    classroom.students = classroom.students.filter((id) => id !== student.id);
    classroom.groupsApproved = false;
    classroom.groupsLocked = false;
  }

  db.students = db.students.filter((item) => item.id !== student.id);
  if (session.studentId === student.id) {
    clearSession();
    session = {};
  }
  refreshGroupEvaluations(student.classroomId);
  saveDb(db);
  render();
}

function bindDragAndDrop(classroomId) {
  const classroom = getClassroom(db, classroomId);
  if (!classroom || classroom.groupsLocked) return;

  document.querySelectorAll(".student-chip").forEach((chip) => {
    chip.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("studentId", chip.dataset.studentId);
      event.dataTransfer.setData("fromGroupId", chip.dataset.fromGroup);
    });
  });

  document.querySelectorAll("[data-drop-group]").forEach((card) => {
    card.addEventListener("dragover", (event) => event.preventDefault());
    card.addEventListener("drop", (event) => {
      event.preventDefault();
      const studentId = event.dataTransfer.getData("studentId");
      const fromGroupId = event.dataTransfer.getData("fromGroupId");
      const toGroupId = card.dataset.dropGroup;
      if (!studentId || !fromGroupId || fromGroupId === toGroupId) return;

      const fromGroup = db.groups.find((group) => group.id === fromGroupId);
      const toGroup = db.groups.find((group) => group.id === toGroupId);
      const student = db.students.find((item) => item.id === studentId);
      if (!fromGroup || !toGroup || !student) return;

      fromGroup.studentIds = fromGroup.studentIds.filter((id) => id !== studentId);
      toGroup.studentIds.push(studentId);
      student.groupId = toGroupId;
      refreshGroupEvaluations(classroom.id);
      saveDb(db);
      render();
    });
  });
}

function refreshGroupEvaluations(classroomId) {
  const classroom = getClassroom(db, classroomId);
  const allStudents = getClassroomStudents(db, classroomId);
  getClassroomGroups(db, classroomId).forEach((group) => {
    const students = getGroupStudents(db, group);
    const evaluation = evaluateGroup(students, allStudents, students.length, classroom?.groupSettings || {});
    group.compatibilityScore = evaluation.compatibilityScore;
    group.rawScore = evaluation.rawScore;
    group.explanation = evaluation.explanation;
    group.warnings = evaluation.warnings;
  });
}

function readGroupSettings(form) {
  const values = form ? Object.fromEntries(new FormData(form)) : {};
  return {
    desiredGroupSize: Number(values.desiredGroupSize) || 4,
    prioritizeFriends: values.prioritizeFriends === "on",
    prioritizeBalancedSkills: values.prioritizeBalancedSkills === "on",
    enforceAvoidPairings: values.enforceAvoidPairings === "on",
    allowSmallerLeftover: values.allowSmallerLeftover === "on",
    balanceLeftoverStudents: values.balanceLeftoverStudents === "on",
  };
}

function handleSeedDemo() {
  const password = "demo123";
  hashPassword(password).then((passwordHash) => {
    const teacher = {
      id: createId("teacher"),
      name: "Ms. Rivera",
      email: `demo-${Date.now()}@groupforge.local`,
      passwordHash,
      schoolName: "Cedar Valley High",
      classroomsCreated: [],
      createdAt: new Date().toISOString(),
    };
    const classroom = {
      id: createId("classroom"),
      teacherId: teacher.id,
      className: "Period 3 Science",
      subject: "Science",
      period: "3",
      expectedStudentCount: 12,
      desiredGroupSize: 4,
      classCode: createClassCode(db),
      students: [],
      groups: [],
      projectTitle: "Renewable Energy Pitch",
      projectDescription: "Create a short presentation that explains one renewable energy source and recommends where it should be used locally.",
      groupsLocked: false,
      groupsApproved: false,
      groupSettings: {
        desiredGroupSize: 4,
        prioritizeFriends: true,
        prioritizeBalancedSkills: true,
        enforceAvoidPairings: true,
        allowSmallerLeftover: true,
        balanceLeftoverStudents: true,
      },
      createdAt: new Date().toISOString(),
    };
    const demoStudents = [
      ["Alex", "Leader / organizer", "Planning / organization", "Maya", ""],
      ["Maya", "Designer / creative", "Slides / design", "Alex", ""],
      ["Jordan", "Presenter", "Speaking / presenting", "", ""],
      ["Sam", "Researcher", "Research", "", ""],
      ["Riley", "Flexible helper", "Writing", "Taylor", ""],
      ["Taylor", "Researcher", "Research", "Riley", ""],
      ["Nora", "Leader / organizer", "Writing", "", "Owen"],
      ["Owen", "Designer / creative", "Slides / design", "", "Nora"],
      ["Priya", "Presenter", "Speaking / presenting", "", ""],
      ["Marcus", "Flexible helper", "Planning / organization", "", ""],
      ["Elena", "Researcher", "Writing", "", ""],
      ["Devon", "Designer / creative", "Research", "", ""],
    ].map(([name, workStyle, strongestSkill, preferredPartners, avoidPartners]) => ({
      id: createId("student"),
      classroomId: classroom.id,
      name,
      pinHash: passwordHash,
      quizCompleted: true,
      quizAnswers: {
        workStyle,
        collaborationStyle: "I like sharing ideas equally",
        strongestSkill,
        preferredPartners: splitPartners(preferredPartners),
        avoidPartners: splitPartners(avoidPartners),
      },
      groupId: null,
      joinedAt: new Date().toISOString(),
    }));

    demoStudents.forEach((student) => {
      student.quizAnswers.preferredPartners = normalizePartnerIds(
        student.quizAnswers.preferredPartners,
        demoStudents,
      );
      student.quizAnswers.avoidPartners = normalizePartnerIds(student.quizAnswers.avoidPartners, demoStudents);
    });

    classroom.students = demoStudents.map((student) => student.id);
    teacher.classroomsCreated = [classroom.id];
    db.teachers.push(teacher);
    db.classrooms.push(classroom);
    db.students.push(...demoStudents);
    saveDb(db);
    session = { teacherId: teacher.id };
    saveSession(session);
    routeTo(`teacher-classroom/${classroom.id}`);
  });
}

function getGroupMetrics(group) {
  const tasks = getGroupTasks(db, group.id);
  const completedTasks = tasks.filter((task) => normalizeStatus(task.status) === "Done").length;
  const progress = tasks.length
    ? Math.round(tasks.reduce((sum, task) => sum + taskProgress(task), 0) / tasks.length)
    : 0;

  return {
    totalTasks: tasks.length,
    completedTasks,
    progress,
  };
}

function getProgressWarnings(group) {
  const students = getGroupStudents(db, group);
  const tasks = getGroupTasks(db, group.id);
  const warnings = [];
  const groupName = group.name;

  if (!tasks.length) {
    warnings.push(`${groupName}: no tasks have been created`);
    return warnings;
  }

  const completedCounts = students.map((student) => ({
    student,
    assigned: tasks.filter((task) => task.assignedStudentId === student.id),
  }));

  completedCounts.forEach(({ student, assigned }) => {
    if (assigned.length === 0) warnings.push(`${groupName}: ${student.name} has no assigned tasks`);
    if (assigned.length > 0 && assigned.every((task) => normalizeStatus(task.status) === "Not Started")) {
      warnings.push(`${groupName}: ${student.name} has no task progress yet`);
    }
  });

  const completedByStudent = completedCounts.map(({ assigned }) =>
    assigned.filter((task) => normalizeStatus(task.status) === "Done").length,
  );
  if (Math.max(...completedByStudent) - Math.min(...completedByStudent) >= 3) {
    warnings.push(`${groupName}: contribution spread looks uneven`);
  }

  const overdue = tasks.filter((task) => task.dueDate && task.dueDate < todayIso() && normalizeStatus(task.status) !== "Done");
  if (overdue.length) warnings.push(`${groupName}: ${overdue.length} overdue task${overdue.length > 1 ? "s" : ""}`);

  const lastUpdate = Math.max(...tasks.map((task) => new Date(task.updatedAt).getTime()));
  const daysSinceUpdate = (Date.now() - lastUpdate) / 86400000;
  if (daysSinceUpdate > 5) warnings.push(`${groupName}: no updates in more than five days`);

  return warnings;
}

function getStudentTaskSummary(tasks, studentId) {
  const assigned = tasks.filter((task) => task.assignedStudentId === studentId);
  const complete = assigned.filter((task) => normalizeStatus(task.status) === "Done").length;
  return `${complete}/${assigned.length}`;
}

function taskProgress(task) {
  if (normalizeStatus(task.status) === "Done") return 100;
  return Math.max(0, Math.min(100, Number(task.progressPercent) || 0));
}

function normalizeStatus(status) {
  const value = String(status || "").toLowerCase();
  if (value === "not started") return "Not Started";
  if (value === "in progress") return "In Progress";
  if (value === "done") return "Done";
  return "Not Started";
}

function metricCard(label, value, tone) {
  return `
    <article class="metric-card ${tone || ""}">
      <span>${label}</span>
      <strong>${escapeHtml(value)}</strong>
    </article>
  `;
}

function checkbox(name, label, description, isChecked) {
  return `
    <label class="checkbox-row">
      <input name="${name}" type="checkbox" ${isChecked ? "checked" : ""} />
      <span><strong>${label}</strong><small>${description}</small></span>
    </label>
  `;
}

function radioGroup(name, label, options, selectedValue) {
  return `
    <fieldset>
      <legend>${label}</legend>
      <div class="option-grid">
        ${options
          .map(
            (option) => `
              <label class="option-card">
                <input type="radio" name="${name}" value="${escapeAttribute(option)}" ${option === selectedValue ? "checked" : ""} />
                <span>${escapeHtml(option)}</span>
              </label>
            `,
          )
          .join("")}
      </div>
    </fieldset>
  `;
}

function partnerPicker(name, label, helperText, classmates, selectedIds = [], maxSelections = Infinity) {
  const selected = selectedIds
    .map((id) => classmates.find((classmate) => classmate.id === id))
    .filter(Boolean);
  const selectedSet = new Set(selected.map((student) => student.id));

  return `
    <fieldset class="partner-picker" data-partner-picker data-name="${name}" data-max="${Number.isFinite(maxSelections) ? maxSelections : ""}" data-classmates="${escapeAttribute(JSON.stringify(classmates.map(({ id, name: classmateName }) => ({ id, name: classmateName }))))}">
      <legend>${label}</legend>
      <p>${helperText}</p>
      <input type="search" data-partner-search placeholder="Search classmates" ${classmates.length ? "" : "disabled"} />
      <input type="hidden" name="${name}" value="${escapeAttribute(selected.map((student) => student.id).join(","))}" data-partner-value />
      <div class="partner-options">
        ${
          classmates.length
            ? classmates
                .map(
                  (classmate) => `
                    <label class="partner-option" data-partner-row data-partner-name="${escapeAttribute(classmate.name.toLowerCase())}">
                      <input type="checkbox" value="${escapeAttribute(classmate.id)}" data-partner-option ${selectedSet.has(classmate.id) ? "checked" : ""} />
                      <span>${escapeHtml(classmate.name)}</span>
                    </label>
                  `,
                )
                .join("")
            : `<div class="empty-state">Classmates will appear here after they join.</div>`
        }
      </div>
      <div class="selected-partners" data-partner-selected>
        ${selected.map((student) => partnerChip(student)).join("") || `<span class="empty-inline">None Selected</span>`}
      </div>
      <p class="inline-message" data-partner-message></p>
    </fieldset>
  `;
}

function partnerChip(student) {
  return `
    <span class="student-chip selected-chip" data-selected-id="${student.id}">${escapeHtml(student.name)}</span>
  `;
}

function select(name, options, selectedValue) {
  const activeValue = name === "status" ? normalizeStatus(selectedValue) : selectedValue;
  return `
    <select name="${name}">
      ${options
        .map((option) => `<option value="${escapeAttribute(option)}" ${option === activeValue ? "selected" : ""}>${escapeHtml(option)}</option>`)
        .join("")}
    </select>
  `;
}

function notFoundView(message) {
  return `
    <section class="auth-layout">
      <div class="auth-card">
        <h1>${escapeHtml(message)}</h1>
        <button class="primary-button wide" data-route="landing">Go home</button>
      </div>
    </section>
  `;
}

function currentRoute() {
  const raw = window.location.hash.replace(/^#/, "") || "landing";
  const [name, id] = raw.split("/");
  return { name, id };
}

function routeTo(route) {
  window.location.hash = route;
}

function setFormMessage(id, message) {
  const element = document.querySelector(`#${id}`);
  if (!element) return;
  element.textContent = message;
  element.classList.add("is-visible");
}

function splitPartners(value) {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizePartnerIds(value, classmates) {
  const rawValues = Array.isArray(value) ? value : splitPartners(value);
  return rawValues
    .map((item) => {
      if (classmates.some((classmate) => classmate.id === item)) return item;
      const matchedByName = classmates.find((classmate) => classmate.name.toLowerCase() === String(item).toLowerCase());
      return matchedByName?.id;
    })
    .filter(Boolean);
}

function formatPartnerList(value, classroomId) {
  const classmates = getClassroomStudents(db, classroomId);
  return normalizePartnerIds(value, classmates)
    .map((id) => classmates.find((classmate) => classmate.id === id)?.name)
    .filter(Boolean)
    .join(", ");
}

function compact(values) {
  return [...new Set(values.filter(Boolean))];
}

function formatText(value) {
  return escapeHtml(value).replace(/\n/g, "<br />");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}
