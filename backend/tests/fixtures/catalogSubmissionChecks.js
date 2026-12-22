import assert from "node:assert/strict";
import { mock } from "bun:test";
import { Op } from "sequelize";
const row = (id, brand, name, status) => ({ id, trackingId: `tracking-${id}`, brand, name, category: "serum", status, createdAt: new Date("2026-12-11") });
let state = [row(1, "Brand", "Balm", "pending"), row(2, "Other", "Serum", "dismissed"), row(3, " brand ", "BALM", "pending")];
let failWrite = false;
const database = {
  query: async (sql, { transaction }) => { assert.ok(sql.includes("pg_advisory_xact_lock")); assert.ok(transaction); },
  transaction: async callback => {
    const tx = { rows: structuredClone(state) };
    const result = await callback(tx);
    state = tx.rows;
    return result;
  },
};
const model = {
  findAll: async ({ transaction } = {}) => transaction ? transaction.rows : structuredClone(state),
  update: async (patch, { where, transaction }) => {
    if (failWrite) throw Error("write failure");
    transaction.rows.filter(row => where.id[Op.in].includes(row.id)).forEach(row => Object.assign(row, patch));
  },
  bulkCreate: async (rows, { transaction }) => transaction.rows.push(...rows.map((value, i) => ({...row(4 + i, value.brand, value.name, value.status), ...value}))),
};
mock.module("../../src/db", () => ({ default: database }));
mock.module("../../src/models/CatalogSubmission", () => ({ default: model }));
const { CatalogSubmissionRepository } = await import("../../src/repositories/CatalogSubmissionRepository");
const repo = new CatalogSubmissionRepository();
await assert.rejects(() => repo.exportSelected([1, 2]));
await assert.rejects(() => repo.exportSelected([1, 999]));
assert.deepEqual(await repo.exportSelected([3, 1]), [{ trackingId: "tracking-1", brand: "Brand", name: "Balm" }]);
assert.equal(state[0].status, "pending"); // Downloads leave pipeline status unchanged.
await repo.setStatus([3], "completed");
assert.equal(state[0].status, "completed");
assert.equal(state[2].status, "completed");
assert.equal(state[1].status, "dismissed");
await database.transaction(transaction => repo.createForCustomItems([{id: 44, productId: null, customBrand: "BRAND", customName: " Balm ", category: "serum"}], transaction));
assert.equal(state[3].status, "completed");
assert.equal((await repo.list("completed", 1, 0)).submissions[0].submissionCount, 3);
failWrite = true;
await assert.rejects(() => repo.setStatus([1], "pending"));
assert.equal(state[0].status, "completed");
assert.equal(state.length, 4);
assert.equal(state[0].trackingId, "tracking-1");
