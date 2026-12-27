import { addHours } from "date-fns";
import { use, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";

import { WalletContext } from "../../../../app/contexts/wallet-context";
import { useTranslation } from "../../../../app/i18n";
import {
  formatTimestamp,
  unixSeconds,
  fromNow,
} from "../../../../app/utilities/date";

const Refund = () => {
  const { t } = useTranslation();

  const wallet = use(WalletContext);
  const { session, walletAccount } = wallet;
  const { account } = walletAccount;
  const [timer, setTimer] = useState<number>();

  useEffect(() => {
    const intervalId = setInterval(() => {
      setTimer(unixSeconds());
    }, 1000);
    // clear interval on re-render to avoid memory leaks
    return () => clearInterval(intervalId);
  }, []);

  const refundEnabled = useMemo(() => {
    if (!account?.refund_request) return false;
    return (
      (timer ?? unixSeconds()) >=
      unixSeconds(
        addHours(new Date(`${account.refund_request.request_time}Z`), 72),
      )
    );
  }, [account, timer]);

  const handleClick = async () => {
    wallet.submitTransaction({
      type: "refund",
      actions: [
        {
          account: "eosio",
          name: "refund",
          data: {
            owner: session ? session.actor.toString() : null,
          },
        },
      ],
    });
  };

  return (
    <>
      <Helmet>
        <title>{t("resources.refundWalletWaxExplorer")}</title>
      </Helmet>

      {session && account ? (
        <>
          {account.refund_request ? (
            <>
              <table>
                <tbody>
                  <tr>
                    <td>{t("resources.refundRequest")}</td>
                    <td>
                      {formatTimestamp(
                        account.refund_request.request_time,
                        "MMM dd yyyy, HH:mm:ss",
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td>{t("resources.cpuAmount")}</td>
                    <td>{account.refund_request.cpu_amount}</td>
                  </tr>
                  <tr>
                    <td>{t("resources.netAmount")}</td>
                    <td>{account.refund_request.net_amount}</td>
                  </tr>
                  <tr>
                    <td>{t("resources.expectedRefund")}</td>
                    <td>
                      {formatTimestamp(
                        addHours(
                          new Date(`${account.refund_request.request_time}Z`),
                          72,
                        ).toISOString(),
                        "MMM dd yyyy, HH:mm:ss",
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td>{t("resources.timeLeft")}</td>
                    <td>
                      {refundEnabled
                        ? t("resources.refundAvailable")
                        : fromNow(
                            addHours(
                              new Date(
                                `${account.refund_request.request_time}Z`,
                              ),
                              72,
                            ),
                          )}
                    </td>
                  </tr>
                </tbody>
              </table>
              <input
                type="button"
                value={t("resources.refund")}
                style={{
                  background: refundEnabled ? "#7D70F6" : "#404047",
                }}
                onClick={() => {
                  if (!refundEnabled) return;

                  handleClick();
                }}
              />
            </>
          ) : (
            <p>
              {t("resources.noOutstandingRefundRequestFor")}{" "}
              {session ? session.actor.toString() : ""}
            </p>
          )}
        </>
      ) : (
        <>
          <p>{t("resources.pleaseLoginToProcessManualRefund")}</p>
        </>
      )}
    </>
  );
};

export default Refund;
