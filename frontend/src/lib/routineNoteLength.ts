export const MAX_ROUTINE_NOTE_LENGTH = 200;
export const ROUTINE_NOTE_LIMIT_ERROR = `Shorten notes to ${MAX_ROUTINE_NOTE_LENGTH} characters or fewer.`;

export function hasOverLimitRoutineNote({ amNote, pmNote }: { amNote?: string | null; pmNote?: string | null }) {
  return (amNote?.length ?? 0) > MAX_ROUTINE_NOTE_LENGTH || (pmNote?.length ?? 0) > MAX_ROUTINE_NOTE_LENGTH;
}
