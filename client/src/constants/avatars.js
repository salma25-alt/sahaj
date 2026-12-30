export const DEFAULT_AVATAR_ID = "minimal_default";

export const AVATAR_PRESETS = [
  { id: "minimal_default", label: "Simple", bg: "#E7F0F4" },
  { id: "tea_cup", label: "Warm Cup", bg: "#E3F2F7" },
  { id: "calm_leaf", label: "Calm Leaf", bg: "#E4F1E4" },
  { id: "soft_cloud", label: "Soft Cloud", bg: "#EBF3FA" },
  { id: "crescent_moon", label: "Quiet Moon", bg: "#EDEAF8" },
  { id: "origami_boat", label: "Paper Boat", bg: "#E3F3F1" },
  { id: "mountain_peak", label: "Still Peak", bg: "#E6EFEA" },
  { id: "lotus_bloom", label: "Soft Lotus", bg: "#FCECF0" },
  { id: "rain_drop", label: "Raindrop", bg: "#E4F1F8" },
  { id: "warm_sun", label: "Morning Sun", bg: "#FFF3DC" },
  { id: "pine_tree", label: "Pine Grove", bg: "#E2EFE5" },
  { id: "paper_plane", label: "Paper Note", bg: "#FBEFE6" },
];

export function getAvatarMeta(avatarId) {
  return AVATAR_PRESETS.find((a) => a.id === avatarId) || AVATAR_PRESETS[0];
}
