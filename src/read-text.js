// Turns the bytes of a file or pipe into text. Windows PowerShell saves UTF-16;
// read as UTF-8, every rule would miss everything in it without a word.

export function readText(bytes, name = 'This input') {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.toString('utf16le', 2);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const even = bytes.subarray(2, bytes.length - (bytes.length % 2));
    return Buffer.from(even).swap16().toString('utf16le');
  }
  // UTF-16 without its marker, or not text at all. Guessing could leak.
  if (bytes.includes(0)) throw new Error(`${name} is not plain text, so nothing was checked or hidden. Save it as UTF-8 and try again.`);
  return bytes.toString('utf8');
}
