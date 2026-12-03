(function () {
  const MANUAL_PATTERNS = [
    /captcha/i,
    /assessment/i,
    /record(ed)? interview/i,
    /declare|declaration/i,
    /gender|ethnicity|aboriginal|torres strait|disability/i
  ];

  function clean(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function visible(element) {
    if (!element) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
  }

  function pageText() {
    return clean(document.body?.innerText).slice(0, 60000);
  }

  function detectPlatform(text = "") {
    const host = location.hostname.toLowerCase();
    const title = document.title.toLowerCase();
    if (host.includes("seek") || /\bseek\b/i.test(title) || /career advice.*companies.*recruiters/i.test(text)) return "SEEK";
    if (host.includes("indeed") || /\bindeed\b/i.test(title) || /find jobs.*company reviews/i.test(text)) return "Indeed";
    return "Job site";
  }

  function inspectVisiblePage() {
    const text = pageText();
    const platform = detectPlatform(text);
    const quickApplyDetected = /\bquick apply\b|\beasily apply\b/i.test(text);
    const applyDetected = quickApplyDetected || /\bapply now\b|\bapply for this job\b/i.test(text);
    return {
      platform,
      supported: quickApplyDetected,
      reason: quickApplyDetected
        ? `Read ${text.length.toLocaleString()} characters of visible page text and detected an on-platform Quick Apply option.`
        : applyDetected
          ? `Read ${text.length.toLocaleString()} characters of visible page text. An Apply option was found, but it was not identified as Quick Apply.`
          : `Read ${text.length.toLocaleString()} characters of visible page text. No Quick Apply option is currently visible.`,
      pageCharacters: text.length,
      job: {
        title: extractTitle(["[data-automation='job-detail-title']", "h1[data-testid='jobsearch-JobInfoHeader-title']", "h1"]),
        company: extractTitle(["[data-automation='advertiser-name']", "[data-automation='job-detail-company']", "[data-testid='inlineHeader-companyName']", "[data-company-name='true']"]),
        url: location.href,
        description: text
      },
      questions: findQuestions()
    };
  }

  function extractTitle(selectors) {
    for (const selector of selectors) {
      const value = clean(document.querySelector(selector)?.textContent);
      if (value) return value;
    }
    return clean(document.title.split(/[|–-]/)[0]);
  }

  function findQuestions(root = document) {
    const fields = [...root.querySelectorAll("input, select, textarea")].filter(visible);
    return fields.map((field, index) => {
      if (["hidden", "submit", "button", "reset"].includes(field.type)) return null;
      const labelledBy = field.getAttribute("aria-labelledby");
      const ariaLabel = field.getAttribute("aria-label");
      const idLabel = field.id ? document.querySelector(`label[for="${CSS.escape(field.id)}"]`)?.innerText : "";
      const wrappingLabel = field.closest("label")?.innerText;
      const nearby = field.closest("fieldset, [role='group'], div")?.querySelector("legend, label, h3, h4, p")?.innerText;
      const label = clean(ariaLabel || (labelledBy && document.getElementById(labelledBy)?.innerText) || idLabel || wrappingLabel || nearby || field.name || `Field ${index + 1}`);
      const type = field.tagName === "SELECT" ? "select" : field.tagName === "TEXTAREA" ? "longText" : field.type || "text";
      return {
        key: field.id || field.name || `field-${index}`,
        label,
        type,
        required: field.required || field.getAttribute("aria-required") === "true",
        manual: MANUAL_PATTERNS.some(pattern => pattern.test(label)),
        currentValue: clean(field.value),
        options: field.tagName === "SELECT" ? [...field.options].map(o => clean(o.textContent)).filter(Boolean) : []
      };
    }).filter(Boolean);
  }

  function matchRole(text, profile) {
    const haystack = text.toLowerCase();
    const skills = profile.skills || [];
    const matchedSkills = skills.filter(skill => haystack.includes(skill.toLowerCase()));
    const mandatoryWarnings = [];
    if (/baseline clearance|required security clearance/i.test(text) && !profile.baselineClearance) mandatoryWarnings.push("Security clearance may be required.");
    if (/citizen(ship)? required|australian citizen/i.test(text) && !profile.australianCitizen) mandatoryWarnings.push("Australian citizenship may be required.");
    if (/senior|lead|manager|5\+ years|five years/i.test(text)) mandatoryWarnings.push("The role may be above entry level.");
    const entrySignal = /entry.level|junior|graduate|service desk|help desk|desktop support|level 1|l1/i.test(text);
    const score = Math.max(0, Math.min(100, 35 + matchedSkills.length * 7 + (entrySignal ? 18 : 0) - mandatoryWarnings.length * 18));
    return {
      score,
      label: score >= 75 ? "Strong match" : score >= 55 ? "Worth reviewing" : score >= 35 ? "Stretch application" : "Probably unsuitable",
      matchedSkills,
      warnings: mandatoryWarnings
    };
  }

  function proposeAnswer(question, profile) {
    const label = question.label.toLowerCase();
    const facts = [
      { pattern: /first.*name/, value: profile.firstName },
      { pattern: /last.*name|surname/, value: profile.lastName },
      { pattern: /full.*name/, value: [profile.firstName, profile.lastName].filter(Boolean).join(" ") },
      { pattern: /email/, value: profile.email },
      { pattern: /phone|mobile/, value: profile.phone },
      { pattern: /suburb|city|location/, value: profile.location },
      { pattern: /citizen/, value: profile.australianCitizen ? "Yes" : "" },
      { pattern: /work rights|right to work/, value: profile.australianCitizen ? "Australian citizen" : "" },
      { pattern: /driver.*licen[cs]e/, value: profile.driversLicence ? "Yes" : "" },
      { pattern: /salary|remuneration/, value: profile.salaryExpectation },
      { pattern: /start date|notice period|available to start/, value: profile.startAvailability }
    ];
    const fact = facts.find(item => item.pattern.test(label) && item.value);
    if (question.manual) return { value: "", confidence: "manual", source: "Manual confirmation required" };
    if (fact) return { value: String(fact.value), confidence: "verified", source: "Approved applicant profile" };
    const approved = (profile.approvedAnswers || []).find(item => label.includes(item.match.toLowerCase()));
    if (approved) return { value: approved.answer, confidence: "verified", source: "Approved answer library" };
    return { value: "", confidence: "needs-input", source: "No approved evidence" };
  }

  const THEME_RULES = [
    { name: "customer and end-user support", words: ["customer", "client", "end user", "service desk", "help desk", "user support"] },
    { name: "technical troubleshooting", words: ["troubleshoot", "diagnose", "incident", "technical support", "problem solving", "resolve"] },
    { name: "hardware and device support", words: ["hardware", "laptop", "desktop", "device", "printer", "mobile phone", "equipment"] },
    { name: "Microsoft 365 and workplace systems", words: ["microsoft 365", "office 365", "outlook", "teams", "active directory", "windows"] },
    { name: "networks and connectivity", words: ["network", "connectivity", "internet", "tcp/ip", "wifi", "wi-fi"] },
    { name: "software development", words: ["react", "javascript", "typescript", "software development", "api", "frontend", "web application"] },
    { name: "data and databases", words: ["sql", "database", "data analysis", "python", "reporting", "mysql"] },
    { name: "documentation and process improvement", words: ["documentation", "record", "ticket", "itsm", "process improvement", "procedure", "sla"] },
    { name: "communication and teamwork", words: ["communication", "stakeholder", "team", "collaborate", "interpersonal"] },
    { name: "learning and adaptability", words: ["learn", "training", "development", "adapt", "initiative", "proactive"] }
  ];

  const STOP_WORDS = new Set(["about","after","also","and","are","been","being","from","have","into","more","our","that","the","their","this","through","with","will","you","your","role","work","working","position","required","skills","experience"]);

  function words(text) {
    return clean(text).toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g)?.filter(word => !STOP_WORDS.has(word)) || [];
  }

  function extractTailoringSignals(description, profile) {
    const lower = description.toLowerCase();
    const themes = THEME_RULES.map(theme => ({
      ...theme,
      score: theme.words.reduce((sum, word) => sum + (lower.split(word).length - 1), 0)
    })).filter(theme => theme.score > 0).sort((a, b) => b.score - a.score).slice(0, 4);
    const jobWords = new Set(words(description));
    const rankedEvidence = (profile.evidence || []).map(text => {
      const overlap = [...new Set(words(text))].filter(word => jobWords.has(word));
      const themeMatches = themes.filter(theme => theme.words.some(word => text.toLowerCase().includes(word))).length;
      return { text: clean(text), score: overlap.length + themeMatches * 3, overlap };
    }).filter(item => item.text).sort((a, b) => b.score - a.score);
    const matchedSkills = (profile.skills || []).filter(skill => lower.includes(skill.toLowerCase())).slice(0, 7);
    return {
      themes: themes.map(theme => theme.name),
      matchedSkills,
      selectedEvidence: rankedEvidence.slice(0, 3),
      roleFamily: themes.some(t => ["customer and end-user support", "technical troubleshooting", "hardware and device support"].includes(t.name)) ? "support"
        : themes.some(t => t.name === "software development") ? "software"
        : themes.some(t => t.name === "data and databases") ? "data"
        : "general"
    };
  }

  function draftCoverLetter(job, profile, analysis) {
    const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "Applicant";
    const signals = extractTailoringSignals(job.description || "", profile);
    const title = job.title || "advertised position";
    const company = job.company || "your organisation";
    const priorities = signals.themes.slice(0, 3);
    const priorityText = priorities.length > 1 ? `${priorities.slice(0, -1).join(", ")} and ${priorities.at(-1)}` : priorities[0] || "reliable technical service";
    const skillText = (signals.matchedSkills.length ? signals.matchedSkills : analysis.matchedSkills).slice(0, 5).join(", ");
    const evidence = signals.selectedEvidence.map(item => item.text);
    const chosen = (evidence.length ? evidence : (profile.evidence || []).map(clean).filter(Boolean)).slice(0, 3);
    const openings = {
      support: `The emphasis your listing places on ${priorityText} immediately stood out to me. It closely matches the combination of practical troubleshooting, customer service and technical project experience I am looking to bring into my first professional IT role.`,
      software: `I was particularly drawn to the role's focus on ${priorityText}. My Computer Science studies and hands-on project work have given me a strong foundation for contributing to development work while continuing to learn from an experienced team.`,
      data: `The role's focus on ${priorityText} strongly interests me. I enjoy working methodically with technical information and have developed relevant foundations through Computer Science study, database work and programming projects.`,
      general: `I was drawn to this opportunity because of its focus on ${priorityText}. The position aligns well with my technical education, customer-facing employment and interest in building a long-term career in IT.`
    };
    const evidenceParagraph = chosen.length ? chosen.join(" ") : "Through my Computer Science studies and customer-facing employment, I have developed a methodical approach to solving problems, communicating clearly and learning unfamiliar systems.";
    const skillsSentence = skillText ? `The listing's focus also connects with my experience across ${skillText}.` : "I would bring a practical technical foundation, careful problem solving and a strong willingness to learn.";
    const closing = signals.roleFamily === "support" ? `I would value the opportunity to help ${company} deliver responsive, dependable support while developing further in a professional IT environment.` : `I would value the opportunity to contribute to ${company}, learn from the team and continue developing my technical capabilities in a professional environment.`;
    return `Dear Hiring Manager,\n\nI am writing to apply for the ${title} position at ${company}. ${openings[signals.roleFamily]}\n\n${evidenceParagraph}\n\n${skillsSentence} These experiences have strengthened my ability to investigate problems carefully, explain information clearly and remain accountable for completing work to a high standard.\n\n${closing} Thank you for considering my application. I would welcome the opportunity to discuss my suitability further.\n\nKind regards,\n${name}`;
  }

  function fillField(field, value) {
    if (!field || !value || !visible(field)) return false;
    if (["checkbox", "radio"].includes(field.type)) return false;
    if (field.tagName === "SELECT") {
      const option = [...field.options].find(o => clean(o.textContent).toLowerCase() === clean(value).toLowerCase());
      if (!option) return false;
      field.value = option.value;
    } else {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")?.set;
      setter ? setter.call(field, value) : (field.value = value);
    }
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  window.QuickApplyCore = { clean, visible, pageText, detectPlatform, inspectVisiblePage, extractTitle, findQuestions, matchRole, proposeAnswer, extractTailoringSignals, draftCoverLetter, fillField };
})();
