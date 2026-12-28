import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import Skeleton from "react-loading-skeleton";

import Icon from "../../app/components/ui/Icon";
import config from "../../app/config";
import { useTranslation, numberLocale } from "../../app/i18n";
import BlockchainApiManager from "../../app/services/blockchainApiManager";

const Chain = () => {
  const { t } = useTranslation();

  const { data: chainInfo } = useQuery({
    queryKey: [`chain_info`],
    queryFn: () => BlockchainApiManager.getInfo(),
  });

  const { data: global } = useQuery({
    queryKey: [`global`],

    queryFn: () =>
      BlockchainApiManager.getTableRows({
        code: "eosio",
        scope: "eosio",
        table: "global",
        lower_bound: "",
        upper_bound: "",
        limit: 1,
      }),
  });

  const { data: currencyStats } = useQuery({
    queryKey: [`currency_stats`],

    queryFn: () =>
      BlockchainApiManager.getCurrencyStats({
        code: "eosio.token",
        symbol: config.token_symbol,
      }),
  });

  const { data: currencyBalance } = useQuery({
    queryKey: [`currency_balance`],

    queryFn: () =>
      BlockchainApiManager.getCurrencyBalance({
        account: "eosio.stake",
        code: "eosio.token",
        symbol: config.token_symbol,
      }),
  });

  return (
    <>
      <Helmet>
        <title>{t("chain.chainWaxExplorer")}</title>
      </Helmet>
      <h1 className="visually-hidden">{t("navigation.chain")}</h1>
      <div className="chain_info">
        <div className="cont_sec acc_sec">
          <div className="util_box">
            <div className="util_block">
              <div className="performance_box">
                <ul className="performance">
                  <li>
                    <span className="icon_box">
                      <Icon name="dice" />
                    </span>
                    {chainInfo ? chainInfo.chain_id : <Skeleton />}
                    <span>{t("chain.chainId")}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
        <div className="cont_sec acc_sec">
          <div className="util_box">
            <div className="util_block">
              <div className="performance_box">
                <h2>RAM</h2>
                <ul className="performance">
                  <li>
                    <span className="icon_box" />
                    {global ? (
                      (global.rows[0].max_ram_size / 1024).toLocaleString(
                        numberLocale,
                        {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        },
                      )
                    ) : (
                      <Skeleton />
                    )}{" "}
                    KB<span>{t("chain.chainRam")}</span>
                  </li>
                  <li>
                    <span className="icon_box" />
                    {global ? (
                      (
                        global.rows[0].total_ram_bytes_reserved / 1024
                      ).toLocaleString(numberLocale, {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 0,
                      })
                    ) : (
                      <Skeleton />
                    )}{" "}
                    KB<span>{t("chain.ramBought")}</span>
                  </li>
                  <li>
                    <span className="icon_box" />
                    {global ? (
                      (
                        (global.rows[0].max_ram_size -
                          global.rows[0].total_ram_bytes_reserved) /
                        1024
                      ).toLocaleString(numberLocale, {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 0,
                      })
                    ) : (
                      <Skeleton />
                    )}{" "}
                    KB<span>{t("chain.ramFree")}</span>
                  </li>
                  <li>
                    <span className="icon_box" />
                    {global ? (
                      (
                        (global.rows[0].total_ram_bytes_reserved /
                          global.rows[0].max_ram_size) *
                        100
                      ).toLocaleString(numberLocale, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    ) : (
                      <Skeleton />
                    )}{" "}
                    %<span>{t("chain.ramBoughtPercent")}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
        <SupplyStats
          currencyStats={currencyStats}
          currencyBalance={currencyBalance}
        />
        <div className="cont_sec acc_sec">
          <div className="util_box">
            <div className="util_block">
              <div className="performance_box">
                <h2>{t("chain.chainLimits")}</h2>
                <ul className="performance">
                  <li>
                    <span className="icon_box" />
                    {chainInfo ? (
                      (
                        chainInfo.block_cpu_limit / Math.pow(10, 6)
                      ).toLocaleString(numberLocale, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    ) : (
                      <Skeleton />
                    )}{" "}
                    s<span>{t("chain.cpuLimitPerBlock")}</span>
                  </li>
                  <li>
                    <span className="icon_box" />
                    {chainInfo ? (
                      (chainInfo.block_net_limit / 1024).toLocaleString(
                        numberLocale,
                        {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        },
                      )
                    ) : (
                      <Skeleton />
                    )}{" "}
                    KB<span>{t("chain.netLimitPerBlock")}</span>
                  </li>
                  <li>
                    <span className="icon_box" />
                    {chainInfo ? (
                      (
                        chainInfo.virtual_block_cpu_limit / Math.pow(10, 6)
                      ).toLocaleString(numberLocale, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    ) : (
                      <Skeleton />
                    )}{" "}
                    s<span>{t("chain.chainCpuLimit")}</span>
                  </li>
                  <li>
                    <span className="icon_box" />
                    {chainInfo ? (
                      (chainInfo.virtual_block_net_limit / 1024).toLocaleString(
                        numberLocale,
                        {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        },
                      )
                    ) : (
                      <Skeleton />
                    )}{" "}
                    KB<span>{t("chain.chainNetLimit")}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Chain;

function SupplyStats({ currencyStats, currencyBalance }) {
  const { t } = useTranslation();

  return (
    <div className="cont_sec acc_sec">
      <div className="util_box">
        <div className="util_block">
          <div className="performance_box">
            <h2>{t("chain.waxSupplyAndStaking")}</h2>
            <ul className="performance">
              <li>
                <span className="icon_box" />
                {currencyStats ? (
                  Number(
                    parseFloat(currencyStats[config.token_symbol].supply),
                  ).toLocaleString(numberLocale, {
                    minimumFractionDigits: 6,
                    maximumFractionDigits: 6,
                  })
                ) : (
                  <Skeleton />
                )}
                <span>
                  {t("chain.total")} {config.token_symbol}
                </span>
              </li>
              <li>
                <span className="icon_box" />
                {currencyBalance ? (
                  Number(parseFloat(currencyBalance[0])).toLocaleString(
                    numberLocale,
                    {
                      minimumFractionDigits: 6,
                      maximumFractionDigits: 6,
                    },
                  )
                ) : (
                  <Skeleton />
                )}
                <span>
                  {t("chain.staked")} {config.token_symbol}
                </span>
              </li>
              <li>
                <span className="icon_box" />
                {currencyStats && currencyBalance ? (
                  Number(
                    parseFloat(currencyStats[config.token_symbol].supply) -
                      parseFloat(currencyBalance[0]),
                  ).toLocaleString(numberLocale, {
                    minimumFractionDigits: 6,
                    maximumFractionDigits: 6,
                  })
                ) : (
                  <Skeleton />
                )}
                <span>
                  {t("chain.circulating")} {config.token_symbol}
                </span>
              </li>
              <li>
                <span className="icon_box" />
                {currencyStats && currencyBalance ? (
                  Number(
                    parseFloat(currencyBalance[0]) /
                      (parseFloat(currencyStats[config.token_symbol].supply) -
                        parseFloat(currencyBalance[0])),
                  ).toLocaleString(numberLocale, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })
                ) : (
                  <Skeleton />
                )}
                <span>{t("chain.stakedToCirculationRatio")}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
