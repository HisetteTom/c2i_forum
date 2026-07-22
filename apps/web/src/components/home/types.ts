export interface Comment {
  id: string;
  author: string;
  body: string;
  createdAt: string;
  isTechnician: boolean;
}

export type TicketCategory = "wifi" | "software" | "hardware" | "accounts";

export interface Ticket {
  id: string;
  title: string;
  body: string;
  category: TicketCategory;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  author: string;
  assigned: string;
  repliesCount: number;
  createdAt: string;
  comments: Comment[];
}

export const INITIAL_TICKETS: Ticket[] = [
  {
    id: "TKT-1089",
    title: "WiFi connection drops constantly on library 2nd floor",
    body: "Signal level seems high, but the connection times out every 5-10 minutes on macOS Sequoia. Already tried renewing DHCP lease and forgetting network. Other students around the wood tables are experiencing the same issue. Possible AP overload?",
    category: "wifi",
    status: "OPEN",
    author: "a.bernard@student.junia.com",
    assigned: "UNASSIGNED",
    repliesCount: 2,
    createdAt: "10m ago",
    comments: [
      {
        id: "c1",
        author: "m.legrand@student.junia.com",
        body: "Same here on Windows 11. It connects but says 'No Internet' after a few minutes.",
        createdAt: "5m ago",
        isTechnician: false,
      },
      {
        id: "c2",
        author: "sys_monitor",
        body: "Automated alert: AP-LIB-02 shows high channel utilization (92% on 5GHz).",
        createdAt: "2m ago",
        isTechnician: true,
      },
    ],
  },
  {
    id: "TKT-1084",
    title: "Matlab license activation failure - Error -9",
    body: "Trying to launch Matlab on my student laptop but getting 'License Manager Error -9'. The campus activation key we received in the student email back in September seems expired or invalid. Need updated activation file.",
    category: "software",
    status: "IN_PROGRESS",
    author: "j.martin@student.junia.com",
    assigned: "c2i_tech_01",
    repliesCount: 1,
    createdAt: "2h ago",
    comments: [
      {
        id: "c3",
        author: "c2i_tech_01",
        body: "Looking into this. It seems the central Junia license portal is under maintenance. I will verify if we can issue a temporary stand-alone license file.",
        createdAt: "1h ago",
        isTechnician: true,
      },
    ],
  },
  {
    id: "TKT-1077",
    title: "Broken HDMI cable connector in room E-203",
    body: "The physical HDMI connector at the teacher's console is bent out of shape and cannot plug into any laptop. The projector currently displays a blue 'No Signal' screen. We need a technician to swap the patch cable.",
    category: "hardware",
    status: "OPEN",
    author: "prof.dubois@junia.com",
    assigned: "UNASSIGNED",
    repliesCount: 0,
    createdAt: "5h ago",
    comments: [],
  },
  {
    id: "TKT-1065",
    title: "Unable to synchronize Junia portal account credentials",
    body: "Password change on the main Junia website was successful, but I cannot access my school email or MS Teams. It says 'Wrong password'. It seems the Active Directory synchronization is stuck for my account.",
    category: "accounts",
    status: "RESOLVED",
    author: "m.legrand@student.junia.com",
    assigned: "c2i_tech_02",
    repliesCount: 2,
    createdAt: "1d ago",
    comments: [
      {
        id: "c4",
        author: "c2i_tech_02",
        body: "Triggered a manual synchronization on your account object. Could you test logging in again in 5 minutes?",
        createdAt: "18h ago",
        isTechnician: true,
      },
      {
        id: "c5",
        author: "m.legrand@student.junia.com",
        body: "Confirming it works now! Thanks for the quick fix.",
        createdAt: "17h ago",
        isTechnician: false,
      },
    ],
  },
  {
    id: "TKT-1051",
    title: "Eduroam authentication loop on Android 14",
    body: "Eduroam network loops at authenticating forever. System logs show 'outer identity anonymous validation failed'. Followed the online guide step-by-step but no success.",
    category: "wifi",
    status: "RESOLVED",
    author: "e.petit@student.junia.com",
    assigned: "c2i_tech_01",
    repliesCount: 1,
    createdAt: "3d ago",
    comments: [
      {
        id: "c6",
        author: "c2i_tech_01",
        body: "Android 14 enforces stricter trust checks. In the network settings, configure: CA certificate to 'Use system certificates', Domain to 'junia.com', and EAP method to PEAP. Let us know if that connects.",
        createdAt: "2d ago",
        isTechnician: true,
      },
    ],
  },
];
