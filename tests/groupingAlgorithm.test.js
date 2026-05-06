import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateTargetGroupSizes,
  evaluateGroup,
  generateGroups,
} from "../src/groupingAlgorithm.js";

test("target sizes use default ceil behavior for smaller leftover groups", () => {
  assert.deepEqual(calculateTargetGroupSizes(23, 4), [4, 4, 4, 4, 4, 3]);
  assert.deepEqual(calculateTargetGroupSizes(27, 4), [4, 4, 4, 4, 4, 4, 3]);
});

test("target sizes can avoid one smaller leftover group by spreading students upward", () => {
  assert.deepEqual(calculateTargetGroupSizes(27, 4, { allowSmallerLeftover: false }), [
    5,
    5,
    5,
    4,
    4,
    4,
  ]);
});

test("group generation avoids explicit avoid-pair conflicts when possible", () => {
  const students = [
    student("s1", "Alex", "Leader / organizer", "Research", "", "Maya"),
    student("s2", "Maya", "Designer / creative", "Slides / design", "", "Alex"),
    student("s3", "Jordan", "Presenter", "Speaking / presenting"),
    student("s4", "Sam", "Researcher", "Writing"),
  ];

  const result = generateGroups(students, { desiredGroupSize: 2 }, { seed: 18, iterations: 400 });
  const alexGroup = result.groups.find((group) => group.studentIds.includes("s1"));

  assert.ok(alexGroup);
  assert.equal(alexGroup.studentIds.includes("s2"), false);
  assert.equal(
    result.groups.some((group) => group.warnings.includes("avoid-pair conflict")),
    false,
  );
});

test("group generation matches preferred partners by student id", () => {
  const students = [
    student("s1", "Alex", "Leader / organizer", "Planning / organization", "s2", ""),
    student("s2", "Maya", "Designer / creative", "Slides / design", "s1", ""),
    student("s3", "Jordan", "Presenter", "Speaking / presenting"),
    student("s4", "Sam", "Researcher", "Writing"),
  ];

  const result = generateGroups(students, { desiredGroupSize: 2 }, { seed: 4, iterations: 500 });
  const alexGroup = result.groups.find((group) => group.studentIds.includes("s1"));

  assert.ok(alexGroup.studentIds.includes("s2"));
});

test("group scoring flags too many students with the same role", () => {
  const students = [
    student("s1", "A", "Leader / organizer", "Planning / organization"),
    student("s2", "B", "Leader / organizer", "Research"),
    student("s3", "C", "Leader / organizer", "Writing"),
    student("s4", "D", "Leader / organizer", "Slides / design"),
  ];

  const result = evaluateGroup(students, students, 4);

  assert.ok(result.warnings.includes("many students share one role"));
});

function student(id, name, workStyle, skill, preferredPartners = "", avoidPartners = "") {
  return {
    id,
    name,
    quizCompleted: true,
    quizAnswers: {
      workStyle,
      collaborationStyle: "I like sharing ideas equally",
      strongestSkill: skill,
      preferredPartners,
      avoidPartners,
    },
  };
}
