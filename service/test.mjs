import assert from "node:assert/strict";
import { prepareInput, validate } from "./server.mjs";

const data = prepareInput({ job: { title: "IT Support Officer", description: "Support customers and troubleshoot devices." }, profile: { evidence: ["I troubleshoot printers."], skills: ["Technical Troubleshooting"] } });
assert.equal(data.profile.evidence[0].id, "evidence_1");
assert.throws(() => validate({ coverLetter: "x".repeat(600), evidenceUsed: ["fake"] }, data), /unknown evidence/);
assert.equal(validate({ coverLetter: "x".repeat(600), evidenceUsed: ["evidence_1"] }, data).coverLetter.length, 600);
console.log("service validation tests: passed");
process.exit(0);
