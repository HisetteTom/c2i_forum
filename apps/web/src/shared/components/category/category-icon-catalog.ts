export const DEFAULT_CATEGORY_ICON = "folders";

export const CATEGORY_ICONS = [
  { name: "wifi-high", label: "Wi-Fi" },
  { name: "network", label: "Network" },
  { name: "globe", label: "Web" },
  { name: "cloud", label: "Cloud" },
  { name: "cpu", label: "Processor" },
  { name: "desktop", label: "Computer" },
  { name: "desktop-tower", label: "Workstation" },
  { name: "monitor", label: "Monitor" },
  { name: "device-mobile", label: "Mobile" },
  { name: "phone", label: "Phone" },
  { name: "hard-drive", label: "Storage" },
  { name: "database", label: "Database" },
  { name: "folders", label: "Folders" },
  { name: "file-code", label: "Code file" },
  { name: "code", label: "Code" },
  { name: "terminal-window", label: "Terminal" },
  { name: "git-branch", label: "Git" },
  { name: "github-logo", label: "GitHub" },
  { name: "bug", label: "Bug" },
  { name: "wrench", label: "Repair" },
  { name: "gear", label: "Settings" },
  { name: "gear-six", label: "Configuration" },
  { name: "printer", label: "Printer" },
  { name: "projector-screen", label: "Projector" },
  { name: "keyboard", label: "Keyboard" },
  { name: "mouse", label: "Mouse" },
  { name: "usb", label: "USB" },
  { name: "plugs", label: "Power" },
  { name: "battery-charging", label: "Battery" },
  { name: "bluetooth", label: "Bluetooth" },
  { name: "headphones", label: "Headphones" },
  { name: "microphone", label: "Microphone" },
  { name: "camera", label: "Camera" },
  { name: "envelope", label: "Email" },
  { name: "key", label: "Access key" },
  { name: "password", label: "Password" },
  { name: "lock", label: "Locked" },
  { name: "shield", label: "Security" },
  { name: "identification-card", label: "Identity card" },
  { name: "student", label: "Student" },
  { name: "book-open", label: "Documentation" },
  { name: "chalkboard-teacher", label: "Classroom" },
  { name: "buildings", label: "Campus" },
  { name: "map-pin", label: "Location" },
  { name: "windows-logo", label: "Windows" },
  { name: "apple-logo", label: "Apple" },
  { name: "linux-logo", label: "Linux" },
  { name: "lifebuoy", label: "Support" },
] as const;

export type CategoryIconName = (typeof CATEGORY_ICONS)[number]["name"];

const categoryIconNames = new Set<string>(CATEGORY_ICONS.map((icon) => icon.name));

export function resolveCategoryIcon(name: string): CategoryIconName {
  // SAFETY: categoryIconNames set membership guarantees name belongs to CategoryIconName union.
  return categoryIconNames.has(name) ? (name as CategoryIconName) : DEFAULT_CATEGORY_ICON;
}
