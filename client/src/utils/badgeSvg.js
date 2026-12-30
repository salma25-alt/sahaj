export const GOOD_REVIEW_MIN_STARS = 4;
export const CERTIFICATE_MILESTONES = [10, 20, 50];

function escapeXml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function getCertificateId(badge, milestone = 10) {
  const alias = String(badge?.anonymousAlias || "PEER")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4) || "PEER";
  const m = Number(milestone || 10);
  const code = ((m * 104729 + alias.charCodeAt(0) * 97 + alias.length * 31) % 899999) + 100000;
  return `SHJ-${alias}-${m}P-${code}`;
}

export function getBadgeProgress(badge) {
  const chats = Number(badge?.completedListenerChats || 0);
  const mins = Number(badge?.verifiedListeningMinutes || 0);
  const quizPassed = Boolean(badge?.quizPassed);
  const positiveUsers = Number(badge?.positiveReviewUsers || 0);
  const minStars = Number(badge?.goodReviewMinStars || GOOD_REVIEW_MIN_STARS);

  const unlockedMilestones = CERTIFICATE_MILESTONES.filter(
    (m) => positiveUsers >= m
  );
  const certificateMilestone =
    unlockedMilestones.length > 0
      ? unlockedMilestones[unlockedMilestones.length - 1]
      : 0;
  const earned = certificateMilestone >= CERTIFICATE_MILESTONES[0];
  const nextMilestone =
    CERTIFICATE_MILESTONES.find((m) => positiveUsers < m) || null;

  let tierName = "No certificate earned yet";
  let nextLabel = `Get ${10 - Math.min(10, positiveUsers)} more unique good reviews (${minStars}★+) to unlock 10+ Certificate`;
  let pct = Math.min(100, Math.round((positiveUsers / 10) * 100));

  if (certificateMilestone === 50) {
    tierName = "50+ Users Helped";
    nextLabel = "Highest milestone unlocked — 50+ users ki madad ki!";
    pct = 100;
  } else if (certificateMilestone === 20) {
    tierName = "20+ Users Helped";
    nextLabel = `${50 - positiveUsers} more unique good reviews (${minStars}★+) to unlock 50+ Certificate`;
    pct = Math.round(((positiveUsers - 20) / 30) * 100);
  } else if (certificateMilestone === 10) {
    tierName = "10+ Users Helped";
    nextLabel = `${20 - positiveUsers} more unique good reviews (${minStars}★+) to unlock 20+ Certificate`;
    pct = Math.round(((positiveUsers - 10) / 10) * 100);
  } else if (!quizPassed) {
    nextLabel = `Pass 3/3 quiz to Go Live, then earn ${10} unique good reviews (${minStars}★+) for your first certificate`;
  }

  return {
    chats,
    mins,
    quizPassed,
    positiveUsers,
    minStars,
    earned,
    unlockedMilestones,
    certificateMilestone,
    nextMilestone,
    tierName,
    headline: earned ? `${certificateMilestone}+ users ki madad ki` : null,
    nextLabel,
    pct,
    certId: getCertificateId(badge, certificateMilestone || 10),
    tiers: [
      {
        id: "quiz",
        title: "Empathy Ready",
        req: "Pass 3/3 quiz",
        desc: "Unlocks Go Live listener mode only (no certificate yet)",
        unlocked: quizPassed,
      },
      {
        id: "m10",
        title: "10+ Certificate",
        req: `10 unique users · ${minStars}★+`,
        desc: "First certificate: 10+ users ki madad ki",
        unlocked: positiveUsers >= 10,
      },
      {
        id: "m20",
        title: "20+ Certificate",
        req: `20 unique users · ${minStars}★+`,
        desc: "Milestone upgrade: 20+ users ki madad ki",
        unlocked: positiveUsers >= 20,
      },
      {
        id: "m50",
        title: "50+ Certificate",
        req: `50 unique users · ${minStars}★+`,
        desc: "Senior recognition: 50+ users ki madad ki",
        unlocked: positiveUsers >= 50,
      },
    ],
  };
}

