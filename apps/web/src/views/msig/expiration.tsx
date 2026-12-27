import { useTranslation } from "../../app/i18n";
import { diffSeconds, formatTimestamp } from "../../app/utilities/date";

export default function Expiration({ date }: { date: Date }) {
  const { t } = useTranslation();
  return (
    <>
      <time dateTime={date.toISOString()}>
        {formatTimestamp(date, "PPpp 'UTC'", true)}
      </time>
      {diffSeconds(date) >= 0 && (
        <span className="chain-failure"> {t("transaction.expired")}</span>
      )}
    </>
  );
}
