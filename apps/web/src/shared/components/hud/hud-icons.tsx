import type { ComponentProps } from "react";
import {
  Archive,
  Bell,
  ChatCircleText,
  Check,
  Clock,
  Folders,
  MagnifyingGlass,
  PaperPlaneRight,
  Plus,
  ShieldWarning,
  Terminal,
  TerminalWindow,
  Trash,
  User,
  UsersThree,
} from "@phosphor-icons/react";
import { cn } from "@c2i_forum/ui/lib/utils";

type IconProps = ComponentProps<typeof TerminalWindow>;

const createHudIcon = (Icon: typeof TerminalWindow) =>
  function HudIcon({ className, weight = "bold", ...props }: IconProps) {
    return <Icon className={cn("size-4 shrink-0", className)} weight={weight} {...props} />;
  };

export const HudTicket = createHudIcon(TerminalWindow);
export const HudUser = createHudIcon(User);
export const HudPlus = createHudIcon(Plus);
export const HudArchives = createHudIcon(Archive);
export const HudTerminal = createHudIcon(Terminal);
export const HudMessage = createHudIcon(ChatCircleText);
export const HudClock = createHudIcon(Clock);
export const HudFolders = createHudIcon(Folders);
export const HudShieldWarning = createHudIcon(ShieldWarning);
export const HudUsersGroup = createHudIcon(UsersThree);
export const HudSearch = createHudIcon(MagnifyingGlass);
export const HudSend = createHudIcon(PaperPlaneRight);
export const HudBell = createHudIcon(Bell);
export const HudCheck = createHudIcon(Check);
export const HudTrash = createHudIcon(Trash);
