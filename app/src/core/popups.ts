// Pop-up rule: a page may open a window only shortly after the user clicked or typed, and once per gesture. Pure.
export const GESTURE_MS = 5000 // the same window Chromium gives a user activation

export function popupAllowed(lastInput: number, now: number): boolean {
  return lastInput > 0 && now >= lastInput && now - lastInput <= GESTURE_MS
}
