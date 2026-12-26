import { createMatcher } from "./lib/index.js";

const byId = (id) => document.getElementById(id);
const namesInput = byId("names");
const candidatesInput = byId("candidates");
const ignoredInput = byId("ignored");
const ignoreCaseInput = byId("ignore-case");
const checkNumbersInput = byId("check-numbers");
const minScoreInput = byId("min-score");
const errorText = byId("error");
const summary = byId("summary");
const results = byId("results");

const linesOf = (input) =>
  input.value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Builds the `clean` option from the form. */
function createClean() {
  const words = ignoredInput.value
    .split(/\s+/)
    .filter(Boolean)
    // Longest first, so that "company" is tried before "co".
    .sort((a, b) => b.length - a.length)
    .map((word) => {
      const pattern = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Latin words must stand alone. Thai is written without spaces.
      return /^[a-z]/i.test(word) ? `(?<![a-z])${pattern}(?![a-z])` : pattern;
    });
  const ignored = words.length > 0 ? new RegExp(words.join("|"), "gi") : null;
  return (text) => {
    const cased = ignoreCaseInput.checked ? text.toLowerCase() : text;
    return ignored ? cased.replace(ignored, " ") : cased;
  };
}

function createRow(name, match) {
  const row = document.createElement("tr");
  const cells = [name, match?.text ?? "No match", match?.score.toFixed(2)];
  cells.forEach((text, i) => {
    const cell = document.createElement("td");
    cell.textContent = text ?? "";
    if (i === 1 && !match) cell.className = "empty";
    if (i === 2) cell.className = "num";
    row.append(cell);
  });
  return row;
}

function update() {
  const minScore = Number(minScoreInput.value);
  byId("min-score-value").textContent = minScore.toFixed(2);
  const names = linesOf(namesInput);
  const candidates = linesOf(candidatesInput);
  try {
    const options = {
      minScore,
      clean: createClean(),
      checkNumbers: checkNumbersInput.checked,
    };
    const matcher = createMatcher(candidates, options);
    const matches = names.map((name) => matcher.closest(name));
    results.replaceChildren(
      ...names.map((name, i) => createRow(name, matches[i])),
    );
    summary.textContent = `${matches.filter(Boolean).length} of ${names.length} names have a match.`;
    errorText.hidden = true;
  } catch (error) {
    results.replaceChildren();
    summary.textContent = "";
    errorText.textContent = error.message;
    errorText.hidden = false;
  }
}

for (const input of [
  namesInput,
  candidatesInput,
  ignoredInput,
  ignoreCaseInput,
  checkNumbersInput,
  minScoreInput,
]) {
  input.addEventListener("input", update);
}

update();
