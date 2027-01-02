// Rosters in different shapes. All people are made up.
import { parseRoster as P, datesIn } from "../js/roster.js"; import assert from "node:assert";
const now = new Date(2027, 0, 2); let r;
r = P("Cedar Pretend Elementary\nTuesdays 3:30-4:30pm\nFeb 2, 9, 16, 23\nNo class Feb 16\nLast Name\tFirst Name\tGrade\tGuardian\tPhone\tEmail\tMedical/Allergies\nReed\tAnya\t3\tTom Reed\t555-010-0100\ttom@example.com\tTree nuts\nCole\tBen\tK\tAmy Cole\t555-010-0101\tamy@example.com\tNone", now);
assert.deepEqual(r.students.map(s => [s.first, s.last, s.grade, s.allergy]), [["Anya", "Reed", "3", "Tree nuts"], ["Ben", "Cole", "K", ""]]); assert.deepEqual(r.dates, ["2027-02-02", "2027-02-09", "2027-02-23"]); assert.equal(r.day, "Tuesday"); assert.equal(r.students[0].parents[0].name, "Tom Reed");
r = P('School,Oak Pretend School,,\nStudent,Grade,Parent Email,Allergy\n"Reed, Anya",3rd,tom@example.com,gluten free\n"Cole, Ben",4th,amy@example.com,', now); assert.deepEqual(r.students.map(s => [s.first, s.last, s.grade, s.allergy]), [["Anya", "Reed", "3", "gluten free"], ["Ben", "Cole", "4", ""]]);
r = P("1. Anya Reed  Grade 3  Tom Reed  555-010-0100\n2. Ben Cole  Grade 1  Amy Cole  555-010-0101\nEgg allergy\n3. Cy Dunn  Grade 2", now); assert.equal(r.students.length, 3); assert.equal(r.students[1].allergy, "Egg allergy"); assert.equal(r.students[2].allergy, "");
r = P("Classes: January 28 - March 18, 2027\nNo school 2/15 - 2/19\nAnya Reed\t3", now); assert.equal(r.dates.length, 7); assert(!r.dates.includes("2027-02-18"));
// no grade but a parent: still a student, never merged into the one above
r = P("Student\tGrade\tParent\tPhone\tAllergies\nAnya Reed\t3\tTom Reed\t555-010-0100\tPeanut\nBen Cole\tAmy Cole\t555-010-0101\tDairy", now); assert.equal(r.students.length, 2); assert.equal(r.students[1].allergy, "Dairy");
assert.deepEqual(datesIn("Jan 28, Feb 4, 2027, 2/11/27", now), ["2027-01-28", "2027-02-04", "2027-02-11"]);
console.log("roster tests pass");
