import { requestTranslation, TranslationError, validateSegments } from './provider.js';
import { SETTINGS_KEY, getEndpointPermission, normalizeSettings } from './settings.js';

// Restrict direct storage reads to extension pages and the service worker.
const storageRestricted = Promise.resolve()
  .then(() => chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }))
  .then(() => true, () => false);

const LEETCODE_ORIGIN = 'https://leetcode.cn';

function isProblemPage(sender) {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
      (sender.origin !== undefined && sender.origin !== LEETCODE_ORIGIN)) {
    return false;
  }

  try {
    const documentUrl = new URL(sender.url);
    // A same-document navigation changes the tab URL without updating sender.url.
    const currentUrl = new URL(sender.tab?.url ?? sender.url);
    return documentUrl.protocol === 'https:' && documentUrl.origin === LEETCODE_ORIGIN &&
      currentUrl.origin === LEETCODE_ORIGIN && /^\/problems\/[^/]+(?:\/description)?\/?$/.test(currentUrl.pathname);
  } catch {
    return false;
  }
}

async function translateProblem(input) {
  const segments = validateSegments(input);
  if (!(await storageRestricted)) {
    return { ok: false, error: '无法保护 API 设置，请重新加载扩展后重试。' };
  }
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  let settings;
  try {
    settings = normalizeSettings(stored[SETTINGS_KEY]);
  } catch {
    return { ok: false, code: 'NOT_CONFIGURED', error: '请先在扩展设置中配置翻译 API。' };
  }
  const permission = getEndpointPermission(settings.endpoint);
  if (!(await chrome.permissions.contains({ origins: [permission] }))) {
    return { ok: false, code: 'PERMISSION_REQUIRED', error: '请在扩展设置中重新保存并授予 API 访问权限。' };
  }
  const translations = await requestTranslation(settings, segments);
  return { ok: true, translations };
}

async function openOptions() {
  try {
    await chrome.runtime.openOptionsPage();
    return { ok: true };
  } catch {
    return { ok: false, error: '无法打开扩展设置，请从 Edge 的扩展管理页打开。' };
  }
}

chrome.action.onClicked.addListener(() => {
  void openOptions();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'translate-problem' && message?.type !== 'open-options') {
    return false;
  }
  if (!isProblemPage(sender)) {
    sendResponse({ ok: false, error: '该请求只能从力扣题目页面发起。' });
    return false;
  }

  const result = message.type === 'open-options' ? openOptions() : translateProblem(message.segments);
  result.then(sendResponse, error => {
    const errorMessage = error instanceof TranslationError ? error.message : '扩展暂时无法处理请求，请重试。';
    sendResponse({ ok: false, error: errorMessage });
  });
  return true;
});
