/** Runs `fn` at once, then at most once per `ms` while calls keep coming. A call during the pause is made up at its end. */
export function throttle(fn: () => void, ms: number): { (): void; cancel(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined
  let again = false
  const run = (): void => {
    timer = setTimeout(() => {
      timer = undefined
      if (again) { again = false; run() }
    }, ms)
    fn()
  }
  const call = (): void => { if (timer === undefined) run(); else again = true }
  return Object.assign(call, { cancel: (): void => { clearTimeout(timer); timer = undefined; again = false } })
}
