import { getUnixTime } from "date-fns";

export const calculatedVoteWeight = () => {
  const timestamp_epoch = 946684800;
  const dates_number = getUnixTime(Date.now()) - timestamp_epoch;
  const weight_number = Math.floor(dates_number / (86400 * 7)) / 13;
  return Math.pow(2, weight_number);
};
