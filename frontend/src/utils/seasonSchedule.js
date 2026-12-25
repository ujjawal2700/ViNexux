import { isCurrentTheme } from '../../../shared/seasonalThemes';
// Schedule fields are always India time, whatever the admin's own device uses.
const valid = value => value && Number.isFinite(+new Date(value));
export const indiaInput = value => valid(value) ? new Date(+new Date(value) + 330 * 60000).toISOString().slice(0, 16) : '';
export const indiaUTC = value => valid(`${value}:00+05:30`) ? new Date(`${value}:00+05:30`).toISOString() : null;
export const indiaLabel = value => valid(value) ? `${new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}` : '';
export function themeStatus(theme, active, now = Date.now()) {
  if (active?.id && active.id === theme._id) return { key: 'live', label: 'Live now' };
  if (theme.published && !isCurrentTheme(theme.published)) return { key: 'old', label: 'Old design', detail: 'Open it to give it the new look' };
  const schedule = theme.published ? theme.publishedSchedule : null;
  if (schedule?.enabled && +new Date(schedule.startAt) > now) return { key: 'scheduled', label: 'Scheduled', detail: `Starts ${indiaLabel(schedule.startAt)}` };
  if (schedule?.enabled && +new Date(schedule.endAt) <= now) return { key: 'ended', label: 'Ended', detail: `Finished ${indiaLabel(schedule.endAt)}` };
  return theme.published ? { key: 'ready', label: 'Ready', detail: 'Not showing right now' } : { key: 'draft', label: 'Draft', detail: 'Never shown to customers' };
}
