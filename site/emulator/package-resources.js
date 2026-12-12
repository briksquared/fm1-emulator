// Melodee's updater installs UFW type 101 (res.bin) at 0xCB000..0xDFFFF.
// The core boots the app image directly, so reproduce that resource install in
// virtual flash before the first render. Never used by the hardware uploader.
// Format: keremimo/melodee firmware/loader/ldr_core.c and tools/fm1pkg_make.py.
const BASE = 0xcb000, LIMIT = 0xe0000;
const u16 = (b, i) => b[i] | b[i + 1] << 8;
const u32 = (b, i) => (b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0;
function unmask(b) {
  let key = 0xffff;
  for (let i = 0; i < b.length; i++) {
    b[i] ^= key & 255;
    key = ((key << 1) ^ (key & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
}
function crc16(b) {
  let crc = 0;
  for (const v of b) {
    crc ^= v << 8;
    for (let n = 0; n < 8; n++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc;
}
function crc32(b) {
  let crc = 0xffffffff;
  for (const v of b) {
    crc ^= v;
    for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
export function packageResources(bytes) {
  const file = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (file.length < 960) return null;
  let identity = '';
  for (let i = 0; i < 20; i++) if (file[i * 48 + 47] !== 0x7d) identity += String.fromCharCode((file[i * 48 + 47] - i - 1) & 255);
  // Melodee's factory-resource (res.bin / UFW type 101) install is FM-1-specific. Only FM-1
  // packages are scanned for it; SMK-37 (and anything else) report no factory resources rather
  // than risk a false-positive type-101 match in a package that never carried one.
  if (!/^FM-1_\d+$/.test(identity)) return null;
  const stream = new Uint8Array(file.length - 20);
  for (let i = 0; i < 20; i++) stream.set(file.subarray(i * 48, i * 48 + 47), i * 47);
  stream.set(file.subarray(960), 940);
  const header = stream.slice(0, 64); unmask(header);
  if (crc16(header.subarray(2)) !== u16(header, 0)) return null; // core handles invalid packages
  const count = u16(header, 8);
  for (let k = 0; k < count && 64 + (k + 1) * 80 <= 940; k++) {
    const entry = stream.slice(64 + k * 80, 144 + k * 80); unmask(entry);
    if (u16(entry, 0) !== 101) continue;
    const offset = u32(entry, 8), size = u32(entry, 12);
    // UFW entry type 101 is reused for more than Melodee's factory res.bin: a type-101 entry is
    // only a Melodee factory resource when its data starts with the "MRS1" magic. Others (e.g.
    // the "RES1" resource some packages carry) are not ours — skip them rather than misread the
    // bytes as factory sounds and throw. Only a genuine MRS1 block with bad bounds/CRC is corrupt.
    if (offset + 4 > stream.length || u32(stream, offset) !== 0x3153524d) continue;
    if (!size || size % 4096 || size > LIMIT - BASE || offset + size > stream.length) throw new Error('invalid factory resource bounds');
    const data = stream.slice(offset, offset + size), length = u32(data, 4);
    if (length > size - 32 ||
        crc32(data.subarray(0, 28)) !== u32(data, 28) || crc32(data.subarray(32, 32 + length)) !== u32(data, 8)) {
      throw new Error('factory resource checksum mismatch');
    }
    return { at: BASE, data };
  }
  return null;
}
export function applyPackageResources(x, bytes) {
  const resource = packageResources(bytes);
  if (!resource) return 0;
  if (x.fm1_flash_len() < resource.at + resource.data.length) throw new Error('factory resources exceed virtual flash');
  // Also update the clean baseline: factory data is part of the install, not a
  // user edit. Saved user sectors are restored by the caller afterwards.
  for (const ptr of [x.fm1_flash(), x.fm1_flash_base()]) new Uint8Array(x.memory.buffer, ptr + resource.at, resource.data.length).set(resource.data);
  return resource.data.length;
}
