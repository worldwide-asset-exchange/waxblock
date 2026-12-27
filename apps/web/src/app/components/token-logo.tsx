import { type ImgHTMLAttributes } from "react";

import { useMediaSource } from "../hooks/useMediaSource";
import { getTokenLogo } from "../utilities/tokens";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError"> & {
  contract: string;
  symbol: string;
  candidates: readonly string[];
};

const TokenLogo = ({ contract, symbol, candidates, ...props }: Props) => {
  const media = useMediaSource(
    ...candidates,
    getTokenLogo({ contract, currency: symbol }),
  );

  return <img alt="" loading="lazy" decoding="async" {...props} {...media} />;
};

export default TokenLogo;
