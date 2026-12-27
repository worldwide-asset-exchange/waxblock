import { ImageOff } from "lucide-react";
import { Link } from "react-router";

import { useMediaSource } from "../../app/hooks/useMediaSource";
import { useTranslation } from "../../app/i18n";
import { getImage, getVideo, type NftRow } from "../../app/utilities/nft";

import "./nft.css";

export default function AssetMedia({
  row,
  name,
  to,
}: {
  row: NftRow;
  name: string;
  to?: string;
}) {
  const { t } = useTranslation();
  const image = useMediaSource(getImage(row));
  const video = useMediaSource(getVideo(row));

  if (video.src && (!to || !image.src)) {
    return (
      <video
        className="nft-media"
        aria-label={name}
        controls
        playsInline
        preload="none"
        src={video.src}
        onError={video.onError}
        poster={image.src}
      />
    );
  }

  const preview = image.src ? (
    <img
      {...image}
      alt={name}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
    />
  ) : (
    <span className="nft-placeholder">
      <ImageOff aria-hidden="true" size={24} />
      {t("nft.mediaUnavailable")}
    </span>
  );
  return to ? (
    <Link className="nft-media" to={to} tabIndex={-1} aria-hidden="true">
      {preview}
    </Link>
  ) : (
    <div className="nft-media">{preview}</div>
  );
}
