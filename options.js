const form = document.getElementById("profileForm");
chrome.storage.local.get("profile", ({ profile = {} }) => {
  for (const element of form.elements) {
    if (!element.name) continue;
    if (element.type === "checkbox") element.checked = Boolean(profile[element.name]);
    else if (element.name === "skills") element.value = (profile.skills || []).join("\n");
    else if (element.name === "evidence") element.value = (profile.evidence || []).join("\n\n");
    else element.value = profile[element.name] || "";
  }
});
form.addEventListener("submit", event => {
  event.preventDefault();
  chrome.storage.local.get("profile", ({ profile = {} }) => {
    const next = { ...profile };
    for (const element of form.elements) {
      if (!element.name) continue;
      if (element.type === "checkbox") next[element.name] = element.checked;
      else if (element.name === "skills") next.skills = element.value.split("\n").map(v => v.trim()).filter(Boolean);
      else if (element.name === "evidence") next.evidence = element.value.split(/\n\s*\n/).map(v => v.trim()).filter(Boolean);
      else next[element.name] = element.value.trim();
    }
    chrome.storage.local.set({ profile: next }, () => {
      document.getElementById("saved").textContent = "Profile saved locally.";
      setTimeout(() => document.getElementById("saved").textContent = "", 2500);
    });
  });
});
