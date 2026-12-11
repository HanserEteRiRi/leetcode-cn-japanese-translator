import { getEndpointPermission, normalizeSettings, SETTINGS_KEY } from "./settings.js";

const form = document.querySelector("#settings-form");
const fields = form.querySelector("fieldset");
const endpoint = form.querySelector("#endpoint");
const model = form.querySelector("#model");
const apiKey = form.querySelector("#api-key");
const toggleKey = form.querySelector("#toggle-key");
const status = form.querySelector("#status");

let savedSettings;
let keyEdited = false;

function showStatus(message, tone = "") {
  status.textContent = message;
  status.dataset.tone = tone;
}

function displaySettings(settings) {
  endpoint.value = settings?.endpoint ?? "";
  model.value = settings?.model ?? "";
  apiKey.value = settings?.apiKey ?? "";
  apiKey.type = "password";
  toggleKey.textContent = "显示";
  keyEdited = false;
}

apiKey.addEventListener("input", () => { keyEdited = true; });

toggleKey.addEventListener("click", () => {
  const visible = apiKey.type === "password";
  apiKey.type = visible ? "text" : "password";
  toggleKey.textContent = visible ? "隐藏" : "显示";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (fields.disabled) return;

  let settings;
  try {
    settings = normalizeSettings({ endpoint: endpoint.value, model: model.value, apiKey: apiKey.value });
  } catch (error) {
    showStatus(error.message, "error");
    return;
  }

  const permission = getEndpointPermission(settings.endpoint);
  const previousPermission = savedSettings ? getEndpointPermission(savedSettings.endpoint) : null;
  if (!keyEdited && previousPermission && permission !== previousPermission && settings.apiKey) {
    apiKey.value = "";
    showStatus("API 站点已更换，已清空表单中的旧 Key。请填写新站点的 Key，或留空后保存。", "error");
    apiKey.focus();
    return;
  }

  fields.disabled = true;
  showStatus("正在等待 Edge 确认 API 访问权限…");
  try {
    // Request permission within the submit gesture, before awaiting extension APIs.
    const granted = await chrome.permissions.request({ origins: [permission] });
    if (!granted) {
      showStatus("请允许扩展连接该 API 站点，再保存设置。", "error");
      return;
    }

    showStatus("正在保存…");
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    savedSettings = settings;
    displaySettings(settings);
    showStatus("已保存。现在可以在力扣题面翻译成日语。", "success");
  } catch {
    showStatus("保存设置失败，请检查 Edge 的扩展权限后重试。", "error");
  } finally {
    fields.disabled = false;
  }
});

try {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  const rawSettings = stored[SETTINGS_KEY];
  if (rawSettings) savedSettings = normalizeSettings(rawSettings);
  displaySettings(savedSettings);
} catch {
  showStatus("读取已保存的设置失败，请重新填写并保存。", "error");
} finally {
  fields.disabled = false;
}
