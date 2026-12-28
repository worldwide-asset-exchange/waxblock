const getPrecision = function (num: string | number) {
  const numStr = String(num);
  const splits = numStr.split(" ");
  const pds = splits[0].split(".");
  return pds[1] ? pds[1].length : 0;
};

export { getPrecision };
