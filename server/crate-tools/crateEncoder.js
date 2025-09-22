const iconv = require('iconv-lite');
const path = require('path');

// 🔤 Encode a UTF-16BE string with null terminator
function encodeUnicode(str) {
  return Buffer.concat([iconv.encode(str, 'utf16-be'), Buffer.from([0x00, 0x00])]);
}

// 🔢 Encode unsigned 32-bit big-endian integer
function encodeUnsigned(num) {
  const buf = Buffer.alloc(4);
  buf.writeUInt32BE(num, 0);
  return buf;
}

// 📦 Encode a block: 4-char ASCII tag + 4-byte BE length + data
function encodeBlock(tag, data) {
  if (tag.length !== 4) throw new Error(`Tag must be exactly 4 characters: "${tag}"`);
  const tagBuf = Buffer.from(tag, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  return Buffer.concat([tagBuf, lenBuf, data]);
}

// 🧱 Recursive encoder for structured blocks (used for ovct, osrt, otrk, etc.)
function encodeStruct(pairs) {
  const parts = [];
  for (const [tag, value] of pairs) {
    let data;
    if (Array.isArray(value)) {
      data = encodeStruct(value);
    } else if (typeof value === 'string') {
      data = encodeUnicode(value);
    } else if (typeof value === 'number') {
      data = encodeUnsigned(value);
    } else if (Buffer.isBuffer(value)) {
      data = value;
    } else {
      throw new Error(`Unsupported type for tag ${tag}: ${typeof value}`);
    }
    parts.push(encodeBlock(tag, data));
  }
  return Buffer.concat(parts);
}

// 🧠 Builds a complete .crate file Buffer
function buildCrate(tracks) {
  const blocks = [];

  // 1️⃣ Version block
  blocks.push(encodeBlock('vrsn', encodeUnicode('1.0/Serato ScratchLive Crate')));

  // 2️⃣ Static "osrt" block with empty bpm info (used by Serato)
  blocks.push(encodeBlock('osrt', encodeStruct([
    ['tvcn', 'bpm'],
    ['brev', Buffer.from([0])]
  ])));

  // 3️⃣ Unique metadata values as top-level ovct blocks (from first track only)
  const first = tracks[0] || {};
  const metaKeys = ['song', 'artist', 'bpm', 'length', 'comment', 'key', 'playCount', 'album', 'genre'];

  for (const key of metaKeys) {
    let val = first[key];

    // Normalize value
    if (typeof val === 'undefined' || val === null) {
      val = '';
    } else if (typeof val === 'object') {
      val = val.toString(); // fallback if object sneaks through
    }

    const tag = typeof val === 'number' ? 'tvct' : 'tvcw';
    const encoded = encodeStruct([
      ['tvcn', key],
      [tag, val],
    ]);
    blocks.push(encodeBlock('ovct', encoded));
  }

  // 4️⃣ Add track entries as "otrk" blocks with nested "ptrk"
  for (const track of tracks) {
    const relativePath = track.path.replace(/^[A-Z]:[\\/]+/i, '').replace(/\\/g, '/');
    const ptrkBlock = encodeBlock('ptrk', encodeUnicode(relativePath));
    const otrkStruct = encodeStruct([['ptrk', relativePath]]);
    blocks.push(encodeBlock('otrk', otrkStruct));
  }

  // 5️⃣ Join everything into final crate buffer
  return Buffer.concat(blocks);
}

module.exports = { buildCrate };
