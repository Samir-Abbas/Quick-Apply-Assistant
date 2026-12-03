(function () {
  const C = window.QuickApplyCore;
  window.IndeedAdapter = {
    matches: () => /(^|\.)indeed\./i.test(location.hostname) || location.hostname.toLowerCase().includes("indeed.com"),
    inspect() {
      const text = C.pageText();
      const applyButtons = [...document.querySelectorAll("button, a")].filter(el => C.visible(el) && /apply now|easily apply|apply/i.test(C.clean(el.textContent)));
      const external = applyButtons.some(el => el.tagName === "A" && el.href && !new URL(el.href, location.href).hostname.endsWith("indeed.com"));
      const supported = applyButtons.length > 0 && !external;
      return {
        platform: "Indeed",
        supported,
        reason: supported ? "Application appears to remain on Indeed." : external ? "Apply action redirects to an external website." : "No supported Indeed application action was detected.",
        job: {
          title: C.extractTitle(["h1[data-testid='jobsearch-JobInfoHeader-title']", "h1"]),
          company: C.extractTitle(["[data-testid='inlineHeader-companyName']", "[data-company-name='true']"]),
          url: location.href,
          description: text
        },
        questions: C.findQuestions()
      };
    }
  };
})();
