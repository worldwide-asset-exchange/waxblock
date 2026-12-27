import { ImageOff } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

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
  const image = getImage(row);
  const video = getVideo(row);
  const [failedImage, setFailedImage] = useState<string>();
  const [failedVideo, setFailedVideo] = useState<string>();
  const showImage = image && image !== failedImage;

  if (video && video !== failedVideo && (!to || !showImage)) {
    return (
      <video
        className="nft-media"
        aria-label={name}
        controls
        playsInline
        preload="none"
        src={video}
        poster={showImage ? image : undefined}
        onError={() => setFailedVideo(video)}
      />
    );
  }

  const preview = showImage ? (
    <img
      src={image}
      alt={name}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedImage(image)}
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
