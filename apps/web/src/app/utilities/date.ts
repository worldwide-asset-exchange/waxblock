import { utc } from "@date-fns/utc";
import {
  format as formatDate,
  formatDistanceToNow,
  isValid,
  parseISO,
} from "date-fns";

import { dateLocale } from "../i18n";

const TIMEZONE_SUFFIX = /(?:Z|[+-]\d{2}:?\d{2})$/i;

const parseDate = (value: string | number | Date) => {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);

  return parseISO(TIMEZONE_SUFFIX.test(value) ? value : `${value}Z`);
};

const dateToISO = (dateString) => {
  if (!dateString) {
    return;
  }

  const date = parseDate(dateString);
  return isValid(date) ? date.toISOString() : undefined;
};

const localDateTimeToISO = (dateValue: string, timeValue: string) => {
  if (!dateValue) return null;

  const date = new Date(`${dateValue}T${timeValue || "00:00"}:00.000`);
  return isValid(date) ? date.toISOString() : null;
};

const formatTimestamp = (
  dateString: string | number | Date | null | undefined,
  pattern: string,
  datesInUtc = false,
) => {
  if (!dateString) return "";
  const date = parseDate(dateString);
  if (!isValid(date)) return "";

  return formatDate(date, pattern, {
    locale: dateLocale,
    in: datesInUtc ? utc : undefined,
  });
};

const fromNow = (dateString) => {
  const date = parseDate(dateString);
  return isValid(date)
    ? formatDistanceToNow(date, { locale: dateLocale, addSuffix: true })
    : "";
};

const unixSeconds = (dateString?: string | number | Date) => {
  if (dateString === undefined) return Math.floor(Date.now() / 1000);
  const date = parseDate(dateString);
  return Math.floor(date.getTime() / 1000);
};

const diffSeconds = (dateString: string | Date, base: Date = new Date()) => {
  const date = parseDate(dateString);
  return Math.floor((base.getTime() - date.getTime()) / 1000);
};

export {
  dateToISO,
  diffSeconds,
  fromNow,
  localDateTimeToISO,
  formatTimestamp,
  unixSeconds,
};
