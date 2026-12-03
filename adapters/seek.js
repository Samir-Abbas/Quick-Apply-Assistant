(function () {
  const C = window.QuickApplyCore;
  window.SeekAdapter = {
    matches: () => /(^|\.)seek\.com\.au$/i.test(location.hostname) || location.hostname.toLowerCase().includes("seek.com"),
    inspect() {
      const text = C.pageText();
      const applyButtons = [...document.querySelectorAll("button, a")].filter(el => C.visible(el) && /quick apply|apply/i.test(C.clean(el.textContent)));
      const external = applyButtons.some(el => el.tagName === "A" && el.href && !new URL(el.href, location.href).hostname.endsWith("seek.com.au"));
      const supported = applyButtons.length > 0 && !external;
      return {
        platform: "SEEK",
        supported,
        reason: supported ? "Application appears to remain on SEEK." : external ? "Apply action redirects to an external website." : "No supported Quick Apply action was detected.",
        job: {
          title: C.extractTitle(["[data-automation='job-detail-title']", "h1"]),
          company: C.extractTitle(["[data-automation='advertiser-name']", "[data-automation='job-detail-company']"]),
          url: location.href,
          description: text
        },
        questions: C.findQuestions()
      };
    }
  };
})();
