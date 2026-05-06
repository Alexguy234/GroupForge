const IMPORTANT_SKILLS = [
  "Research",
  "Writing",
  "Slides / design",
  "Speaking / presenting",
  "Planning / organization",
];

const DEFAULT_SETTINGS = {
  desiredGroupSize: 4,
  prioritizeFriends: true,
  prioritizeBalancedSkills: true,
  enforceAvoidPairings: true,
  allowSmallerLeftover: true,
  balanceLeftoverStudents: true,
};

export function calculateTargetGroupSizes(actualStudentCount, desiredGroupSize, settings = {}) {
  const actual = Math.max(0, Number(actualStudentCount) || 0);
  const desired = Math.max(1, Number(desiredGroupSize) || DEFAULT_SETTINGS.desiredGroupSize);

  if (actual === 0) return [];

  const allowSmallerLeftover = settings.allowSmallerLeftover !== false;
  const balanceLeftoverStudents = settings.balanceLeftoverStudents !== false;

  if (!balanceLeftoverStudents && allowSmallerLeftover) {
    const sizes = [];
    let remaining = actual;
    while (remaining > 0) {
      sizes.push(Math.min(desired, remaining));
      remaining -= desired;
    }
    return sizes;
  }

  const rawGroupCount = allowSmallerLeftover
    ? Math.ceil(actual / desired)
    : Math.max(1, Math.floor(actual / desired));
  const groupCount = Math.max(1, rawGroupCount);
  const baseSize = Math.floor(actual / groupCount);
  const extraStudents = actual % groupCount;

  return Array.from({ length: groupCount }, (_, index) => baseSize + (index < extraStudents ? 1 : 0));
}

export function generateGroups(students, classroom = {}, settings = {}) {
  const mergedSettings = {
    ...DEFAULT_SETTINGS,
    desiredGroupSize: classroom.desiredGroupSize || DEFAULT_SETTINGS.desiredGroupSize,
    ...settings,
  };
  const usableStudents = [...students];
  const targetSizes = calculateTargetGroupSizes(
    usableStudents.length,
    mergedSettings.desiredGroupSize,
    mergedSettings,
  );
  const iterations =
    mergedSettings.iterations || Math.min(6000, Math.max(900, usableStudents.length * 160));
  const random = createRandom(mergedSettings.seed);

  if (usableStudents.length === 0) {
    return { groups: [], targetSizes, totalScore: 0, iterations: 0 };
  }

  let best = null;

  for (let index = 0; index < iterations; index += 1) {
    const shuffled = shuffle(usableStudents, random);
    const candidateGroups = sliceIntoGroups(shuffled, targetSizes);
    const evaluated = evaluateGrouping(candidateGroups, usableStudents, targetSizes, mergedSettings);

    if (!best || evaluated.totalScore > best.totalScore) {
      best = evaluated;
    }
  }

  const groups = best.groups.map((groupStudents, index) => {
    const evaluation = best.evaluations[index];
    return {
      name: `Group ${index + 1}`,
      studentIds: groupStudents.map((student) => student.id),
      compatibilityScore: evaluation.compatibilityScore,
      rawScore: evaluation.rawScore,
      explanation: evaluation.explanation,
      warnings: evaluation.warnings,
    };
  });

  return {
    groups,
    targetSizes,
    totalScore: best.totalScore,
    iterations,
  };
}

