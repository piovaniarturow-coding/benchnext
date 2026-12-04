# Planning engine

## Recovery objective

The current plan maximizes estimated recoverable batch value. The starting value is the sum of every device's residual salvage estimate. Selecting a refurbishment replaces that unit's residual value with estimated resale revenue less labor and assigned parts. The resulting value excludes acquisition costs and prior diagnostic spend. It is a planning estimate.

A repair must fill every required slot. A compatible verified stock or donor part can be used once. A part cannot be used on its own source device. A donor can supply multiple different parts, but giving up any of those parts makes that donor unavailable as a refurbished device in the same plan. Catalog quotes represent unlimited purchasable units at a fixed price. A group without verified inventory or a quote can make a repair infeasible.

The planner explores refurbishing and salvaging competing units, and assigns concrete parts within each branch. It prunes branches that cannot improve the best feasible plan. If the search reaches its work limit, it returns a verified-feasible result with an upper bound on what additional value could be found. **Best plan within this model** means the solver closed that gap under the inputs it was given.

## Choosing the next test

1. Build the feasible plan available from present evidence.
2. For each eligible unknown device or part, model making it available after a pass. Solve the batch again. A failed result does not add an executable option and uses the existing plan value.
3. Multiply the potential value upgrade by the pass probability. Subtract test minutes multiplied by the hourly labor rate divided by 60.
4. Consider a bounded set of two-test continuations in which the second test follows only after the first passes. This can uncover pairs, such as an untested device that can only be recovered with an untested donor part. The estimate assumes independent outcomes and charges for the second test with the probability of reaching it.
5. Rank profitable options by expected net gain per expected minute. The queue is advisory. Record one actual result and let the engine recalculate before proceeding.

The budget is cumulative per batch. A proposed two-test path must fit even when both tests run. The operator can still record work done outside the suggested queue or above the budget.

## Scope of the estimate

Each calculation evaluates up to 40 eligible single tests, initially selected by pass probability per minute if the candidate count exceeds that cap. The two-step search considers up to 12 candidates from that shortlist. The engine models a pass or failure with fixed costs and point estimates. It does not model shipping times, discounts, capped supplier inventory, correlated failures, demand variation, or adaptive policies of arbitrary depth. Compare realized outcomes against estimates before using the output as a purchasing policy.