function triggerSvgDownload(svg, filename) {
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadBadgeSvg(badge, milestoneOverride = null) {
  const progress = getBadgeProgress(badge);
  const activeMilestone = milestoneOverride || progress.certificateMilestone;
  if (!progress.unlockedMilestones.includes(activeMilestone)) return;

  const alias = escapeXml(badge.anonymousAlias);
  const headline = escapeXml(`${activeMilestone}+ users ki madad ki`);
  const disclaimer = escapeXml(
    badge.disclaimer ||
      "App-verified non-clinical peer support record based on unique user reviews."
  );
  const dateLabel = escapeXml(new Date().toLocaleDateString("en-IN"));

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="440" viewBox="0 0 800 440">
  <rect width="800" height="440" rx="28" fill="#F5F9FB"/>
  <rect x="20" y="20" width="760" height="400" rx="22" fill="#FFFFFF" stroke="#C2D8E0" stroke-width="2.5"/>
  <rect x="46" y="46" width="708" height="10" rx="5" fill="#1F7A94"/>
  <text x="46" y="106" font-family="system-ui, sans-serif" font-size="22" font-weight="800" fill="#1F7A94">Sahaj Peer Support</text>
  <text x="46" y="130" font-family="system-ui, sans-serif" font-size="12" letter-spacing="1.4" fill="#5D747E">VERIFIED MILESTONE BADGE</text>
  <rect x="548" y="88" width="206" height="38" rx="19" fill="#E8F6F4"/>
  <text x="651" y="112" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="700" fill="#1F6E68">${activeMilestone}+ Users Helped</text>
  <text x="46" y="206" font-family="Georgia, serif" font-size="48" font-weight="700" fill="#1E333C">${alias}</text>
  <text x="46" y="246" font-family="system-ui, sans-serif" font-size="20" font-weight="700" fill="#2A968E">${headline}</text>
  <text x="46" y="278" font-family="system-ui, sans-serif" font-size="14" fill="#5D747E">Verified by ${activeMilestone}+ unique peers with ${progress.minStars}★–5★ reviews.</text>
  <text x="46" y="346" font-family="system-ui, sans-serif" font-size="14" font-weight="600" fill="#1E333C">Issued on: ${dateLabel}</text>
  <text x="46" y="388" font-family="system-ui, sans-serif" font-size="11.5" fill="#5D747E">${disclaimer}</text>
</svg>`;

  triggerSvgDownload(
    svg,
    `sahaj-badge-${activeMilestone}plus-${badge.anonymousAlias.toLowerCase()}.svg`
  );
}

export function downloadCertificateSvg(badge, milestoneOverride = null) {
  const progress = getBadgeProgress(badge);
  const activeMilestone = milestoneOverride || progress.certificateMilestone;
  if (!progress.unlockedMilestones.includes(activeMilestone)) return;

  const alias = escapeXml(badge.anonymousAlias);
  const headline = escapeXml(`${activeMilestone}+ users ki madad ki`);
  const certId = escapeXml(getCertificateId(badge, activeMilestone));
  const disclaimer = escapeXml(
    badge.disclaimer ||
      "App-verified non-clinical peer support record based on unique user reviews (not a clinical or government certification)."
  );
  const dateLabel = escapeXml(
    new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  );

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="620" viewBox="0 0 960 620">
  <rect width="960" height="620" fill="#F5F9FB"/>
  <rect x="28" y="28" width="904" height="564" rx="22" fill="#FFFFFF" stroke="#1F7A94" stroke-width="3"/>
  <rect x="44" y="44" width="872" height="532" rx="16" fill="none" stroke="#C2D8E0" stroke-width="1.5"/>
  <text x="480" y="114" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15" font-weight="700" letter-spacing="3" fill="#2A968E">SAHAJ PEER SUPPORT</text>
  <text x="480" y="168" text-anchor="middle" font-family="Georgia, serif" font-size="38" font-weight="700" fill="#1E333C">Certificate of Appreciation</text>
  <text x="480" y="216" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" fill="#5D747E">Is certificate ke zariye hum respect karte hain</text>
  <text x="480" y="286" text-anchor="middle" font-family="Georgia, serif" font-size="54" font-weight="700" fill="#1F7A94">${alias}</text>
  <line x1="250" y1="308" x2="710" y2="308" stroke="#C2D8E0" stroke-width="2"/>
  <text x="480" y="358" text-anchor="middle" font-family="system-ui, sans-serif" font-size="24" font-weight="700" fill="#2A968E">${headline}</text>
  <text x="480" y="392" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15" fill="#5D747E">${activeMilestone}+ alag users se positive (${progress.minStars}★–5★) peer review prapt karne ke liye.</text>
  <rect x="110" y="442" width="210" height="72" rx="14" fill="#F5F9FB" stroke="#DFEAEE"/>
  <text x="215" y="472" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#5D747E">ISSUED ON</text>
  <text x="215" y="496" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#1E333C">${dateLabel}</text>
  <rect x="375" y="442" width="210" height="72" rx="14" fill="#E8F6F4" stroke="#B5DFDB"/>
  <text x="480" y="472" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#1F6E68">MILESTONE</text>
  <text x="480" y="496" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#1F6E68">${activeMilestone}+ Users Helped</text>
  <rect x="640" y="442" width="210" height="72" rx="14" fill="#F5F9FB" stroke="#DFEAEE"/>
  <text x="745" y="472" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#5D747E">RECORD ID</text>
  <text x="745" y="496" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15" font-weight="700" fill="#1E333C">${certId}</text>
  <text x="480" y="550" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#5D747E">${disclaimer}</text>
</svg>`;

  triggerSvgDownload(
    svg,
    `sahaj-certificate-${activeMilestone}plus-${badge.anonymousAlias.toLowerCase()}.svg`
  );
}
