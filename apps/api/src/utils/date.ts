import { utc } from "@date-fns/utc";
import { format, isValid, parseISO } from "date-fns";

export const formatUtcSecond = (timestamp: string | Date) => {
  const date =
    typeof timestamp === "string"
      ? parseISO(timestamp, { in: utc })
      : timestamp;
  return isValid(date)
    ? format(date, "yyyy-MM-dd'T'HH:mm:ss", { in: utc })
    : "Invalid date";
};
