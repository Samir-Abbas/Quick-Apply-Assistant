chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get("profile", ({ profile }) => {
    if (profile) return;
    chrome.storage.local.set({
      profile: {
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        location: "Brisbane, QLD",
        australianCitizen: true,
        driversLicence: true,
        baselineClearance: false,
        salaryExpectation: "",
        startAvailability: "",
        skills: ["Customer support", "Troubleshooting", "React", "Python", "SQL", "Microsoft Graph"],
        evidence: [
          "I have provided customer service in fast-paced hospitality environments, handling orders, payments and customer concerns.",
          "I have practical troubleshooting experience with internet connections, printers, tablets and workplace equipment.",
          "My university capstone used React, Microsoft Graph and Microsoft authentication to create Outlook drafts."
        ],
        approvedAnswers: []
      }
    });
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== "GENERATE_AI_COVER_LETTER") return;
  (async () => {
    try {
      const health = await fetch("http://127.0.0.1:4317/health", { cache: "no-store" });
      if (!health.ok) throw new Error(`Local service health check returned ${health.status}.`);
      const healthData = await health.json();
      if (!healthData.apiKeyConfigured) throw new Error("The local service is running, but OPENAI_API_KEY is not configured.");
      const response = await fetch("http://127.0.0.1:4317/v1/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(message.payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Local service returned ${response.status}.`);
      sendResponse({ ok: true, result });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error.message,
        diagnostic: "The background service worker could not complete the localhost request. Confirm version 0.4.2, restart the service, and check edge://extensions for extension errors."
      });
    }
  })();
  return true;
});
