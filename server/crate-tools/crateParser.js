const fs = require('fs');
const iconv = require('iconv-lite');

// Encode string as UTF-16BE with null terminator
function encodeUnicode(str) {
  return Buffer.concat([
    iconv.encode(str, 'utf16-be'),
    Buffer.from([0x00, 0x00]),
  ]);
}

// Encode unsigned 32-bit big-endian integer
function encodeUnsigned(num) {
  const buf = Buffer.alloc(4);
  buf.writeUInt32BE(num, 0);
  return buf;
}

// Encode a block: 4-char tag + 4-byte length + data
function encodeBlock(tag, data) {
  if (tag.length !== 4) {
    throw new Error(`Tag must be exactly 4 characters: "${tag}"`);
  }
  const tagBuf = Buffer.from(tag, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  return Buffer.concat([tagBuf, lenBuf, data]);
}

// Recursive struct encoder: input is array of [tag, value]
// - If value is an array, encode as nested struct
// - If value is a string, encode as UTF-16BE
// - If value is a number, encode as unsigned 32-bit
// - If value is a Buffer, pass directly
// - null/undefined are treated as empty strings
function encodeStruct(pairs) {
  const parts = [];

  for (const [tag, value] of pairs) {
    let data;

    if (Array.isArray(value)) {
      data = encodeStruct(value); // nested struct
    } else if (typeof value === 'string') {
      data = encodeUnicode(value);
    } else if (typeof value === 'number') {
      data = encodeUnsigned(value);
    } else if (Buffer.isBuffer(value)) {
      data = value;
    } else if (value === null || value === undefined) {
      data = encodeUnicode('');
    } else {
      throw new Error(`Unsupported type for tag ${tag}: ${typeof value}`);
    }

    parts.push(encodeBlock(tag, data));
  }

  return Buffer.concat(parts);
}

// Save crate file from a crate structure like:
// [
//   ['vrsn', '1.0/Serato ScratchLive Crate'],
//   ['ovct', [['tvcn', 'artist'], ['tvcw', 'Drake']]],
//   ['otrk', [['ptrk', 'Users/okan9/Desktop/Musik/file.mp3']]]
// ]
function saveCrate(path, structure) {
  const buffer = encodeStruct(structure);
  fs.writeFileSync(path, buffer);
}

module.exports = { encodeStruct, saveCrate };
