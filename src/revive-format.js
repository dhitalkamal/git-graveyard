// plain ascii text for a revive result; 7.2 and later add the next commands
export function formatRevive(r) {
  return `[raised] ${r.id} ${r.kind} on branch ${r.branch}\ntarget: ${r.target.slice(0, 7)}\n`;
}
