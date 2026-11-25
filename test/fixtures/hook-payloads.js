export const shell = (command, cwd = process.cwd()) => ({
  hook_event_name: 'preToolUse',
  tool_name: 'shell',
  tool_input: { command },
  cwd,
});

export const write = (path, content, cwd = process.cwd()) => ({
  hook_event_name: 'preToolUse',
  tool_name: 'write',
  tool_input: { command: 'create', path, content },
  cwd,
});

export const replace = (path, newStr, cwd = process.cwd()) => ({
  hook_event_name: 'preToolUse',
  tool_name: 'write',
  tool_input: { command: 'strReplace', path, oldStr: 'node_modules', newStr },
  cwd,
});

export const written = (path, cwd = process.cwd()) => ({
  hook_event_name: 'postToolUse',
  tool_name: 'write',
  tool_input: { command: 'create', path, content: 'x' },
  cwd,
});

export const stop = (cwd = process.cwd()) => ({
  hook_event_name: 'stop',
  cwd,
  assistant_response: 'done',
});

export const claudeBash = (command, cwd = process.cwd()) => ({
  session_id: 'test',
  hook_event_name: 'PreToolUse',
  tool_name: 'Bash',
  tool_input: { command },
  cwd,
});
