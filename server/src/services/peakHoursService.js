function getCurrentIstHour() {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  return Number(formatted) % 24;
}

export function getPeakHoursStatus() {
  const startHour = Number(process.env.PEAK_HOURS_START ?? 21);
  const endHour = Number(process.env.PEAK_HOURS_END ?? 1);
  const demoOverride = process.env.PEAK_HOURS_DEMO_OVERRIDE === "true";
  const currentIstHour = getCurrentIstHour();

  const withinWindow =
    startHour > endHour
      ? currentIstHour >= startHour || currentIstHour < endHour
      : currentIstHour >= startHour && currentIstHour < endHour;

  return {
    isOpen: withinWindow || demoOverride,
    withinWindow,
    isDemoOverride: !withinWindow && demoOverride,
    currentIstHour,
    windowLabel: "9:00 PM – 1:00 AM IST",
  };
}
