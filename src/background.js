chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("social-scanner-maintenance", { periodInMinutes: 60 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "social-scanner-maintenance") {
    // Reserved for permitted scheduled sync. Chrome may suspend this worker.
    console.info("Social Data Scanner: maintenance tick");
  }
});
