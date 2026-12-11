(() => {
  "use strict";

  const DESCRIPTION = '[data-qd-rendered-description], [data-track-load="description_content"]';
  const TITLE = '[data-e2e-locator="question-title"] a[href]';
  const BLOCK = "address, article, aside, blockquote, dd, details, div, dl, dt, figcaption, figure, h1, h2, h3, h4, h5, h6, hr, li, ol, p, pre, section, table, tbody, td, tfoot, th, thead, tr, ul";
  const PROTECTED = "br, code, img, math, mjx-container, picture, samp, svg, kbd, sub, sup, .example-io, .katex, .MathJax, [data-math], [aria-hidden=true], [hidden]";
  const EXCLUDED = "[data-example-lang-controls], [contenteditable], button, embed, iframe, input, object, script, select, style, textarea";
  const EXAMPLE_LABEL = /^(\s*)(输入|輸入|输出|輸出|解释|解釋|说明|說明|注意|input|output|explanation|note)(\s*[:：])/iu;
  const CHINESE_TEXT = /\p{Script=Han}/u;
  const LETTER = /\p{L}/u;
  const LITERAL = /\[\[LCJP_\d+\]\]|`[^`\n]+`|\$\$[^$\n]+\$\$|\$[^$\n]+\$|\\\([^\n]+?\\\)|\\\[[^\n]+?\\\]|"(?:\\.|[^"\\\n])*"|(?<!\w)'(?:\\.|[^'\\\n])*'(?!\w)|\b[A-Za-z_]\w*(?:\.[A-Za-z_]\w*|\[[^\]\n]*\])+|\bO\([^()\n]*(?:\([^()\n]*\)[^()\n]*)*\)|\[(?=[\s\d[{"'\]-])(?:[^\]\n]|\[[^\]\n]*\])*\]|(?<![\w.])-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?!\w)|[<>=+*/^|&≤≥≠×÷−±]+|!=|(?<!\p{L})-(?!\p{L})|\b([A-Za-z_]\w*)/gu;

  let current = null;
  let path = location.pathname;
  let scheduled = false;

  function findProblem() {
    const route = /^\/problems\/([^/]+)(?:\/description)?\/?$/.exec(location.pathname);
    if (!route) return null;

    const problemPath = `/problems/${route[1]}`;
    const titles = [...document.querySelectorAll(TITLE)].filter((title) =>
      !title.hasAttribute("data-lcjp-translated-title") &&
      title.getAttribute("href")?.replace(/\/$/, "") === problemPath &&
      title.textContent.trim()
    );
    for (const description of document.querySelectorAll(DESCRIPTION)) {
      if (!description.textContent.trim() || !isDescriptionVisible(description)) continue;

      const panel = description.closest(".flexlayout__tab");
      const title = titles.find((candidate) => panel
        ? panel.contains(candidate)
        : !candidate.closest(".flexlayout__tab"));
      if (title) return { problemPath, title, description };
    }
    return null;
  }

  function isDescriptionVisible(description) {
    if (description.hidden || description.getAttribute("aria-hidden") === "true" ||
        description.style.display === "none") return false;

    const panel = description.closest(".flexlayout__tab");
    const layout = panel?.closest(".flexlayout__layout");
    const tabBar = layout?.querySelector("#description_tabbar_outer");
    // A retained description panel can be mounted underneath another selected tab.
    const selectedTab = tabBar?.querySelector(".flexlayout__tab_button--selected");
    if (selectedTab && !selectedTab.querySelector("#description_tab")) return false;

    for (let element = description.parentElement; element; element = element.parentElement) {
      if (element.hidden || element.getAttribute("aria-hidden") === "true") return false;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") return false;
    }
    return true;
  }

  function captureTextParts(text, addText, keepText, chinese) {
    const literals = [];
    const equation = /[<>=^≤≥≠×÷±]/u.test(text);
    for (const match of text.matchAll(LITERAL)) {
      const [, identifier] = match;
      if (identifier && !chinese && !/[_\d]|[a-z][A-Z]|^(?:true|false|null)$/.test(identifier) &&
          !(equation && identifier.length === 1)) continue;
      const end = match.index + match[0].length;
      const previous = literals.at(-1);
      if (previous && /^[ \t,;(){}\[\]]*$/u.test(text.slice(previous.end, match.index))) {
        previous.end = end;
      } else {
        literals.push({ start: match.index, end });
      }
    }

    let offset = 0;
    for (const { start, end } of literals) {
      addText(text.slice(offset, start));
      keepText(text.slice(start, end));
      offset = end;
    }
    addText(text.slice(offset));
  }

  function createExampleEncoder(nodes) {
    function sampleText(node) {
      if (node.nodeName === "BR") return "\n";
      if (node.nodeType === Node.TEXT_NODE) return node.data;
      return [...node.childNodes].map(sampleText).join("");
    }

    const source = nodes.map(sampleText).join("");
    if (!source.split(/\r?\n/).some((line) => EXAMPLE_LABEL.test(line))) return null;

    let atLineStart = true;
    let explanation = false;
    function encode(text, addText, keepText) {
      for (const part of text.split(/(\r\n|\n|\r)/)) {
        if (!part) continue;
        if (/^[\r\n]+$/.test(part)) {
          atLineStart = true;
          keepText(part);
          continue;
        }

        const label = atLineStart ? EXAMPLE_LABEL.exec(part) : null;
        if (label) {
          explanation = /^(解释|解釋|说明|說明|注意|explanation|note)$/iu.test(label[2]);
          atLineStart = false;
          keepText(label[1]);
          addText(label[2] + label[3]);
        } else if (part.trim()) {
          atLineStart = false;
        }

        const value = label ? part.slice(label[0].length) : part;
        if (explanation) captureTextParts(value, addText, keepText, CHINESE_TEXT.test(value));
        else keepText(value);
      }
    }

    return { encode, newLine: () => { atLineStart = true; } };
  }

  function createPlan(page) {
    const title = page.title.cloneNode(true);
    const description = page.description.cloneNode(true);
    title.removeAttribute("id");
    title.setAttribute("data-lcjp-translated-title", "");
    title.lang = "ja";
    description.removeAttribute("id");
    description.removeAttribute("data-qd-rendered-description");
    description.removeAttribute("data-track-load");
    description.setAttribute("data-lcjp-translation", "");
    description.lang = "ja";
    for (const element of description.querySelectorAll(EXCLUDED)) element.remove();

    const groups = [];

    function captureRun(parent, nodes, preformatted = false) {
      if (!nodes.length) return;
      const sample = preformatted || parent.closest(".example-block") ? createExampleEncoder(nodes) : null;
      if (preformatted && !sample) return;

      const parts = [];
      const slots = [];
      const chinese = CHINESE_TEXT.test(nodes.map((node) => node.textContent).join(""));
      function markFixed() {
        if (parts.at(-1) !== null) parts.push(null);
      }

      function capture(node) {
        if (node.nodeType === Node.TEXT_NODE) {
          const fragment = document.createDocumentFragment();
          function keepText(text) {
            if (!text) return;
            fragment.append(text);
            if (text.trim() || /[\r\n]/u.test(text)) markFixed();
          }
          function addText(text) {
            const value = text.trim();
            if (!LETTER.test(value)) {
              keepText(text);
              return;
            }
            const start = text.indexOf(value);
            const slot = document.createTextNode(text);
            fragment.append(slot);
            parts.push(value);
            slots.push({ node: slot, leading: text.slice(0, start), trailing: text.slice(start + value.length) });
          }

          const titleNumber = parent === title ? node.data.match(/^\s*\d+\.\s*/u)?.[0] ?? "" : "";
          keepText(titleNumber);
          const text = node.data.slice(titleNumber.length);
          if (sample) sample.encode(text, addText, keepText);
          else captureTextParts(text, addText, keepText, chinese);
          node.replaceWith(fragment);
          return;
        }

        if (node.nodeType !== Node.ELEMENT_NODE) return;
        if (node.nodeName === "BR") sample?.newLine();
        if (node.matches(PROTECTED) || (sample && !node.textContent.trim())) {
          if (!node.matches("[hidden], [aria-hidden=true]")) markFixed();
          return;
        }
        [...node.childNodes].forEach(capture);
      }

      nodes.forEach(capture);
      if (slots.length) groups.push({ parts, slots });
    }

    function visit(parent) {
      if (parent.matches("pre")) {
        captureRun(parent, [...parent.childNodes], true);
        return;
      }
      let run = [];
      for (const child of [...parent.childNodes]) {
        if (child.nodeType === Node.ELEMENT_NODE && child.matches(BLOCK) && !child.matches(PROTECTED)) {
          captureRun(parent, run, false);
          run = [];
          visit(child);
        } else {
          run.push(child);
        }
      }
      captureRun(parent, run, false);
    }

    captureRun(title, [...title.childNodes], false);
    visit(description);
    return { title, description, groups };
  }

  function applyTranslations(plan, translations) {
    if (!Array.isArray(translations) || translations.length !== plan.groups.length) {
      throw new Error("AI 返回的翻译条数不匹配。");
    }
    for (const [index, { slots }] of plan.groups.entries()) {
      const group = translations[index];
      if (!Array.isArray(group) || group.length !== slots.length || group.some((value) => typeof value !== "string")) {
        throw new Error("AI 返回的译文片段与题面不匹配。");
      }
      slots.forEach(({ node, leading, trailing }, part) => {
        node.data = leading + group[part].trim() + trailing;
      });
    }
  }

  function button(attribute, text) {
    const element = document.createElement("button");
    element.type = "button";
    element.setAttribute(attribute, "");
    element.textContent = text;
    return element;
  }

  function mount(problem) {
    const controls = document.createElement("div");
    controls.setAttribute("data-lcjp-controls", "");
    controls.lang = "zh-CN";
    const translate = button("data-lcjp-translate", "翻译成日语");
    const settings = button("data-lcjp-settings", "打开设置");
    settings.hidden = true;
    const status = document.createElement("div");
    status.setAttribute("data-lcjp-status", "");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    controls.append(translate, settings, status);
    problem.description.before(controls);

    const page = { ...problem, controls, translate, settings, status, plan: null, japanese: false };
    translate.addEventListener("click", (event) => {
      if (!event.isTrusted) return;
      if (page.plan) toggle(page, !page.japanese);
      else void requestTranslation(page);
    });
    settings.addEventListener("click", async (event) => {
      if (!event.isTrusted) return;
      try {
        const result = await chrome.runtime.sendMessage({ type: "open-options" });
        if (!result?.ok) throw new Error(result?.error || "无法打开设置。");
      } catch {
        page.status.textContent = "无法打开设置，请使用浏览器扩展菜单。";
      }
    });
    return page;
  }

  function toggle(page, japanese) {
    page.japanese = japanese;
    page.translate.textContent = japanese ? "显示原文" : "显示日语";
    page.title.toggleAttribute("data-lcjp-original-hidden", japanese);
    page.description.toggleAttribute("data-lcjp-original-hidden", japanese);
    page.plan.title.hidden = !japanese;
    page.plan.description.hidden = !japanese;
    page.status.textContent = japanese ? "已显示日语译文。" : "已显示原文。";
  }

  function sameProblem(page, problem) {
    return !!problem && page.problemPath === problem.problemPath &&
      page.title === problem.title && page.description === problem.description;
  }

  function stillCurrent(page, sourceTitle, sourceDescription) {
    return current === page && sameProblem(page, findProblem()) &&
      page.title.textContent === sourceTitle && page.description.innerHTML === sourceDescription;
  }

  async function requestTranslation(page) {
    if (page.translate.disabled || !sameProblem(page, findProblem())) return;
    const sourceTitle = page.title.textContent;
    const sourceDescription = page.description.innerHTML;
    page.translate.disabled = true;
    page.translate.textContent = "翻译中…";
    page.settings.hidden = true;
    page.status.textContent = "";
    page.status.removeAttribute("data-error");
    try {
      const plan = createPlan(page);
      const groups = plan.groups.map(({ parts }) => parts);
      if (!groups.length) throw new Error("未找到可翻译的题目文字。");

      const result = await chrome.runtime.sendMessage({ type: "translate-problem", groups });
      if (!stillCurrent(page, sourceTitle, sourceDescription)) return;
      if (!result?.ok) {
        page.settings.hidden = !["NOT_CONFIGURED", "PERMISSION_REQUIRED"].includes(result?.code);
        throw new Error(result?.error || "翻译服务未返回结果。");
      }
      applyTranslations(plan, result.translations);
      page.title.after(plan.title);
      page.description.after(plan.description);
      page.plan = plan;
      toggle(page, true);
    } catch (error) {
      if (!stillCurrent(page, sourceTitle, sourceDescription)) return;
      page.status.setAttribute("data-error", "");
      page.status.textContent = error.message || "翻译失败，请重试。";
      page.translate.textContent = "重试翻译";
    } finally {
      if (current === page) page.translate.disabled = false;
    }
  }

  function reset(page) {
    page.controls.remove();
    page.title.removeAttribute("data-lcjp-original-hidden");
    page.description.removeAttribute("data-lcjp-original-hidden");
    page.plan?.title.remove();
    page.plan?.description.remove();
  }

  function reconcile(sourceChanged = false) {
    path = location.pathname;
    const problem = findProblem();
    if (current && (sourceChanged || !sameProblem(current, problem) || !current.controls.isConnected)) {
      reset(current);
      current = null;
    }
    if (problem && !current) current = mount(problem);
  }

  let nativeChange = false;
  function schedule(sourceChanged = false) {
    nativeChange ||= sourceChanged;
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      const changed = nativeChange;
      nativeChange = false;
      reconcile(changed);
    });
  }

  new MutationObserver((records) => {
    if (!current || path !== location.pathname) {
      if (path !== location.pathname || /^\/problems\//.test(location.pathname)) schedule();
      return;
    }
    const { title, description, controls } = current;
    if (!title.isConnected || !description.isConnected || !controls.isConnected) {
      schedule();
      return;
    }
    for (const { target, type } of records) {
      if (type !== "attributes" && (title.contains(target) || description.contains(target))) {
        schedule(true);
      } else if (type === "attributes" &&
                 (target.contains(description) || target === title || target.closest("#description_tabbar_outer"))) {
        schedule();
      }
    }
  }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["aria-hidden", "class", "hidden", "href", "style"]
  });

  window.addEventListener("popstate", () => schedule());
  window.navigation?.addEventListener("currententrychange", () => schedule());
  reconcile();
})();
