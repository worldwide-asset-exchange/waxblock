import { useMediaSource } from "../hooks/useMediaSource";
import { getMediaUrl } from "../utilities/media";
import { randomNoImageByName } from "../utilities/random";

export default function AccountLogo({
  account,
  logo,
  size = 30,
}: {
  account: string;
  logo?: string | null;
  size?: number;
}) {
  const media = useMediaSource(
    getMediaUrl(logo),
    "/" + randomNoImageByName(account),
  );
  return (
    <img
      {...media}
      loading="lazy"
      style={{ width: size, height: size, objectFit: "contain" }}
      alt=""
    />
  );
}
