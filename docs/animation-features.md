# UI Animation Roadmap & Feature Tracker

This document tracks the integration of ReactBits.dev, Aceternity UI, and Appica UI animations across the C2I Support Forum interface.

- [x] **Feature 1: Sidebar & Mobile Navigation Drawer Transitions**
  - Animated active navigation indicator with smooth scale micro-interactions.
  - Cyberpunk active border glow and subtle layout transitions in desktop sidebar ([sidebar.tsx](file:///home/tom/Projects/c2i_forum/apps/web/src/shared/components/layout/sidebar.tsx)).
  - Smooth backdrop blur & animated slide-up panel for mobile drawer ([mobile-nav-drawer.tsx](file:///home/tom/Projects/c2i_forum/apps/web/src/shared/components/layout/mobile-nav-drawer.tsx)).

- [x] **Feature 2: Ticket Selection & Detail View Transitions (Clicking On/Off a Ticket)**
  - View transitions / slide-and-fade animation when entering ticket details ([ticket-detail.tsx](file:///home/tom/Projects/c2i_forum/apps/web/src/features/dashboard/ticket-detail.tsx)).
  - Smooth back-to-feed transition with state preservation ([ticket-feed.tsx](file:///home/tom/Projects/c2i_forum/apps/web/src/features/dashboard/ticket-feed.tsx)).
  - ReactBits spotlight hover effects on individual ticket cards.

- [x] **Feature 3: Ticket Creation & Submission HUD Effects**
  - **Option A (Active)**: Appica Smooth Progress Bar Fill (`[DISPATCHING 0% -> 100%]`) + Green Check Flash (`[✓ DISPATCH_CONFIRMED]`).
  - **Option B (Alternative)**: Aceternity Laser Border Sweep (glowing laser line racing around the button border).
  - **Option C (Alternative)**: Aceternity Multi-Step Pipeline (`VALIDATE` ➔ `ENCRYPT` ➔ `DISPATCH`).
  - **Option D (Alternative)**: Cyberpunk Signal Pulse & Smooth Form Shrink.
  - Appica Toast animated notifications upon ticket creation.

- [x] **Feature 4: Cyberpunk HUD Micro-Animations & Background Spotlight**
  - Appica cursor-following spotlight background grid overlay.
  - Interactive micro-animations for comment threads, upvote counters, and status badges.
