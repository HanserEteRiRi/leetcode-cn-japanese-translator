export const SETTINGS_KEY = "apiSettings";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function normalizeSettings(raw) {
  const address = typeof raw?.endpoint === "string" ? raw.endpoint.trim() : "";
  const model = typeof raw?.model === "string" ? raw.model.trim() : "";
  const apiKey = typeof raw?.apiKey === "string" ? raw.apiKey.trim() : "";

  if (!/^https?:\/\//i.test(address) || address.length > 2048 || /[\u0000-\u0020\u007f\\]/.test(address)) {
    throw new Error("请输入完整的 Chat Completions API 地址。");
  }

  let endpoint;
  try {
    endpoint = new URL(address);
  } catch {
    throw new Error("请输入完整的 Chat Completions API 地址。");
  }

  const isLocalHttp = endpoint.protocol === "http:" && LOOPBACK_HOSTS.has(endpoint.hostname);
  if (endpoint.protocol !== "https:" && !isLocalHttp) {
    throw new Error("API 地址须使用 HTTPS。本机回环地址可以使用 HTTP。");
  }
  if (endpoint.username || endpoint.password || endpoint.href.includes("#") || endpoint.hostname.includes("*")) {
    throw new Error("API 地址不能包含用户名、密码、片段或通配符。");
  }
  if (!model || model.length > 200 || /[\u0000-\u001f\u007f]/.test(model)) {
    throw new Error("请输入服务商提供的模型 ID。");
  }
  if (apiKey && (apiKey.length > 4096 || !/^[!-~]+$/.test(apiKey))) {
    throw new Error("请输入 API Key 本身，去掉空格和 Bearer 前缀。");
  }

  return { endpoint: endpoint.href, model, apiKey };
}

export function getEndpointPermission(endpoint) {
  const { protocol, hostname, port } = new URL(endpoint);
  const effectivePort = port || (protocol === "https:" ? "443" : "80");
  return `${protocol}//${hostname}:${effectivePort}/*`;
}
