(function () {
  const adapters = [window.SeekAdapter, window.IndeedAdapter];
  const currentAdapter = () => {
    const host = location.hostname.toLowerCase();
    if (host.includes("seek")) return window.SeekAdapter;
    if (host.includes("indeed")) return window.IndeedAdapter;
    return adapters.find(adapter => adapter?.matches());
  };

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "INSPECT_PAGE") {
      const adapter = currentAdapter();
      let inspection;
      try {
        inspection = window.QuickApplyCore.inspectVisiblePage();
        // Platform adapters can add more precise metadata without being allowed
        // to block the page-first analysis flow.
        if (adapter) {
          const platformInspection = adapter.inspect();
          inspection = {
            ...inspection,
            platform: platformInspection.platform || inspection.platform,
            job: {
              ...inspection.job,
              title: platformInspection.job?.title || inspection.job.title,
              company: platformInspection.job?.company || inspection.job.company
            }
          };
        }
      } catch (error) {
        return sendResponse({ error: `The visible page could not be read: ${error.message}` });
      }
      chrome.storage.local.get("profile", ({ profile = {} }) => {
        const analysis = window.QuickApplyCore.matchRole(inspection.job.description, profile);
        const questions = inspection.questions.map(q => ({ ...q, proposal: window.QuickApplyCore.proposeAnswer(q, profile) }));
        const tailoring = window.QuickApplyCore.extractTailoringSignals(inspection.job.description, profile);
        const coverLetter = window.QuickApplyCore.draftCoverLetter(inspection.job, profile, analysis);
        sendResponse({ ...inspection, analysis, questions, tailoring, coverLetter });
      });
      return true;
    }

    if (message.type === "FILL_APPROVED") {
      const snapshot = message.snapshot;
      const adapter = currentAdapter();
      const current = window.QuickApplyCore.inspectVisiblePage();
      if (current.job.url !== snapshot.job.url) return sendResponse({ error: "The application page changed. Review it again." });
      const currentLabels = current.questions.map(q => q.label).sort().join("|");
      const approvedLabels = snapshot.questions.map(q => q.label).sort().join("|");
      if (currentLabels !== approvedLabels) return sendResponse({ error: "Application questions changed. Approval was cancelled." });
      let filled = 0;
      for (const approved of snapshot.questions) {
        if (!approved.proposal?.value || approved.manual) continue;
        const candidate = document.getElementById(approved.key) || document.querySelector(`[name="${CSS.escape(approved.key)}"]`);
        if (window.QuickApplyCore.fillField(candidate, approved.proposal.value)) filled++;
      }
      sendResponse({ filled, message: `Filled ${filled} approved field(s). Review the page and submit manually.` });
    }
  });
})();
