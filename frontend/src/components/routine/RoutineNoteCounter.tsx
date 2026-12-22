import { MAX_ROUTINE_NOTE_LENGTH } from "@/lib/routineNoteLength";

export default function RoutineNoteCounter({
  id,
  length,
}: {
  id: string;
  length: number;
}) {
  const overLimit = length > MAX_ROUTINE_NOTE_LENGTH;
  return (
    <p
      id={id}
      className={`text-xs ${overLimit ? "font-medium text-red-700" : "text-zinc-600"}`}
    >
      {length} / {MAX_ROUTINE_NOTE_LENGTH}
      {overLimit ? " · Too long" : ""}
    </p>
  );
}
