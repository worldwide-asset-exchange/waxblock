import config from "../config";
import { translate, numberFormatter, numberLocale } from "../i18n";

const numberFormat = (number) => {
  number = Number(number).toLocaleString(numberLocale);

  return number;
};

const tokenFormat = (token: string | number, precision?: number) => {
  precision =
    typeof precision === "undefined" ? config.token_precision : precision;

  const normalizedToken =
    token === null || typeof token === "undefined" || token === "" ? 0 : token;

  token = Number(parseFloat(normalizedToken.toString()));
  token = Number.isNaN(token) ? 0 : token;
  token = token.toFixed(precision);

  token = Number(token).toLocaleString(numberLocale, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

  return token;
};

const tokenInputFormat = (
  token,
  precision: number | string = config.token_precision,
) => {
  precision = Number(precision);

  const normalizedToken =
    token === null || typeof token === "undefined" || token === "" ? 0 : token;

  token = Number(parseFloat(normalizedToken));
  token = Number.isNaN(token) ? 0 : token;
  token = token.toFixed(precision);

  token = Number(token).toLocaleString("en-US", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
  token = token.replace(/,/g, "");

  return token;
};

const currencyFormat = (value: number, precision: number = 2) => {
  precision = typeof precision === "undefined" ? 2 : precision;

  value = Number(value);
  const fixedValue = value.toFixed(precision);

  return Number(fixedValue).toLocaleString(numberLocale, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
};

const bytesFormat = (bytes, precision) => {
  if (bytes < 0) return translate("common.unlimitedBytes");

  if (isNaN(parseFloat(bytes)) || !isFinite(bytes)) return "-";
  if (typeof precision === "undefined") precision = 1;
  const units = [translate("common.bytes"), "KB", "MB", "GB", "TB", "PB"];
  let number = Math.floor(Math.log(bytes) / Math.log(1024));
  if (String(number).toLowerCase() === "-infinity") {
    number = 0;
  }
  return (
    currencyFormat(bytes / Math.pow(1024, Math.floor(number)), precision) +
    " " +
    units[number]
  );
};

const microsecondsFormat = (microseconds: number, precision: number = 0) => {
  if (microseconds < 0) return "∞ ms";

  const hours = Number(
    (microseconds / (60 * 60 * 1000 * 1000)).toFixed(precision),
  );
  const minutes = Number(
    (microseconds / (60 * 1000 * 1000)).toFixed(precision),
  );
  const seconds = Number((microseconds / (1000 * 1000)).toFixed(precision));
  const milliseconds = Number((microseconds / 1000).toFixed(precision));

  if (hours >= 1) return numberFormat(hours) + " h";
  if (minutes >= 1) return numberFormat(minutes) + " m";
  if (seconds >= 1) return numberFormat(seconds) + " s";
  return numberFormat(milliseconds) + " ms";
};

const compact = numberFormatter({
  notation: "compact",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const shortNumberFormat = (value: number) => compact.format(value);

export {
  numberFormat,
  tokenFormat,
  tokenInputFormat,
  currencyFormat,
  bytesFormat,
  microsecondsFormat,
  shortNumberFormat,
};
