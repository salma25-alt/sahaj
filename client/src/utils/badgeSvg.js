function escapeXml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function downloadBadgeSvg(badge) {
  const alias = escapeXml(badge.anonymousAlias);
  const tier = escapeXml(badge.tier);
  const chats = escapeXml(badge.completedListenerChats);
  const mins = escapeXml(badge.verifiedListeningMinutes);
  const disclaimer = escapeXml(badge.disclaimer);
  const dateLabel = escapeXml(new Date().toLocaleDateString("en-IN"));

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="760" height="440" viewBox="0 0 760 440">
  <rect width="760" height="440" rx="28" fill="#F3F6F0"/>
  <rect x="20" y="20" width="720" height="400" rx="22" fill="#FFFFFF" stroke="#DCE8D8" stroke-width="3"/>
  <rect x="44" y="44" width="672" height="10" rx="5" fill="#789B78"/>
  <circle cx="92" cy="112" r="28" fill="#DCE8D8"/>
  <path d="M92 94 C106 100, 108 116, 92 128 C76 116, 78 100, 92 94 Z" fill="#244B3C"/>
  <text x="136" y="106" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700" fill="#244B3C">Sahaj Peer Support</text>
  <text x="136" y="130" font-family="system-ui, -apple-system, sans-serif" font-size="14" fill="#5A6E5E">VERIFIED LISTENING RECORD</text>
  <text x="44" y="208" font-family="system-ui, -apple-system, sans-serif" font-size="40" font-weight="700" fill="#244B3C">${alias}</text>
  <rect x="44" y="228" width="290" height="36" rx="18" fill="#DCE8D8"/>
  <text x="64" y="252" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600" fill="#244B3C">${tier}</text>
  <rect x="44" y="290" width="210" height="72" rx="16" fill="#F3F6F0"/>
  <text x="64" y="320" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="700" fill="#244B3C">${mins} mins</text>
  <text x="64" y="344" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#5A6E5E">Verified Listening Time</text>
  <rect x="276" y="290" width="210" height="72" rx="16" fill="#F3F6F0"/>
  <text x="296" y="320" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="700" fill="#244B3C">${chats} chats</text>
  <text x="296" y="344" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#5A6E5E">Completed Support Chats</text>
  <rect x="508" y="290" width="208" height="72" rx="16" fill="#F3F6F0"/>
  <text x="528" y="320" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="#244B3C">${dateLabel}</text>
  <text x="528" y="344" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#5A6E5E">Issued Date</text>
  <text x="44" y="396" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#6B7E6F">${disclaimer}</text>
</svg>`;

  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `sahaj-badge-${badge.anonymousAlias.toLowerCase()}.svg`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
