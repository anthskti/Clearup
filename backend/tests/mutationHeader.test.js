// ------ Mutation header guard ------
// What: checks the existing request guard without authentication or a database.
// Happy: POST / PUT / PATCH / DELETE pass with the expected header.
// Bad / failed: missing or incorrect headers stop mutations with 403.
// Read path: GET / HEAD / OPTIONS pass without a mutation header.
// ------------------------------------------------------------
import { expect, mock, test } from "bun:test";
import { requireMutationHeader } from "../src/middleware/requireMutationHeader";

function check(method, header) {
  const next = mock();
  const res = { status: mock(() => res), json: mock() };
  requireMutationHeader({ method, headers: header === undefined ? {} : { "x-clearup-client": header } }, res, next);
  return { next, res };
}

test.each(["POST", "PUT", "PATCH", "DELETE"])("%s rejects missing and incorrect headers", (method) => {
  for (const header of [undefined, "0"]) {
    const { next, res } = check(method, header);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  }
});

test.each(["POST", "PUT", "PATCH", "DELETE"])("%s accepts the expected header", (method) => {
  const { next, res } = check(method, "1");
  expect(next).toHaveBeenCalledTimes(1);
  expect(res.status).not.toHaveBeenCalled();
});

test.each(["GET", "HEAD", "OPTIONS"])("%s needs no mutation header", (method) => {
  const { next, res } = check(method);
  expect(next).toHaveBeenCalledTimes(1);
  expect(res.status).not.toHaveBeenCalled();
});
