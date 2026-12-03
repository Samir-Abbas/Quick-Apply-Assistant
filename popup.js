let snapshot = null;
const $ = id => document.getElementById(id);

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

async function analyse() {
  const tab = await activeTab();
  try {
    if (!tab?.id) throw new Error("Could not identify the active browser tab.");
    const result = await inspectWithInjectionRetry(tab.id);
    if (!result || result.error) throw new Error(result?.error || "Unable to inspect this page.");
    snapshot = result;
    render(result);
  } catch (error) {
    $("empty").querySelector("p").textContent = `${friendlyError(error)} If you just reloaded the extension, refresh the listing once and try again.`;
  }
}

async function inspectWithInjectionRetry(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: "INSPECT_PAGE" });
  } catch (error) {
    if (!/receiving end does not exist|could not establish connection/i.test(error.message)) throw error;
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["shared/core.js", "adapters/seek.js", "adapters/indeed.js", "content.js"]
    });
    return chrome.tabs.sendMessage(tabId, { type: "INSPECT_PAGE" });
  }
}

function friendlyError(error) {
  if (/cannot access|permission|extensions gallery|chrome:\/\/|edge:\/\//i.test(error.message)) {
    return "The browser does not allow extensions to inspect this page. Open a normal SEEK or Indeed listing.";
  }
  return error.message;
}

function render(result) {
  $("empty").hidden = true; $("results").hidden = false;
  $("platform").textContent = result.platform;
  $("support").textContent = result.supported ? "Quick Apply detected" : "Unsupported";
  $("support").style.background = result.supported ? "#dcfce7" : "#fee2e2";
  $("jobTitle").textContent = result.job.title || "Job listing";
  $("company").textContent = result.job.company || "Company not detected";
  $("reason").textContent = result.reason;
  $("matchLabel").textContent = result.analysis.label;
  $("score").textContent = `${result.analysis.score}%`;
  $("skills").innerHTML = result.analysis.matchedSkills.map(skill => `<span class="tag">${escapeHtml(skill)}</span>`).join("") || '<span class="muted">No saved skills detected in the listing.</span>';
  $("warnings").innerHTML = result.analysis.warnings.map(w => `<li>${escapeHtml(w)}</li>`).join("");
  $("coverLetter").value = result.coverLetter;
  const themes = result.tailoring?.themes || [];
  const evidenceCount = result.tailoring?.selectedEvidence?.length || 0;
  $("tailoringSignals").innerHTML = themes.length
    ? `<strong>Tailored around:</strong> ${themes.map(escapeHtml).join(", ")}<br><strong>Evidence selected:</strong> ${evidenceCount} approved example(s)`
    : "The listing did not expose enough distinct priorities, so the letter uses your strongest general evidence.";
  renderQuestions(result.questions);
  $("fill").disabled = true; $("confirm").checked = false;
  if (!result.supported) $("confirm").disabled = true;
}

function renderQuestions(questions) {
  $("answerCount").textContent = `${questions.length} detected`;
  $("questions").innerHTML = questions.length ? questions.map((q, i) => `
    <div class="question">
      <label for="q-${i}">${escapeHtml(q.label)}${q.required ? " *" : ""}</label>
      <input id="q-${i}" data-index="${i}" value="${escapeAttr(q.proposal.value)}" ${q.manual ? "disabled" : ""} placeholder="${q.manual ? "Manual answer required" : "Enter and review answer"}">
      <div class="meta ${q.proposal.confidence === "verified" ? "verified" : q.manual ? "manual" : ""}">${escapeHtml(q.proposal.source)}</div>
    </div>`).join("") : '<p class="muted">No application form fields are visible yet. Open Quick Apply, then analyse again.</p>';
  $("questions").querySelectorAll("input[data-index]").forEach(input => input.addEventListener("input", event => {
    snapshot.questions[Number(event.target.dataset.index)].proposal.value = event.target.value;
    $("confirm").checked = false; $("fill").disabled = true;
  }));
}

async function fillApproved() {
  snapshot.coverLetter = $("coverLetter").value;
  const tab = await activeTab();
  const result = await chrome.tabs.sendMessage(tab.id, { type: "FILL_APPROVED", snapshot });
  $("fillResult").textContent = result?.error || result?.message || "No fields were filled.";
}

async function improveWithAi() {
  if (!snapshot) return;
  const button = $("improveAi");
  button.disabled = true;
  $("aiStatus").textContent = "Generating a grounded draft through the local service…";
  try {
    const { profile = {} } = await chrome.storage.local.get("profile");
    const bridge = await chrome.runtime.sendMessage({
      type: "GENERATE_AI_COVER_LETTER",
      payload: {
        job: {
          title: snapshot.job.title,
          company: snapshot.job.company,
          description: snapshot.job.description
        },
        profile: {
          applicantName: [profile.firstName, profile.lastName].filter(Boolean).join(" "),
          skills: profile.skills || [],
          evidence: profile.evidence || []
        }
      }
    });
    if (!bridge?.ok) throw new Error(`${bridge?.error || "Background AI request failed."} ${bridge?.diagnostic || ""}`.trim());
    const result = bridge.result;
    $("coverLetter").value = result.coverLetter;
    snapshot.coverLetter = result.coverLetter;
    $("tailoringSignals").innerHTML = `<strong>AI priorities:</strong> ${result.jobPriorities.map(escapeHtml).join(", ")}<br><strong>Evidence used:</strong> ${result.evidenceUsed.length} verified example(s)<br><strong>Missing requirements:</strong> ${result.missingRequirements.length ? result.missingRequirements.map(escapeHtml).join(", ") : "None identified"}`;
    $("aiStatus").textContent = result.unsupportedClaims.length ? `Review warning: ${result.unsupportedClaims.join("; ")}` : "AI draft generated and grounded against your approved evidence.";
    $("confirm").checked = false;
    $("fill").disabled = true;
  } catch (error) {
    $("aiStatus").textContent = `${error.message} Start the local AI service, then try again.`;
  } finally {
    button.disabled = false;
  }
}

function escapeHtml(text) { const d=document.createElement("div"); d.textContent=text||""; return d.innerHTML; }
function escapeAttr(text) { return escapeHtml(text).replace(/"/g,"&quot;"); }

$("analyse").addEventListener("click", analyse);
$("profile").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("confirm").addEventListener("change", e => { $("fill").disabled = !e.target.checked || !snapshot?.supported; });
$("fill").addEventListener("click", fillApproved);
$("copyLetter").addEventListener("click", () => navigator.clipboard.writeText($("coverLetter").value));
$("improveAi").addEventListener("click", improveWithAi);
$("coverLetter").addEventListener("input", () => { $("confirm").checked = false; $("fill").disabled = true; });
