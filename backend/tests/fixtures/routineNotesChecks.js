import assert from "node:assert/strict";
import { mock } from "bun:test";

const transaction = {};
const database = { query: mock(async () => []), transaction: mock(async (callback) => callback(transaction)) };
const routineModel = {
  create: mock(async (data) => ({ id: 1, ...data })),
  findByPk: mock(),
};
const itemModel = {
  bulkCreate: mock(async (items) => items.map((item, index) => ({ id: index + 10, ...item, customPrice: item.customPrice == null ? null : String(item.customPrice) }))),
  destroy: mock(),
  findAll: mock(async () => []),
  update: mock(async () => [1, [{ id: 10, routineId: 1, productId: 7 }]]),
};
const submissionModel = { findAll: mock(async () => []), bulkCreate: mock(async () => []) };
const categories = mock(async () => new Map([[7, "serum"]]));

mock.module("../../src/db", () => ({ default: database }));
mock.module("../../src/models/Routine", () => ({ default: routineModel }));
mock.module("../../src/models/RoutineProduct", () => ({ default: itemModel }));
mock.module("../../src/models/CatalogSubmission", () => ({ default: submissionModel }));
for (const model of ["Product", "User", "FeaturedRoutine"]) {
  mock.module(`../../src/models/${model}`, () => ({ default: {} }));
}
mock.module("../../src/repositories/ProductRepository", () => ({ ProductRepository: class {
  findCategoriesByIds = categories;
} }));
mock.module("../../src/repositories/UserRepository", () => ({ UserRepository: class {} }));
mock.module("../../src/repositories/ImportJobRepository", () => ({ withFencedImportWrite: mock() }));


const { RoutineService } = await import("../../src/services/RoutineService");
const { RoutineController } = await import("../../src/controllers/RoutineController");
const service = new RoutineService();
const initial = [
  { id: 10, routineId: 1, productId: 7, amNote: "AM", pmNote: "PM", amStepOrder: 1, pmStepOrder: 2 },
  { id: 11, routineId: 1, productId: 8, amNote: "Wash", pmNote: "Rinse", amStepOrder: 2, pmStepOrder: 1 },
  { id: 12, routineId: 1, productId: null, customName: "Balm", amNote: "Custom" },
  { id: 13, routineId: 2, productId: 9, amNote: "Foreign" },
];
let state, missing, failing, committed, rolledBack;
function reset() {
  state = structuredClone(initial);
  missing = failing = undefined;
  committed = rolledBack = 0;
  for (const fn of [itemModel.update, itemModel.destroy, itemModel.bulkCreate, submissionModel.bulkCreate]) fn.mockClear();
}
// Model the managed transaction: only publish staged changes if its callback succeeds.
database.transaction.mockImplementation(async callback => {
  const tx = { rows: structuredClone(state) };
  try {
    const result = await callback(tx);
    state = tx.rows;
    committed++;
    return result;
  } catch (error) { rolledBack++; throw error; }
});
itemModel.findAll.mockImplementation(async () => structuredClone(state.filter(row => row.routineId === 1)));
itemModel.update.mockImplementation(async (patch, { where, transaction }) => {
  if (failing !== undefined && where.productId === failing) throw new Error("write failed");
  const row = transaction.rows.find(row => row.routineId === where.routineId && (where.id !== undefined ? row.id === where.id : row.productId === where.productId) && (missing === undefined || row.productId !== missing));
  if (!row) return [0, []];
  Object.assign(row, patch);
  return [1, [row]];
});
// Each case runs in a fresh process selected by the public test file.
const cases = {
  "custom row": async () => {
    reset();
    await service.saveRoutineNotes(1, [{ routineProductId: 12, amNote: "Edited custom", pmNote: "Night", pmStepOrder: 1 }]);
    assert.equal(state[2].amNote, "Edited custom");
    assert.equal(state[2].pmNote, "Night");
    assert.equal(state[2].pmStepOrder, 1);
    assert.equal(state[2].customName, "Balm");
    assert.deepEqual(state.slice(0, 2), initial.slice(0, 2));
    assert.equal(submissionModel.bulkCreate.mock.calls.length, 0);
  },
  // Happy path: persist several edits, then read back orders and untouched fields.
  preservation: async () => {
reset();
await service.saveRoutineNotes(1, [{ productId: 7, amNote: " New AM ", amStepOrder: 2 }, { productId: 8, pmNote: null, amStepOrder: 1, pmStepOrder: 2 }]);
const reloaded = await service.getRoutineProducts(1);
assert.equal(reloaded[0].amNote, "New AM");
assert.equal(reloaded[0].pmNote, "PM");
assert.equal(reloaded[1].amNote, "Wash");
assert.equal(reloaded[1].pmNote, null);
assert.deepEqual(reloaded.slice(0, 2).map(row => [row.amStepOrder, row.pmStepOrder]), [[2, 2], [1, 2]]);
assert.deepEqual(state.slice(2), initial.slice(2));
for (const fn of [itemModel.destroy, itemModel.bulkCreate, submissionModel.bulkCreate]) assert.equal(fn.mock.calls.length, 0);
  },
  // Duplicate IDs: merge distinct fields and let the last supplied value win.
  duplicates: async () => {
reset();
await service.saveRoutineNotes(1, [{ productId: 7, amNote: "First" }, { productId: "7", pmNote: "Night" }, { productId: 7, amNote: null, amStepOrder: null }]);
assert.equal(itemModel.update.mock.calls.length, 1);
assert.deepEqual([state[0].amNote, state[0].pmNote, state[0].amStepOrder, state[0].pmStepOrder], [null, "Night", null, 2]);
  },
};

