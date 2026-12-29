# UI/UX review: GRIET Timetable

**Date:** 29 December 2026 · **Companion to** [PROJECT_AUDIT.md](PROJECT_AUDIT.md)

**Method:** the frontend was run locally on sample data built from the seeded CSE timetable, and captured at 1366 px and 390 px widths.

## Verdict

The visual identity is distinctive and consistent: warm paper background, navy and orange, serif headings. Keep it. The problem is hierarchy. Pages are laid out like a magazine, while people open this app standing in a corridor, on a phone, asking **"what's next, and where?"**

## P0: phones

### U1. The day view breaks at 390 px
- The initials block takes about half of each card.
- Times wrap over three lines ("09:00 / – / 10:40").
- The **NOW** badge is cut off at the right edge.

**Fix:** drop the large initials block on small screens and give the card the full width. Suggested layout:

```
09:00  CN  · Computer Networks          Room 1302
10:40  Dr. G. Prasanthi
----------------------------------------------
10:40  AI            [NOW · 40 min left] Room 1302
12:20  Dr. N. Krishna Chythanya
```

### U2. The week view shows one period out of seven on a phone
The rest is reached by sideways scrolling, with no visual cue. The course directory below it also overflows.

**Fix:** on phones, replace the grid with day tabs (Mon to Sat) and a vertical list, with today selected. Keep the grid for tablet and desktop.

## P1: core tasks

| # | Finding | Recommendation |
|---|---|---|
| U3 | **The day view never shows the room**, the thing students need most | Show room on every card |
| U4 | The first class starts about 550 px down, below a very large title, date controls and a helper sentence | Compact one-line header; put "Now / Next" at the top |
| U5 | Reaching a timetable takes Home → All Timetables → branch → section | Put a Year, Branch, Section picker on Home and remember the choice |
| U6 | "Faculty Login" opens a page titled "Administrator Portal" | One "Staff sign in" page that routes by role |
| U7 | Live monitor "Jump to Period" labels do not match the timetable: it offers Lunch at 11:30 and P4 at 12:10, and P4 jumps to 12:30, which is lunch ([LiveMonitorPage.jsx:8](../frontend/src/pages/LiveMonitorPage.jsx#L8)) | Build the buttons from the periods in the database |
| U8 | Faculty grid shows "Room Room 1302" ([FacultyDashboard.jsx:306](../frontend/src/pages/FacultyDashboard.jsx#L306)) | Format room names in one shared function |
| U9 | Double and triple periods are repeated as separate cells, so a lab looks like three classes | Merge adjacent cells with the same subject |
| U10 | In the week grid, initials take half of each cell while names are cut to "Dr. G. Prasa…". "TBA" sessions get a meaningless "T" block. | Remove initials from grid cells; show full name and room |
| U11 | CR override asks for free start and end times and defaults to 09:00 even mid-morning. Today's timetable sits below the form. | Let the CR tap a session in today's list, then choose "substitute", "room change" or "cancelled", and preview before saving |

## P2: consistency and polish

- **Button hierarchy:** orange marks both primary actions and **Sign out**, and Sign out appears twice on dashboards. Keep one, in the navbar, styled as secondary.
- **Developer language:** "API READY" in public navigation, "Scrape My Profile", "Scrape Web Profiles & Photos" next to "Sync From Official GRIET Website". Use "Refresh profile", and show system status only when something is wrong.
- **Cryptic labels:** "Y3 - CSE - 1" and "AIML :1". Write "CSE · Year 3 · Section 1".
- **Redundant text:** the directory repeats "Year 1 / I" and "Click any branch to view sections" on every row.
- **Icons:** emoji render differently on each device. Use one SVG icon set.
- **Admin tabs:** on phones only two of seven fit, with no sign there are more. Use a dropdown or a scroll cue.
- **Unstyled control:** the directory search box uses the browser default. Give it the same style as other inputs.
- **Page titles:** every page has the same browser tab title. Set one per page.

## Design system

The stylesheet uses variables in places but has drifted:

- About **217 distinct hex colours** in `App.css`
- About **70** font sizes under 0.8 rem
- About **95** inline `style={{…}}` blocks in pages and admin screens
- No print rules

**Fix:** define tokens (about 10 colours, 6 type sizes, a 4 px spacing scale), then build shared `Button`, `Card`, `Tabs`, `Input`, `Badge` and `PageHeader` components. Set 12 px as the minimum text size and 44 px as the minimum touch target.

## Order of work

| Step | Items | Size |
|---|---|---|
| 1. Quick fixes | U3, U6, U7, U8, button hierarchy, labels | Small |
| 2. Phone layouts | U1, U2 | Medium |
| 3. Faster access | U4, U5, U9, U10 | Medium |
| 4. CR flow | U11 | Medium |
| 5. Design system | Tokens and shared components | Large |

## Not covered

- Keyboard, screen reader and measured contrast testing
- Admin tables, modals, upload dialogs and the designer grid
- Loading, empty and error states with real data, and real users

A short session watching three students and one CR use the app on their own phones would be the best check on these priorities.
