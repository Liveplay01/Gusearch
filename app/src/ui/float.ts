// The page is a view of its own above the shell. While a tooltip or a tab card reaches into it, the shell has to be on top.
const over = new Set<string>()
export function float(owner: string, el: Element | null): void {
  const was = over.size > 0
  const s = document.getElementById('stage')!.getBoundingClientRect()
  const r = el?.getBoundingClientRect()
  if (r && r.right > s.left && r.left < s.right && r.bottom > s.top && r.top < s.bottom) over.add(owner)
  else over.delete(owner)
  if (over.size > 0 !== was) void (window as unknown as { gus: { invoke: (c: string, up: boolean) => Promise<unknown> } }).gus.invoke('ui:float', !was)
}
