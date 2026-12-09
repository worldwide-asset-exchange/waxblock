import FetchManager from "../services/fetchManager.js";

const generateProxiesRank = async () => {
  const results = await FetchManager.get<{ proxies?: unknown[] }>(
    "https://www.alohaeos.com",
    {
      path: "/vote/proxy/waxmain?output=json",
    },
  );
  return results?.proxies ?? [];
};

export default { generateProxiesRank };
