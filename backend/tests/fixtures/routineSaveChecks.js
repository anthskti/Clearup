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
const service = new RoutineService();
const custom = { customBrand: "Skin 1004", customName: "Cooling Balm", category: "moisturizer", customPrice: 19.95, customCurrency: "CAD" };
const input = (items) => ({ name: "My routine", userId: "user-1", items });
const reset = () => {
  for (const fn of [database.transaction, routineModel.create, itemModel.bulkCreate, itemModel.destroy, submissionModel.bulkCreate, categories]) fn.mockClear();
};

// Invalid requests must not create an empty routine or start a write transaction.
for (const data of [input([]), input(undefined), input([{ ...custom, customName: "" }]), input([{ productId: 99, category: "serum" }]), { ...input([custom]), name: " " }]) {
  reset();
  await assert.rejects(() => service.createRoutineWithProducts(data));
  assert.equal(routineModel.create.mock.calls.length, 0);
  assert.equal(database.transaction.mock.calls.length, 0);
}

reset();
const mixed = await service.createRoutineWithProducts(input([{ productId: 7, category: "other", amNote: "Keep my note" }, custom, custom]));
assert.deepEqual(categories.mock.calls[0][0], [7]);
assert.equal(mixed.products.length, 3);
assert.equal(mixed.products[0].category, "serum");
assert.equal(mixed.products[0].amNote, "Keep my note");
assert.equal(mixed.products[1].customName, "Cooling Balm");
assert.equal(mixed.products[1].productId, null);
assert.equal(mixed.products[1].customPrice, 19.95);
assert.equal(mixed.products[1].customCurrency, "CAD");
assert.equal("url" in submissionModel.bulkCreate.mock.calls[0][0][0], false);
assert.equal("customPrice" in submissionModel.bulkCreate.mock.calls[0][0][0], false);
assert.equal(submissionModel.bulkCreate.mock.calls[0][0].length, 2);
assert.deepEqual(submissionModel.bulkCreate.mock.calls[0][0].map((entry) => entry.sourceRoutineProductId), [11, 12]);
for (const fn of [routineModel.create, itemModel.bulkCreate, submissionModel.bulkCreate]) {
  assert.equal(fn.mock.calls[0][1].transaction, transaction);
}
assert.equal(itemModel.destroy.mock.calls.length, 0);

routineModel.findByPk.mockResolvedValueOnce({ id: 1, name: "My routine", userId: "user-1", routineProducts: mixed.products });
const reloaded = await service.getRoutineWithProducts("1");
assert.equal(reloaded.products[1].customName, "Cooling Balm");
assert.equal(reloaded.products[1].productId, null);
assert.equal(reloaded.products[1].product, undefined);

reset();
await service.createRoutineWithProducts(input([custom]));
assert.equal(categories.mock.calls.length, 0);
assert.equal(submissionModel.bulkCreate.mock.calls.length, 1);

reset();
await service.createRoutineWithProducts(input([{ productId: 7, category: "serum" }]));
assert.equal(submissionModel.bulkCreate.mock.calls.length, 0);

// Propagate write failures out of the shared managed transaction so Sequelize rolls it back.
for (const failingModel of [itemModel, submissionModel]) {
  reset();
  failingModel.bulkCreate.mockRejectedValueOnce(new Error("write failed"));
  await assert.rejects(() => service.createRoutineWithProducts(input([custom])), /write failed/);
  assert.equal(database.transaction.mock.calls.length, 1);
}

// Notes-only PATCH never replaces items or creates another review submission.
reset();
itemModel.findAll.mockResolvedValueOnce([{ id: 10, routineId: 1, productId: 7 }]);
await service.saveRoutineNotes(1, [{ productId: 7, amNote: "Updated note" }]);
assert.equal(itemModel.destroy.mock.calls.length, 0);
assert.equal(submissionModel.bulkCreate.mock.calls.length, 0);
assert.equal(itemModel.update.mock.calls[0][0].amNote, "Updated note");

// The legacy replace operation must not discard custom items or create unqueued ones.
reset();
itemModel.findAll.mockResolvedValueOnce([{ id: 10, routineId: 1, productId: null }]);
await assert.rejects(() => service.upsertRoutineProducts(1, [], { confirmClear: true }), /containing custom items/);
await assert.rejects(() => service.upsertRoutineProducts(1, [custom]), /creating a routine/);
assert.equal(itemModel.destroy.mock.calls.length, 0);
