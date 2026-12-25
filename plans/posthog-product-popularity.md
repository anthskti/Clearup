# Product popularity from PostHog

Finish the current PostHog batches, then focus on catalog data. Batch 5.5 is the local `product_viewed` event with a catalog `product_id`. The database rollup and in-app ranking are follow-up work after the data milestone.

1. **Verify batch 5.5.** Open two catalog products locally and confirm PostHog records their distinct IDs. Check that a missing product emits nothing and that rerenders or query-only changes do not emit extra views. Keep production collection gated on the existing rollout decision.
2. **Inspect real traffic after rollout.** Start with top viewed products in PostHog. Consider adding catalog IDs to `product_added` and merchant clicks in a later pass so we can compare attention with stronger signals. Keep ratings out of the first ranking while the starring system is unresolved.
3. **Sync daily totals if Clearup needs an in-app list.** Add a numbered migration and a model/repository keyed by internal product ID and UTC date. Use a scheduled backend job and a server-only PostHog read credential to fetch grouped view and distinct viewer totals. Recompute the last three completed UTC days and upsert replacement totals in a transaction. Skip unknown catalog IDs and preserve existing totals when the fetch or validation fails.
4. **Serve the ranking.** Start with a cached list ranked by views over the last 14 complete days. Add an endpoint through the existing route/controller/service/repository layers only when a frontend surface needs it. Browse traffic continues to go from the browser to PostHog, and the scheduled job handles database writes. Daily distinct counts cannot be summed into a distinct count across the whole window.

Verify that rerunning the job preserves totals, late events update the expected day, failed syncs preserve the last successful totals, and the list resolves to existing catalog products. Decide refresh cadence and how to recover from a longer outage before scheduling the job.