export function evaluateGroup(groupStudents, allStudents = groupStudents, targetSize, settings = {}) {
  const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };
  const warnings = [];
  let rawScore = 0;

  const skills = compactUnique(groupStudents.map((student) => student.quizAnswers?.strongestSkill));
  const workStyleValues = groupStudents.map((student) => student.quizAnswers?.workStyle).filter(Boolean);
  const workStyles = compactUnique(workStyleValues);
  const collaborationStyles = compactUnique(
    groupStudents.map((student) => student.quizAnswers?.collaborationStyle),
  );

  const pairSummary = scorePairs(groupStudents, mergedSettings);
  rawScore += pairSummary.rawScore;

  rawScore += skills.length * (mergedSettings.prioritizeBalancedSkills ? 8 : 4);
  rawScore += workStyles.length * (mergedSettings.prioritizeBalancedSkills ? 6 : 3);
  rawScore += collaborationStyles.length * 3;

  const sameRolePenalty = repeatedRolePenalty(workStyleValues, groupStudents.length);
  rawScore -= sameRolePenalty;

  const missingQuizCount = groupStudents.filter((student) => !student.quizCompleted).length;
  rawScore -= missingQuizCount * 8;

  const targetDifference = Number.isFinite(targetSize) ? Math.abs(groupStudents.length - targetSize) : 0;
  rawScore -= targetDifference * 10;

  const importantSkillCount = IMPORTANT_SKILLS.filter((skill) => skills.includes(skill)).length;
  const minimumSkillMix = Math.min(3, groupStudents.length);
  if (skills.length < minimumSkillMix) {
    rawScore -= (minimumSkillMix - skills.length) * 15;
    warnings.push("low skill diversity");
  }

  if (!hasOrganizer(groupStudents)) {
    rawScore -= 15;
    warnings.push("no organizer/planner");
  }

  if (sameRolePenalty > 0) {
    warnings.push("many students share one role");
  }

  if (pairSummary.avoidViolations > 0) {
    warnings.push("avoid-pair conflict");
  }

  if (missingQuizCount > 0) {
    warnings.push(`${missingQuizCount} quiz incomplete`);
  }

  if (importantSkillCount === 0 && groupStudents.length > 1) {
    warnings.push("missing key project strengths");
  }

  rawScore += scorePreferenceIsolation(groupStudents, allStudents);

  return {
    rawScore,
    compatibilityScore: normalizeCompatibility(rawScore, groupStudents.length),
    explanation: explainGroup(groupStudents, skills, workStyles, pairSummary, warnings),
    warnings: [...new Set(warnings)],
    skills,
    workStyles,
    pairSummary,
  };
}

function evaluateGrouping(candidateGroups, allStudents, targetSizes, settings) {
  const evaluations = candidateGroups.map((groupStudents, index) =>
    evaluateGroup(groupStudents, allStudents, targetSizes[index], settings),
  );
  const totalScore = evaluations.reduce((sum, evaluation) => sum + evaluation.rawScore, 0);
  return {
    groups: candidateGroups,
    evaluations,
    totalScore,
  };
}

function sliceIntoGroups(students, targetSizes) {
  let cursor = 0;
  return targetSizes.map((size) => {
    const group = students.slice(cursor, cursor + size);
    cursor += size;
    return group;
  });
}

function scorePairs(groupStudents, settings) {
  let rawScore = 0;
  let mutualRequests = 0;
  let oneWayRequests = 0;
  let avoidViolations = 0;

  for (let i = 0; i < groupStudents.length; i += 1) {
    for (let j = i + 1; j < groupStudents.length; j += 1) {
      const first = groupStudents[i];
      const second = groupStudents[j];
      const firstWantsSecond = prefers(first, second);
      const secondWantsFirst = prefers(second, first);
      const avoidPair = avoids(first, second) || avoids(second, first);

      if (avoidPair) {
        avoidViolations += 1;
        rawScore -= settings.enforceAvoidPairings ? 100 : 35;
        continue;
      }

      if (firstWantsSecond && secondWantsFirst) {
        mutualRequests += 1;
        rawScore += settings.prioritizeFriends ? 10 : 4;
      } else if (firstWantsSecond || secondWantsFirst) {
        oneWayRequests += 1;
        rawScore += settings.prioritizeFriends ? 4 : 1;
      }
    }
  }

  return {
    rawScore,
    mutualRequests,
    oneWayRequests,
    avoidViolations,
  };
}