// Bad-input paths: reject the whole batch before the valid first edit can write.
const invalidEntries = {
  "foreign row": { routineProductId: 13, amNote: "foreign" },
  "ambiguous target": { productId: 7, routineProductId: 12, amNote: "ambiguous" },
  "alias target": { routineProductId: 11, amNote: "duplicate" },
  "null entry": null,
  "invalid product ID": { productId: 0, amNote: "x" },
  "no editable fields": { productId: 7 },
  "non-string note": { productId: 7, amNote: 123 },
  "oversized note": { productId: 7, amNote: "x".repeat(200) + " " },
  "negative order": { productId: 7, pmStepOrder: -1 },
  "fractional order": { productId: 7, amStepOrder: 1.5 },
  "foreign-routine product": { productId: 9, amNote: "foreign" },
  "missing product": { productId: 999, amNote: "missing" },
};
const invalidBatches = {
  "missing updates": undefined,
  "non-array updates": {},
  "empty updates": [],
  "too many updates": Array(21).fill({ productId: 7, amNote: "x" }),
};
for (const [name, entry] of Object.entries(invalidEntries)) {
  invalidBatches[name] = [{ productId: 8, amNote: "Must not save" }, entry];
}
for (const [name, updates] of Object.entries(invalidBatches)) {
  cases[name] = async () => {
    reset();
    await assert.rejects(() => service.saveRoutineNotes(1, updates));
    assert.deepEqual(state, initial);
    assert.equal(itemModel.update.mock.calls.length, 0);
  };
}

// Failure paths: a later missing row or database error must undo earlier edits.
for (const failure of ["missing", "database"]) {
  cases[failure] = async () => {
    reset();
    if (failure === "missing") missing = 8; else failing = 8;
    await assert.rejects(() => service.saveRoutineNotes(1, [{ productId: 7, amNote: "Must roll back" }, { productId: 8, pmNote: "Later" }]));
    assert.deepEqual(state, initial);
    assert.equal(committed, 0);
    assert.equal(rolledBack, 1);
  };
}

// Authorization paths: the real controller rejects requests before any write.
for (const [name, user, expected] of [["anonymous", undefined, 401], ["non-owner", { id: "stranger", role: "user" }, 403]]) {
  cases[name] = async () => {
    reset();
    routineModel.findByPk.mockResolvedValue({ id: 1, userId: "owner" });
    let status;
    const response = { status(code) { status = code; return this; }, json() {} };
    await new RoutineController().saveRoutineNotes({ params: { id: "1" }, user, body: { updates: [{ productId: 7, amNote: "Unauthorized" }] } }, response);
    assert.equal(status, expected);
    assert.equal(itemModel.update.mock.calls.length, 0);
    assert.deepEqual(state, initial);
  };
}

const selected = cases[process.argv[2]];
assert.ok(selected, `Unknown notes test case: ${process.argv[2]}`);
await selected();
