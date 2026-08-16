import { AppleLogo } from "@phosphor-icons/react/AppleLogo";
import { BatteryCharging } from "@phosphor-icons/react/BatteryCharging";
import { Bluetooth } from "@phosphor-icons/react/Bluetooth";
import { BookOpen } from "@phosphor-icons/react/BookOpen";
import { Bug } from "@phosphor-icons/react/Bug";
import { Buildings } from "@phosphor-icons/react/Buildings";
import { ChalkboardTeacher } from "@phosphor-icons/react/ChalkboardTeacher";
import { Camera } from "@phosphor-icons/react/Camera";
import { Cloud } from "@phosphor-icons/react/Cloud";
import { Code } from "@phosphor-icons/react/Code";
import { Cpu } from "@phosphor-icons/react/Cpu";
import { Database } from "@phosphor-icons/react/Database";
import { Desktop } from "@phosphor-icons/react/Desktop";
import { DesktopTower } from "@phosphor-icons/react/DesktopTower";
import { DeviceMobile } from "@phosphor-icons/react/DeviceMobile";
import { Envelope } from "@phosphor-icons/react/Envelope";
import { FileCode } from "@phosphor-icons/react/FileCode";
import { Folders } from "@phosphor-icons/react/Folders";
import { Gear } from "@phosphor-icons/react/Gear";
import { GearSix } from "@phosphor-icons/react/GearSix";
import { GitBranch } from "@phosphor-icons/react/GitBranch";
import { GithubLogo } from "@phosphor-icons/react/GithubLogo";
import { Globe } from "@phosphor-icons/react/Globe";
import { HardDrive } from "@phosphor-icons/react/HardDrive";
import { Headphones } from "@phosphor-icons/react/Headphones";
import { IdentificationCard } from "@phosphor-icons/react/IdentificationCard";
import { Key } from "@phosphor-icons/react/Key";
import { Keyboard } from "@phosphor-icons/react/Keyboard";
import { Lifebuoy } from "@phosphor-icons/react/Lifebuoy";
import { LinuxLogo } from "@phosphor-icons/react/LinuxLogo";
import { Lock } from "@phosphor-icons/react/Lock";
import { MapPin } from "@phosphor-icons/react/MapPin";
import { Microphone } from "@phosphor-icons/react/Microphone";
import { Monitor } from "@phosphor-icons/react/Monitor";
import { Mouse } from "@phosphor-icons/react/Mouse";
import { Network } from "@phosphor-icons/react/Network";
import { Password } from "@phosphor-icons/react/Password";
import { Phone } from "@phosphor-icons/react/Phone";
import { Plugs } from "@phosphor-icons/react/Plugs";
import { Printer } from "@phosphor-icons/react/Printer";
import { ProjectorScreen } from "@phosphor-icons/react/ProjectorScreen";
import { Shield } from "@phosphor-icons/react/Shield";
import { Student } from "@phosphor-icons/react/Student";
import { TerminalWindow } from "@phosphor-icons/react/TerminalWindow";
import { Usb } from "@phosphor-icons/react/Usb";
import { WifiHigh } from "@phosphor-icons/react/WifiHigh";
import { WindowsLogo } from "@phosphor-icons/react/WindowsLogo";
import { Wrench } from "@phosphor-icons/react/Wrench";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";

import type { CategoryIconName } from "./category-icon-catalog";

const icons = {
  "wifi-high": WifiHigh,
  network: Network,
  globe: Globe,
  cloud: Cloud,
  cpu: Cpu,
  desktop: Desktop,
  "desktop-tower": DesktopTower,
  monitor: Monitor,
  "device-mobile": DeviceMobile,
  phone: Phone,
  "hard-drive": HardDrive,
  database: Database,
  folders: Folders,
  "file-code": FileCode,
  code: Code,
  "terminal-window": TerminalWindow,
  "git-branch": GitBranch,
  "github-logo": GithubLogo,
  bug: Bug,
  wrench: Wrench,
  gear: Gear,
  "gear-six": GearSix,
  printer: Printer,
  "projector-screen": ProjectorScreen,
  keyboard: Keyboard,
  mouse: Mouse,
  usb: Usb,
  plugs: Plugs,
  "battery-charging": BatteryCharging,
  bluetooth: Bluetooth,
  headphones: Headphones,
  microphone: Microphone,
  camera: Camera,
  envelope: Envelope,
  key: Key,
  password: Password,
  lock: Lock,
  shield: Shield,
  "identification-card": IdentificationCard,
  student: Student,
  "book-open": BookOpen,
  "chalkboard-teacher": ChalkboardTeacher,
  buildings: Buildings,
  "map-pin": MapPin,
  "windows-logo": WindowsLogo,
  "apple-logo": AppleLogo,
  "linux-logo": LinuxLogo,
  lifebuoy: Lifebuoy,
} as const satisfies Record<CategoryIconName, PhosphorIcon>;

export default function CategoryIconPack({
  name,
  className,
}: {
  name: CategoryIconName;
  className?: string;
}) {
  const Icon = icons[name];
  return <Icon aria-hidden="true" className={className} weight="bold" />;
}