function scorePreferenceIsolation(groupStudents, allStudents) {
  const requestedBy = new Map();
  allStudents.forEach((student) => {
    getPartnerRefs(student.quizAnswers?.preferredPartners).forEach((partnerRef) => {
      requestedBy.set(partnerRef, (requestedBy.get(partnerRef) || 0) + 1);
    });
  });

  return groupStudents.reduce((score, student) => {
    const preferredRefs = getPartnerRefs(student.quizAnswers?.preferredPartners);
    if (preferredRefs.length === 0) return score;

    const hasPreferredPartner = groupStudents.some(
      (other) => other.id !== student.id && matchesPartnerRef(preferredRefs, other),
    );
    const isRequestedByOthers =
      (requestedBy.get(student.id) || 0) > 0 || (requestedBy.get(nameKey(student.name)) || 0) > 0;

    if (!hasPreferredPartner && !isRequestedByOthers) return score - 3;
    if (!hasPreferredPartner) return score - 6;
    return score + 2;
  }, 0);
}

function repeatedRolePenalty(workStyles, groupSize) {
  const maxHealthyRepeat = Math.max(1, Math.ceil(groupSize / 2));
  const counts = workStyles.reduce((map, style) => {
    map.set(style, (map.get(style) || 0) + 1);
    return map;
  }, new Map());

  return [...counts.values()].reduce((penalty, count) => {
    if (count <= maxHealthyRepeat) return penalty;
    return penalty + (count - maxHealthyRepeat) * 20;
  }, 0);
}

function hasOrganizer(groupStudents) {
  return groupStudents.some((student) => {
    const answers = student.quizAnswers || {};
    return (
      answers.workStyle === "Leader / organizer" ||
      answers.strongestSkill === "Planning / organization" ||
      answers.collaborationStyle === "I prefer clear assigned tasks"
    );
  });
}

function explainGroup(groupStudents, skills, workStyles, pairSummary, warnings) {
  const names = groupStudents.map((student) => student.name).join(", ");
  const skillText = skills.length > 0 ? skills.join(", ") : "limited quiz data";
  const styleText = workStyles.length > 0 ? workStyles.join(", ") : "mixed work styles";
  const preferenceText =
    pairSummary.mutualRequests > 0
      ? `${pairSummary.mutualRequests} mutual partner request${pairSummary.mutualRequests > 1 ? "s" : ""}`
      : pairSummary.oneWayRequests > 0
        ? `${pairSummary.oneWayRequests} one-way partner request${pairSummary.oneWayRequests > 1 ? "s" : ""}`
        : "no partner-request conflicts";
  const warningText =
    warnings.length > 0 ? ` Flags: ${warnings.join(", ")}.` : " No avoid-pair conflicts were detected.";

  return `${names} were grouped for ${skillText} strengths and ${styleText} roles, with ${preferenceText}.${warningText}`;
}

function normalizeCompatibility(rawScore, groupSize) {
  const divisor = Math.max(1, groupSize) * 2.4;
  return Math.max(0, Math.min(100, Math.round(62 + rawScore / divisor)));
}

function prefers(student, otherStudent) {
  return matchesPartnerRef(getPartnerRefs(student.quizAnswers?.preferredPartners), otherStudent);
}

function avoids(student, otherStudent) {
  return matchesPartnerRef(getPartnerRefs(student.quizAnswers?.avoidPartners), otherStudent);
}

function getPartnerRefs(value) {
  if (Array.isArray(value)) return value.map(partnerKey).filter(Boolean);
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map(partnerKey)
    .filter(Boolean);
}

function matchesPartnerRef(partnerRefs, student) {
  return partnerRefs.includes(student.id) || partnerRefs.includes(nameKey(student.name));
}

function compactUnique(values) {
  return [...new Set(values.filter(Boolean))];
}

function nameKey(name) {
  return String(name || "")
    .trim()
    .toLowerCase();
}

function partnerKey(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "";
  return trimmed.startsWith("student_") ? trimmed : nameKey(trimmed);
}

function shuffle(items, random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function createRandom(seed) {
  if (seed === undefined || seed === null) return Math.random;
  let value = Number(seed) || 1;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}
