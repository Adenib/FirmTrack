export type Window = { weekday: number; start_time: string; end_time: string }
export type TimeOff = { starts_on: string; ends_on: string }

// Nigeria is UTC+1 all year, so a Notary's hours are the same all year.
const LAGOS_MS = 3600000

export function lagosParts(at: Date) {
  const shifted = new Date(at.getTime() + LAGOS_MS)
  return {
    day: shifted.toISOString().slice(0, 10),
    weekday: shifted.getUTCDay(),
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  }
}

const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// Why the Notary cannot be booked at this time, or null if they can. A Notary
// who has set no hours is open any time; time off always counts.
export function availabilityProblem(windows: Window[], timeOff: TimeOff[], at: Date): string | null {
  const { day, weekday, minutes } = lagosParts(at)
  if (timeOff.some((t) => t.starts_on <= day && day <= t.ends_on)) return 'The Notary is away on that day'
  if (windows.length === 0) return null
  const fits = windows.some((w) => w.weekday === weekday && toMinutes(w.start_time) <= minutes && minutes < toMinutes(w.end_time))
  return fits ? null : `That is outside the Notary's working hours on ${WEEKDAYS[weekday]}`
}
