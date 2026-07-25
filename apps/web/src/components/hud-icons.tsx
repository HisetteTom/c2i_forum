import type { ComponentProps } from "react";
import {
  Archive,
  Broadcast,
  ChatCircleText,
  Clock,
  Cpu,
  Desktop,
  Folders,
  Key,
  LockKey,
  MagnifyingGlass,
  PaperPlaneRight,
  Plus,
  Pulse,
  Radio,
  Scales,
  ShieldCheck,
  ShieldWarning,
  Terminal,
  TerminalWindow,
  User,
  UsersThree,
  WarningCircle,
  Waveform,
  WifiHigh,
} from "@phosphor-icons/react";
import { cn } from "@c2i_forum/ui/lib/utils";

type IconProps = ComponentProps<typeof WifiHigh>;

export function HudWifi({ className, weight = "bold", ...props }: IconProps) {
  return <WifiHigh className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudCpu({ className, weight = "bold", ...props }: IconProps) {
  return <Cpu className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudLaptop({ className, weight = "bold", ...props }: IconProps) {
  return <Desktop className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudKey({ className, weight = "bold", ...props }: IconProps) {
  return <Key className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudTicket({ className, weight = "bold", ...props }: IconProps) {
  return <TerminalWindow className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudUser({ className, weight = "bold", ...props }: IconProps) {
  return <User className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudPlus({ className, weight = "bold", ...props }: IconProps) {
  return <Plus className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudArchives({ className, weight = "bold", ...props }: IconProps) {
  return <Archive className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudTerminal({ className, weight = "bold", ...props }: IconProps) {
  return <Terminal className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudMessage({ className, weight = "bold", ...props }: IconProps) {
  return <ChatCircleText className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudClock({ className, weight = "bold", ...props }: IconProps) {
  return <Clock className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudShieldCheck({ className, weight = "bold", ...props }: IconProps) {
  return <ShieldCheck className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudFolders({ className, weight = "bold", ...props }: IconProps) {
  return <Folders className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudShieldWarning({ className, weight = "bold", ...props }: IconProps) {
  return <ShieldWarning className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudUsersGroup({ className, weight = "bold", ...props }: IconProps) {
  return <UsersThree className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudScale({ className, weight = "bold", ...props }: IconProps) {
  return <Scales className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudLockKey({ className, weight = "bold", ...props }: IconProps) {
  return <LockKey className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudSearch({ className, weight = "bold", ...props }: IconProps) {
  return (
    <MagnifyingGlass className={cn("size-4 shrink-0", className)} weight={weight} {...props} />
  );
}

export function HudSend({ className, weight = "bold", ...props }: IconProps) {
  return (
    <PaperPlaneRight className={cn("size-4 shrink-0", className)} weight={weight} {...props} />
  );
}

export function HudPulse({ className, weight = "bold", ...props }: IconProps) {
  return <Pulse className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudBroadcast({ className, weight = "bold", ...props }: IconProps) {
  return <Broadcast className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudWaveform({ className, weight = "bold", ...props }: IconProps) {
  return <Waveform className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudRadio({ className, weight = "bold", ...props }: IconProps) {
  return <Radio className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

export function HudWarningCircle({ className, weight = "bold", ...props }: IconProps) {
  return <WarningCircle className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
}

