// Native recovery bridge. Only fixed operations on the bundled engine; no renderer paths/commands.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

function createUsbRecovery({ root, userData, documents, executable, worker, platform = process.platform }) {
  let job = null, validator;
  const activeFile = path.join(userData, 'usb-recovery', 'active.json');
  try { job = JSON.parse(fs.readFileSync(activeFile, 'utf8')); } catch {}
  // A job loaded from a PREVIOUS app run is not our live child — its worker died with that process.
  // If its result is already terminal, keep it; otherwise it was abandoned (crash / kill / power loss),
  // so mark it finished. Without this a stale job wedges status() at 'starting' forever and blocks
  // every later recovery and app quit.
  if (job && !job.finished) {
    let st; try { st = JSON.parse(fs.readFileSync(job.result, 'utf8')).state; } catch {}
    if (!['done', 'error'].includes(st)) {
      try { fs.writeFileSync(job.result, JSON.stringify({ state: 'error', message: 'The previous USB recovery did not finish (the app restarted). Your backup is preserved — start recovery again.' })); } catch {}
    }
    job.finished = true;
    try { fs.writeFileSync(activeFile, JSON.stringify(job)); } catch {}
  }
  async function validate(bytes, expected) {
    if (!validator) {
      const pkg = fs.readFileSync(path.join(root, 'emulator', 'fm1pkg.js'), 'utf8');
      const pkgUrl = 'data:text/javascript;base64,' + Buffer.from(pkg).toString('base64');
      const core = fs.readFileSync(path.join(root, 'emulator', 'flash-core.js'), 'utf8').replace('"./fm1pkg.js"', JSON.stringify(pkgUrl));
      validator = import('data:text/javascript;base64,' + Buffer.from(core).toString('base64'));
    }
    // expected = { sha256, product } from the catalog pin; validatePackage throws on any mismatch,
    // so a substituted-but-structurally-valid package cannot be flashed through the native path.
    return (await validator).validatePackage(bytes, expected || {});
  }
  function status() {
    if (!job) return { state: 'idle' };
    try {
      const result = JSON.parse(fs.readFileSync(job.result, 'utf8'));
      if (['done', 'error'].includes(result.state)) job.finished = true;
      return { state: result.state, message: result.message, product: job.product, backup: result.backup || null };
    } catch {
      // Result file unreadable. A job already known finished must NOT report 'starting' forever — that
      // wedges status() and blocks app quit. Treat its lost result as a terminated recovery instead.
      if (job.finished) return { state: 'error', message: 'The USB recovery finished but its result file was not found. Your backup is preserved.', product: job.product };
      return { state: 'starting', message: 'Waiting for USB recovery / administrator access…', product: job.product };
    }
  }
  async function launch(payload) {
    if (platform !== 'win32') throw new Error('Native USB recovery is currently available on Windows.');
    if (job && !job.finished) throw new Error('A USB recovery is already running.');
    if (!(payload?.bytes instanceof Uint8Array) || payload.bytes.length > 4 * 1024 * 1024) throw new Error('Invalid firmware package.');
    const checked = await validate(payload.bytes, payload.expected);
    if (checked.product === 'FM-1_961') throw new Error('MASIF is blocked on Windows because its USB driver does not enumerate MIDI.');
    if (!fs.existsSync(executable) || !fs.existsSync(worker)) throw new Error('The bundled USB recovery engine is missing. Reinstall this app.');
    const id = crypto.randomUUID();
    const dir = path.join(userData, 'usb-recovery', id);
    const backupDir = path.join(documents, 'FM-1 Emulator', 'Backups', id);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'firmware.fwsc'), request = path.join(dir, 'request.json'), result = path.join(dir, 'result.json');
    fs.writeFileSync(file, payload.bytes, { flag: 'wx' });
    // The engine path goes on the command line (trusted), NOT in request.json (user-writable), so
    // editing that file before the elevation prompt cannot redirect the admin process at another exe.
    fs.writeFileSync(request, JSON.stringify({ file, backupDir, result, sha256: checked.sha256, product: checked.product }));
    job = { result, product: checked.product, finished: false };
    const startedJob = job;
    fs.writeFileSync(activeFile, JSON.stringify(job));
    // The worker elevates only itself. Firmware bytes remain in this computer's private staging area.
    // sha256 + product go on the command line (trusted) so the elevated worker verifies the staged
    // firmware against these, not against the user-writable request.json.
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', worker, '-Request', request, '-Executable', executable, '-Sha256', checked.sha256, '-Product', checked.product], { windowsHide: true, stdio: 'ignore' });
    child.on('error', (e) => { startedJob.finished = true; fs.writeFileSync(result, JSON.stringify({ state: 'error', message: e.message })); });
    child.on('exit', () => {
      let state;
      try { state = JSON.parse(fs.readFileSync(result, 'utf8')).state; } catch {}
      startedJob.finished = true;
      if (!['done', 'error'].includes(state)) {
        fs.writeFileSync(result, JSON.stringify({ state: 'error', message: 'The USB recovery worker stopped unexpectedly. Keep the FM-1 connected and check the saved recovery log.' }));
      }
    });
    child.unref();
    return { state: 'starting', product: checked.product };
  }
  let launching = false;
  async function start(payload) {
    if (launching) throw new Error('A USB recovery is already starting.');
    launching = true;
    try { return await launch(payload); } finally { launching = false; }
  }
  return { start, status, validate };
}
module.exports = { createUsbRecovery };
