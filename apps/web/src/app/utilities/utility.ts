const hexToString = function (hex) {
  if (!hex.match(/^[0-9a-fA-F]+$/)) {
    //throw new Error('is not a hex string.');
    return hex;
  }
  if (hex.length % 2 !== 0) {
    hex = "0" + hex;
  }
  const bytes = [];
  for (let n = 0; n < hex.length; n += 2) {
    const code = parseInt(hex.substr(n, 2), 16);
    bytes.push(code);
  }
  return bytes;
};

const getPrecision = function (num: string | number) {
  const numStr = String(num);
  const splits = numStr.split(" ");
  const pds = splits[0].split(".");
  return pds[1] ? pds[1].length : 0;
};

export { hexToString, getPrecision };
