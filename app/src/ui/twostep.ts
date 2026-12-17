// A button that asks once: the first click arms it (red, see .ghost[data-armed]), a second one within four seconds does it.
export function twoStep(btn: HTMLElement, ask: string, run: () => void): void {
  let timer: number | undefined
  const disarm = () => { clearTimeout(timer); if (btn.dataset.armed) { delete btn.dataset.armed; btn.innerHTML = btn.dataset.label! } }
  btn.addEventListener('click', () => {
    if (btn.dataset.armed) { disarm(); run(); return }
    btn.dataset.label = btn.innerHTML // innerHTML: an icon button gets its icon back
    btn.dataset.armed = '1'
    btn.textContent = ask
    timer = window.setTimeout(disarm, 4000)
  })
  btn.addEventListener('blur', disarm)
}
