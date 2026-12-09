import { PublicKey } from "@wharfkit/antelope";

export const formatPublicKey = (value: string) => {
  if (value.startsWith("PUB_K1_"))
    return PublicKey.from(value).toLegacyString();
  if (value.startsWith("EOS")) return PublicKey.from(value).toString();
};
