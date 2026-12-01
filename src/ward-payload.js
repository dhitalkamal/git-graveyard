const SHELLS = new Set(['shell', 'execute_bash', 'bash', 'run_command']);

// text: what a hook got on stdin. Returns { command, cwd } for a shell call before it runs, else null
export function parsePayload(text) {
  let p;
  try {
    p = JSON.parse(text);
  } catch {
    return null;
  }
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  if (String(p.hook_event_name).toLowerCase() !== 'pretooluse') return null;
  if (!SHELLS.has(String(p.tool_name).toLowerCase())) return null;
  const command = p.tool_input?.command;
  if (typeof command !== 'string') return null;
  return { command, cwd: typeof p.cwd === 'string' && p.cwd ? p.cwd : null };
}
