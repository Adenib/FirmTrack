// Dates for forms, taken from the person's own clock. toISOString() gives the
// UTC day, which is yesterday for the first hour of a Nigerian morning.
const pad = (n: number) => String(n).padStart(2, '0')

export const localDate = (at: Date = new Date()) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
export const localToday = () => localDate()
