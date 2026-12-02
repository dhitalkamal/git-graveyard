import { execFile } from 'node:child_process';

export function openerCommand(platform, url) {
  if (platform === 'darwin') return ['open', [url]];
  if (platform === 'win32') return ['rundll32', ['url.dll,FileProtocolHandler', url]];
  return ['xdg-open', [url]];
}

export function openUrl(url, platform = process.platform) {
  const [cmd, args] = openerCommand(platform, url);
  return new Promise((resolve, reject) => {
    execFile(cmd, args, (e) => (e ? reject(e) : resolve()));
  });
}
