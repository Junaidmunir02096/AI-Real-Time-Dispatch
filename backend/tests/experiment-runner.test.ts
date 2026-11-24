import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScenarios, runFullExperiment } from '../src/simulation/experiment-runner.js'

test('experiment runner generates all 8 canonical FYP scenarios', () => {
  const scenarios = buildScenarios()
  assert.equal(scenarios.length, 8)

  const scenarioNames = scenarios.map((s) => s.name)
  assert.ok(scenarioNames.some((n) => n.includes('Low Demand')))
  assert.ok(scenarioNames.some((n) => n.includes('High Demand')))
  assert.ok(scenarioNames.some((n) => n.includes('Limited Drivers')))
  assert.ok(scenarioNames.some((n) => n.includes('Uneven Availability')))
  assert.ok(scenarioNames.some((n) => n.includes('Deadline Pressure')))
  assert.ok(scenarioNames.some((n) => n.includes('Driver Offline')))
  assert.ok(scenarioNames.some((n) => n.includes('Delayed Pickup')))
  assert.ok(scenarioNames.some((n) => n.includes('Reassignment Conflict')))
})

test('experiment runner evaluates policies without hard constraint violations', () => {
  const { results, aggregates } = runFullExperiment()

  // 8 scenarios * 3 policies = 24 scenario runs
  assert.equal(results.length, 24)

  // Zero constraint violations across all runs
  for (const r of results) {
    assert.equal(r.constraintViolations, 0, `Constraint violation in ${r.scenarioName} (${r.policyName})`)
  }

  // Workload-aware policy must have lower or equal workload imbalance compared to Nearest
  const nearest = aggregates['Nearest Eligible']
  const workloadAware = aggregates['Workload-Aware Guarded']
  assert.ok(nearest)
  assert.ok(workloadAware)
  assert.ok(workloadAware.workloadStdDev < nearest.workloadStdDev, 'Workload-aware must balance fleet load better than Nearest baseline')
  assert.ok(workloadAware.onTimeRate >= nearest.onTimeRate, 'Workload-aware policy must maintain equal or higher on-time delivery rate')
  assert.ok(workloadAware.meanDelay <= nearest.meanDelay, 'Workload-aware policy must maintain equal or lower mean delivery delay')

  // Check lifecycle properties on results
  for (const r of results) {
    assert.ok(r.deliveredOrders > 0, 'Scenario should deliver assigned orders')
    assert.ok(r.lifecycleOrders.length > 0, 'Scenario should return lifecycle orders')
    for (const order of r.lifecycleOrders) {
      if (order.status === 'delivered') {
        assert.ok(order.startedAtMin !== undefined && order.startedAtMin >= 0)
        assert.ok(order.deliveredAtMin !== undefined && order.deliveredAtMin >= order.startedAtMin)
        assert.equal(order.waypoints.length, 4, 'Each delivered order should trace 4 waypoints')
      }
    }
  }
})
