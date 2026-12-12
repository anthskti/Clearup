// The API and migration runner use Bun. Keep its runtime-specific API typed here.
const { randomUUIDv7 } = require("bun") as { randomUUIDv7: () => string };

export function createSubmissionTrackingId(): string {
  return randomUUIDv7();
}
