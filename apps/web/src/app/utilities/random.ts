import { convertLetterToNumber } from "./converter";

const noImages = [
  "no-image-A.png",
  "no-image-B.png",
  "no-image-C.png",
  "no-image-D.png",
];

export function randomNoImageByName(name: string) {
  return noImages[convertLetterToNumber(name || "") % noImages.length];
}
