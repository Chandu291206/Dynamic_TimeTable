import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import WeeklyTimetableGrid from '../components/WeeklyTimetableGrid.jsx'

describe('WeeklyTimetableGrid', () => {
  it('renders real class details, rooms, faculty names, and merges multi-period slots', () => {
    const weeklyData = {
      class: {
        id: 1,
        label: 'II Year · CSE I',
        academic_year: '2026-27',
        effective_from: '30-06-2026',
      },
      periods: [
        { period: 1, startTime: '09:00', endTime: '09:50' },
        { period: 2, startTime: '09:50', endTime: '10:40' },
        { period: 'LUNCH', startTime: '12:20', endTime: '12:55', isLunch: true },
      ],
      days: [
        {
          day: 0,
          dayName: 'Monday',
          date: '2026-12-28',
          slots: [
            {
              id: 101,
              startTime: '09:00',
              endTime: '10:40',
              room: '1302',
              subject: { id: 1, code: 'CN', name: 'Computer Networks', isBreak: false },
              faculty: { id: 2, name: 'Dr. G. Prasanthi' },
            },
          ],
        },
      ],
      courses: [],
      academic_calendar: [],
    }

    const { container } = render(
      <WeeklyTimetableGrid weeklyData={weeklyData} onOpen={vi.fn()} todayIso="2026-12-28" />,
    )

    expect(screen.getByText('AY : 2026-27')).toBeInTheDocument()
    expect(screen.getByText('30 Jun 2026')).toBeInTheDocument()
    expect(screen.getAllByText('Dr. G. Prasanthi').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Room 1302').length).toBeGreaterThan(0)

    const mergedCell = container.querySelector('td[colspan="2"]')
    expect(mergedCell).not.toBeNull()
  })
})
