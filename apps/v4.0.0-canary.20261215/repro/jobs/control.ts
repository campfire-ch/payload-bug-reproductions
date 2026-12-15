// Test-controlled state shared by the tasks and int.spec.ts.
// step1 signals `step1Started`, then waits for `releaseStep1`, so the test can write to the job
// document while the worker is still inside step1.
type Deferred = { promise: Promise<void>; resolve: () => void }

const deferred = (): Deferred => {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

export const control = {
  releaseStep1: deferred(),
  step1Started: deferred(),
  step2Count: 0,
}

export const resetControl = () => {
  control.releaseStep1 = deferred()
  control.step1Started = deferred()
  control.step2Count = 0
}
