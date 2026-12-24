(() => {
  const theme = document.querySelector("#theme");
  const root = document.documentElement;
  theme.setAttribute("aria-pressed", root.classList.contains("light"));
  theme.onclick = () => {
    const light = root.classList.toggle("light");
    theme.setAttribute("aria-pressed", light);
    try {
      localStorage.setItem("wiki-theme", light ? "light" : "dark");
    } catch {}
  };

  // Move the same panel into a native modal so focus, search and branch state
  // survive a change of viewport without duplicating navigation or IDs.
  const dialog = document.querySelector("dialog");
  const desktop = matchMedia("(min-width: 1024px)");
  for (const button of document.querySelectorAll("[data-panel]")) {
    button.onclick = () => {
      const panel = document.getElementById(button.dataset.panel);
      const marker = document.createComment("panel");
      panel.replaceWith(marker);
      dialog.append(panel);
      dialog.setAttribute("aria-label", panel.getAttribute("aria-label"));
      dialog.onclose = () => marker.replaceWith(panel);
      dialog.showModal();
    };
  }
  dialog.onkeydown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
    }
  };
  dialog.onclick = (event) => {
    if (event.target.closest(".close,a") || event.clientX > dialog.getBoundingClientRect().right) dialog.close();
  };
  desktop.onchange = () => dialog.close();

  const tree = document.querySelector("#tree");
  const search = document.querySelector("#tree-search");
  const branches = [...tree.querySelectorAll("button")];
  const items = [...tree.querySelectorAll("li")].reverse();
  const normalize = (s) => s.toLowerCase().replace(/[_\s-]+/g, " ");
  for (const button of branches) {
    button.onclick = () => button.setAttribute("aria-expanded", button.getAttribute("aria-expanded") !== "true");
  }
  let previous;
  function filter() {
    const query = normalize(search.value.trim());
    if (query && !previous) previous = branches.map((b) => b.getAttribute("aria-expanded"));
    // Evaluate children before parents. A matching descendant keeps its path visible.
    for (const item of items) {
      const link = item.querySelector("a");
      const path = normalize(link.dataset.path + " " + link.textContent);
      item.hidden = !!query && !path.includes(query) && !item.querySelector("li:not([hidden])");
    }
    branches.forEach((b, i) => {
      if (query) b.setAttribute("aria-expanded", "true");
      else if (previous) b.setAttribute("aria-expanded", previous[i]);
    });
    if (!query) previous = null;
    document.querySelector("#empty").hidden = items.some((item) => !item.hidden);
  }
  search.oninput = filter;
  filter();
  const selected = tree.querySelector("[aria-current]");
  const pages = document.querySelector("#pages");
  if (selected && selected.offsetTop + selected.offsetHeight > pages.clientHeight) {
    pages.scrollTop = selected.offsetTop - pages.clientHeight / 2;
  }
  tree.onkeydown = (event) => {
    const row = event.target.closest("li");
    if (!row) return;
    const visible = [...tree.querySelectorAll("a")].filter((link) => link.offsetWidth);
    const index = visible.indexOf(row.querySelector("a"));
    const toggle = row.querySelector("button");
    const open = toggle?.getAttribute("aria-expanded") === "true";
    switch (event.key) {
      case "ArrowUp": visible[index - 1]?.focus(); break;
      case "ArrowDown": visible[index + 1]?.focus(); break;
      case "Home": visible[0].focus(); break;
      case "End": visible.at(-1).focus(); break;
      case "ArrowLeft":
        if (open) toggle.click();
        else row.parentElement.closest("li")?.querySelector("a").focus();
        break;
      case "ArrowRight":
        if (open) row.querySelector("li:not([hidden]) a")?.focus();
        else toggle?.click();
        break;
      default: return;
    }
    event.preventDefault();
  };

  // ---- copy buttons on code blocks (block-level <pre>, not inline code) ----
  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    // Fallback for insecure contexts (e.g. file:// or plain http).
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try {
      if (!document.execCommand("copy")) throw new Error("copy failed");
    } finally {
      ta.remove();
    }
  };
  document.querySelectorAll("#content pre").forEach((pre) => {
    const wrap = document.createElement("div");
    wrap.className = "code-wrap";
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "Copy";
    btn.setAttribute("aria-label", "Copy code to clipboard");
    let timer;
    btn.addEventListener("click", async () => {
      const code = pre.querySelector("code") || pre;
      // Drop the trailing newline markdown adds after the last line.
      const text = code.textContent.replace(/\n$/, "");
      clearTimeout(timer);
      try {
        await copyText(text);
        btn.textContent = "Copied!";
        btn.classList.add("copied");
      } catch {
        btn.textContent = "Failed";
      }
      timer = setTimeout(() => {
        btn.textContent = "Copy";
        btn.classList.remove("copied");
      }, 1500);
    });
    wrap.appendChild(btn);
  });

  // ---- expandable blocks: open the one containing the #hash target ----
  // Headings live inside <summary>, so they stay visible, but anchors to
  // elements inside a collapsed <details> need it opened first.
  const openForHash = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    let changed = false;
    for (let d = target.closest("details"); d; d = d.parentElement?.closest("details")) {
      if (!d.open) {
        d.open = true;
        changed = true;
      }
    }
    if (changed) target.scrollIntoView();
  };
  window.addEventListener("hashchange", openForHash);
  openForHash();

  // Mobile scrollbars can be invisible even when columns extend offscreen.
  const overflow = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const wide = target.scrollWidth > target.clientWidth + 1;
      target.previousElementSibling.hidden = !wide;
      if (wide) target.tabIndex = 0;
      else target.removeAttribute("tabindex");
    }
  });
  for (const block of document.querySelectorAll("article .table-wrap, article pre")) {
    const hint = document.createElement("div");
    hint.className = "scroll-hint";
    hint.textContent = block.matches(".table-wrap") ? "↔ Scroll for more columns" : "↔ Scroll for full lines";
    hint.hidden = true;
    block.before(hint);
    overflow.observe(block);
  }

  const contents = [...document.querySelectorAll("#toc a")].map((link) => ({
    link, heading: document.getElementById(link.hash.slice(1))
  })).filter((item) => item.heading);
  if (!contents.length) return;
  const header = document.querySelector("header");
  let active;
  function updateContents() {
    const top = header.getBoundingClientRect().bottom + 40;
    const next = contents.findLast(({ heading }) => heading.getBoundingClientRect().top <= top);
    if (active === next) return;
    active?.link.classList.remove("toc-active");
    next?.link.classList.add("toc-active");
    active = next;
  }
  window.addEventListener("scroll", updateContents, { passive: true });
  updateContents();
})();
