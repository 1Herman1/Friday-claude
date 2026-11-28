/** Pure decision only. Native visibility still requires a browser transition. */
export function lifecycleAction(destroyed: boolean, hidden: boolean, offscreen: boolean, grabbed: boolean): 'none' | 'cancel' | 'freeze' {
  if (destroyed || (!hidden && !offscreen)) return 'none';
  return grabbed ? 'cancel' : 'freeze';
}
