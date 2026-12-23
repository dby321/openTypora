(function () {
  // Mouse-follow glow
  var glow = document.getElementById('cursor-glow');
  if (glow && window.matchMedia && !window.matchMedia('(pointer: coarse)').matches) {
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    function tick() {
      cx += (tx - cx) * 0.16;
      cy += (ty - cy) * 0.16;
      glow.style.left = cx + 'px';
      glow.style.top = cy + 'px';
      if (Math.abs(tx - cx) > 0.4 || Math.abs(ty - cy) > 0.4) raf = requestAnimationFrame(tick);
      else raf = 0;
    }
    window.addEventListener('pointermove', function (e) {
      tx = e.clientX;
      ty = e.clientY;
      if (!cx && !cy) { cx = tx; cy = ty; }
      glow.classList.add('visible');
      if (!raf) raf = requestAnimationFrame(tick);
    });
    document.addEventListener('pointerleave', function () { glow.classList.remove('visible'); });
  }

  // Hero title typewriter
  var title = document.getElementById('typewriter-title');
  if (title) {
    var full = title.getAttribute('data-text') || '';
    var pos = 0;
    function typeTitle() {
      pos += 1;
      title.textContent = full.slice(0, pos);
      if (pos < full.length) setTimeout(typeTitle, 80);
      else setTimeout(function () { pos = 0; typeTitle(); }, 4200);
    }
    typeTitle();
  }

  // Markdown syntax typing demo
  var demos = [
    { name: '标题', code: '# 一级标题\n\n## 二级标题\n\n### 三级标题',
      preview: '<h1>一级标题</h1><h2>二级标题</h2><h3>三级标题</h3>' },
    { name: '加粗 / 斜体', code: '**加粗文字** *斜体文字* ***粗斜体文字***',
      preview: '<p><strong>加粗文字</strong> <em>斜体文字</em> <strong><em>粗斜体文字</em></strong></p>' },
    { name: '删除线 / 高亮 / 下划线', code: '~~删除线~~ ==高亮文字== <u>下划线文字</u>',
      preview: '<p><s>删除线</s> <mark>高亮文字</mark> <u>下划线文字</u></p>' },
    { name: '上标 / 下标', code: '上标：x^2^ + y^2^\n下标：H~2~O',
      preview: '<p>上标：x<sup>2</sup> + y<sup>2</sup><br>下标：H<sub>2</sub>O</p>' },
    { name: '行内代码', code: '在文档中使用 `const answer = 42` 标记代码。',
      preview: '<p>在文档中使用 <code>const answer = 42</code> 标记代码。</p>' },
    { name: '代码块', code: '```javascript\nconst answer = 42\nconsole.log(answer)\n```',
      preview: '<p>左上角显示 <strong>JavaScript</strong> 语言标签</p><pre><code>const answer = 42\nconsole.log(answer)</code></pre>' },
    { name: '无序列表', code: '- 第一项\n- 第二项\n  - 嵌套子项',
      preview: '<ul><li>第一项</li><li>第二项<ul><li>嵌套子项</li></ul></li></ul>' },
    { name: '有序列表', code: '1. 第一步\n2. 第二步\n3. 第三步',
      preview: '<ol><li>第一步</li><li>第二步</li><li>第三步</li></ol>' },
    { name: '任务列表', code: '- [ ] 写周报\n- [x] 发布 openTypora',
      preview: '<p>☐ 写周报<br>☑ 发布 openTypora</p>' },
    { name: '引用', code: '> 这是一段引用文字。\n>\n> 引用可以包含多段内容。',
      preview: '<blockquote><p>这是一段引用文字。</p><p>引用可以包含多段内容。</p></blockquote>' },
    { name: '表格', code: '| 功能 | 说明 |\n| --- | --- |\n| 公式 | KaTeX |\n| 图表 | Mermaid |',
      preview: '<table><thead><tr><th>功能</th><th>说明</th></tr></thead><tbody><tr><td>公式</td><td>KaTeX</td></tr><tr><td>图表</td><td>Mermaid</td></tr></tbody></table>' },
    { name: '链接', code: '[openTypora 项目主页](https://dby321.github.io/openTypora/)',
      preview: '<p><a href="https://dby321.github.io/openTypora/" target="_blank" rel="noopener">openTypora 项目主页</a></p>' },
    { name: '图片', code: '![图片说明](./assets/example.png)',
      preview: '<p><em>图片预览：assets/example.png（支持相对路径与粘贴拖拽）</em></p>' },
    { name: '分割线', code: '上一段内容\n\n---\n\n下一段内容',
      preview: '<p>上一段内容</p><hr><p>下一段内容</p>' },
    { name: '数学公式', code: '行内公式：$E = mc^2$\n\n$$\n\\int_0^1 x\\,dx = \\frac{1}{2}\n$$',
      preview: '<p>行内公式：<em>E = mc²</em></p><p><em>∫₀¹ x dx = 1/2（KaTeX 渲染）</em></p>' },
    { name: '脚注', code: '这是一段带脚注的文字[^1]。\n\n[^1]: 脚注内容会显示在文末。',
      preview: '<p>这是一段带脚注的文字<sup>[1]</sup>。</p><p><small>[1] 脚注内容会显示在文末。</small></p>' },
    { name: '目录', code: '[toc]',
      preview: '<p>自动生成可点击的文档目录，点击标题即可跳转。</p>' },
    { name: '批注', code: '这段重点文字{>>这是批注内容<<}',
      preview: '<p>这段重点文字 <sup style="color:#b45309">[批注]</sup>（点击气泡可查看、编辑或删除）</p>' },
    { name: '相对路径批注文件', code: '这段重点文字{>>@./notes/review.md<<}',
      preview: '<p>这段重点文字 <sup style="color:#b45309">[批注文件]</sup>（内容保存在 ./notes/review.md）</p>' },
    { name: 'XMind 嵌入', code: '![项目计划](./assets/plan.xmind)',
      preview: '<p><em>实时渲染 assets/plan.xmind 的思维导图 SVG 预览</em></p>' },
    { name: 'Mermaid 流程图', code: '```mermaid\nflowchart TD\n  A[开始] --> B[结束]\n```',
      preview: '<p><em>渲染为 Mermaid 流程图，点击「编辑源码」可在弹窗中实时预览</em></p>' },
    { name: 'Mermaid 泳道图', code: '```mermaid\nswimlane LR\n  subgraph 用户\n    a[提交需求]\n  end\n  subgraph 团队\n    b[审核处理]\n  end\n  a --> b\n```',
      preview: '<p><em>渲染为按角色分组的泳道图（swimlane）</em></p>' }
  ];
  var demoSelect = document.getElementById('demo-select');
  var demoCode = document.getElementById('demo-code');
  var demoPreview = document.getElementById('demo-preview');
  var demoReplay = document.getElementById('demo-replay');
  var demoTip = document.getElementById('demo-tip');
  var demoTimer = null;
  var demoIndex = 0;
  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function playDemo(index) {
    demoIndex = index;
    if (demoSelect) demoSelect.value = String(index);
    if (demoTimer) clearInterval(demoTimer);
    var item = demos[index];
    if (!demoCode || !demoPreview || !item) return;
    demoCode.textContent = '';
    demoCode.classList.add('typing');
    demoPreview.classList.remove('ready');
    demoPreview.innerHTML = '';
    if (demoTip) demoTip.textContent = item.name + ' · ' + (index + 1) + ' / ' + demos.length;
    var pos = 0;
    demoTimer = setInterval(function () {
      pos += 2;
      demoCode.textContent = item.code.slice(0, pos);
      if (pos >= item.code.length) {
        clearInterval(demoTimer);
        demoTimer = null;
        demoCode.textContent = item.code;
        demoCode.classList.remove('typing');
        demoPreview.innerHTML = item.preview;
        demoPreview.classList.add('ready');
        demoTimer = setTimeout(function () { playDemo((index + 1) % demos.length); }, 3200);
      }
    }, 26);
  }
  if (demoSelect) {
    demos.forEach(function (item, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = item.name;
      demoSelect.appendChild(option);
    });
    demoSelect.addEventListener('change', function () { playDemo(Number(demoSelect.value)); });
    if (demoReplay) demoReplay.addEventListener('click', function () { playDemo(demoIndex); });
    playDemo(0);
  }

  // Share kit with pre-written copy for 22 domestic & overseas platforms
  var BASE = 'openTypora 是一款 Typora 风格的所见即所得 Markdown 编辑器：内置 XMind 思维导图、Mermaid 图表（含泳道图）、17 图表示例教程、批注、插件市场（TODO / 看小说 / 日历）、AI 配置与终端，支持 WebDAV / 夸克 / 百度网盘同步，36 套主题，MIT 开源。';
  var URL = 'https://github.com/dby321/openTypora';
  var HOME = 'https://dby321.github.io/openTypora/';
  var platforms = [
    { id: 'xhs', name: '小红书', group: '国内', text: '📝 挖到一款宝藏开源 Markdown 编辑器 openTypora！\n所见即所得、内置 XMind 思维导图、Mermaid 泳道图、批注与插件市场，还能装 TODO / 看小说 / 日历插件，36 套主题太好看了～\n官网：' + HOME + '\n#Markdown #效率工具 #开源软件 #笔记软件', url: '' },
    { id: 'bilibili', name: 'B站', group: '国内', text: '【开源推荐】openTypora：Typora 风格 Markdown 编辑器 + XMind 思维导图\n支持 Mermaid 17 种图表、批注、插件市场、AI 配置与内置终端，Windows/macOS/Linux 全平台。\n项目地址：' + URL + '\n#openTypora #Markdown #开源 #效率工具', url: '' },
    { id: 'wechat', name: '微信公众号', group: '国内', text: '推荐一款轻量开源的 Markdown 编辑器 openTypora：所见即所得写作、XMind 思维导图、Mermaid 图表、批注与插件市场一应俱全，支持 36 套主题与多平台云同步。\n了解详情：' + HOME, url: '' },
    { id: 'zhihu', name: '知乎', group: '国内', text: '如何评价 openTypora 这款开源 Markdown 编辑器？\n它基于 Tauri 2 + Vue 3 + TipTap 构建，提供所见即所得编辑、XMind 思维导图、Mermaid 图表、批注、插件市场与 AI 配置终端，支持 Windows / macOS / Linux。\n项目主页：' + URL + '\n#Markdown #开源软件 #效率工具', url: '' },
    { id: 'weibo', name: '微博', group: '国内', text: '开源 Markdown 编辑器 openTypora 上新啦：XMind 思维导图、泳道图、批注、插件市场、AI 配置和内置终端都有，36 套主题，支持 WebDAV / 夸克 / 百度网盘同步～ ' + URL + ' #openTypora# #Markdown# #开源#', url: 'https://service.weibo.com/share/share.php?url=' + encodeURIComponent(HOME) + '&title=' + encodeURIComponent('推荐开源 Markdown 编辑器 openTypora') },
    { id: 'juejin', name: '掘金', group: '国内', text: 'openTypora：基于 Tauri 2 + Vue 3 + TipTap 的开源 Markdown 编辑器\n亮点：所见即所得、XMind 思维导图、Mermaid 17 种图表、CriticMarkup 批注、插件市场、AI 配置与内置终端、WebDAV / 夸克 / 百度网盘同步。\n源码：' + URL + '\n#Markdown #前端 #Tauri #开源', url: '' },
    { id: 'csdn', name: 'CSDN', group: '国内', text: '【开源项目推荐】openTypora：Typora 风格所见即所得 Markdown 编辑器，内置 XMind 风格思维导图、Mermaid 图表、批注、插件市场与 AI 配置终端，支持自定义主题与多平台安装包。\n项目地址：' + URL, url: '' },
    { id: 'sspai', name: '少数派', group: '国内', text: '如果你在找一款轻量、可离线、支持 XMind 思维导图与插件市场的 Markdown 编辑器，可以看看 openTypora：36 套主题、批注、Mermaid 泳道图、TODO / 看小说 / 日历插件，MIT 开源。\n' + HOME, url: '' },
    { id: 'okjike', name: '即刻', group: '国内', text: '发现一个很能打的开源 Markdown 编辑器 openTypora：内置 XMind 思维导图，Mermaid 泳道图，插件市场还能装 TODO、看小说和日历，支持 36 套主题～ ' + URL + ' #效率工具# #开源#', url: '' },
    { id: 'toutiao', name: '今日头条', group: '国内', text: '开源桌面编辑器 openTypora 发布新版本：支持所见即所得 Markdown、XMind 思维导图、批注、插件市场与云同步，适配 Windows、macOS 与 Linux。项目地址：' + URL, url: '' },
    { id: 'douyin', name: '抖音', group: '国内', text: '视频口播文案：想找一款免费开源的 Typora 风格编辑器？试试 openTypora！Markdown 所见即所得，还能画 XMind 思维导图、写 Mermaid 泳道图、加批注、装 TODO 和看小说插件，36 套主题随便换。主页看简介～ #openTypora #效率工具 #程序员', url: '' },
    { id: 'x', name: 'X / Twitter', group: '海外', text: 'openTypora is an open-source Typora-style Markdown editor with a built-in XMind mind map editor, Mermaid diagrams (incl. swimlanes), annotations, plugin marketplace, AI config & terminal, and 36 themes. Windows/macOS/Linux · MIT\n' + URL + '\n#Markdown #OpenSource #Tauri #Vue', url: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent('openTypora: Typora-style Markdown editor + XMind mind maps, Mermaid, annotations, plugin marketplace, AI config & terminal. ') + '&url=' + encodeURIComponent(URL) },
    { id: 'producthunt', name: 'Product Hunt', group: '海外', text: 'Introducing openTypora — a lightweight, offline-first, Typora-style Markdown editor with a built-in XMind mind map editor, Mermaid swimlane diagrams, annotations, plugin marketplace, AI profile manager & embedded terminal, and 36 themes. Built with Tauri 2, Vue 3 & TipTap. MIT licensed.\n' + HOME, url: 'https://www.producthunt.com/posts/new?title=' + encodeURIComponent('openTypora') + '&tagline=' + encodeURIComponent('Open-source Markdown editor with XMind mind maps & plugin market') },
    { id: 'reddit', name: 'Reddit', group: '海外', text: 'openTypora — open-source Typora-style Markdown editor with a built-in XMind mind map editor\n\nI built openTypora with Tauri 2 + Vue 3 + TipTap. Features: WYSIWYG Markdown, XMind .xmind file editing and embedding, Mermaid swimlane and 17 diagram types, CriticMarkup annotations with relative-path files, slash commands, plugin marketplace (TODO / novel reader / calendar), AI provider config for Claude Code & Codex, embedded terminal, WebDAV / Quark / Baidu sync, and 36 themes.\n\nRepo: ' + URL + '\nWebsite: ' + HOME, url: 'https://www.reddit.com/submit?url=' + encodeURIComponent(HOME) + '&title=' + encodeURIComponent('openTypora — open-source Markdown editor with XMind mind maps') },
    { id: 'hn', name: 'Hacker News', group: '海外', text: 'Show HN: openTypora — open-source Typora-style Markdown editor with built-in XMind mind map editor, Mermaid diagrams, annotations, plugin marketplace, AI config and terminal, built with Tauri 2 + Vue 3 + TipTap.\n' + URL, url: 'https://news.ycombinator.com/submitlink?u=' + encodeURIComponent(URL) + '&t=' + encodeURIComponent('Show HN: openTypora – Markdown editor with XMind mind maps') },
    { id: 'linkedin', name: 'LinkedIn', group: '海外', text: 'Excited to share openTypora: an open-source, offline-first Typora-style Markdown editor built with Tauri 2, Vue 3 and TipTap. It includes an XMind mind map editor, Mermaid diagrams, annotations, a plugin marketplace, AI provider configuration, an embedded terminal, and 36 themes across Windows, macOS and Linux.\n' + URL + '\n#OpenSource #Markdown #Tauri #DeveloperTools', url: 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(URL) },
    { id: 'facebook', name: 'Facebook', group: '海外', text: 'Check out openTypora — a free, open-source Typora-style Markdown editor with a built-in XMind mind map editor, Mermaid diagrams, annotations, plugin marketplace and 36 themes. ' + URL, url: 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(URL) },
    { id: 'mastodon', name: 'Mastodon', group: '海外', text: 'openTypora: Typora-style Markdown editor + XMind mind maps, Mermaid swimlanes, annotations, plugin marketplace, AI config & terminal, 36 themes. Built with Tauri 2 + Vue 3 + TipTap. MIT\n' + URL + '\n#Markdown #OpenSource #Tauri', url: 'https://mastodon.social/share?text=' + encodeURIComponent('openTypora — open-source Markdown editor with XMind mind maps: ' + URL) },
    { id: 'telegram', name: 'Telegram', group: '海外', text: 'openTypora — open-source Typora-style Markdown editor with a built-in XMind mind map editor, Mermaid swimlane diagrams, annotations, plugin marketplace, AI configuration & embedded terminal, and 36 themes.\n' + URL, url: 'https://t.me/share/url?url=' + encodeURIComponent(URL) + '&text=' + encodeURIComponent('openTypora: Markdown editor + XMind mind maps') },
    { id: 'discord', name: 'Discord', group: '海外', text: '🚀 openTypora — Typora-style Markdown editor + built-in XMind mind map editor\n\n• Mermaid diagrams including swimlanes\n• CriticMarkup annotations & relative-path annotation files\n• Slash commands, context menu & built-in tutorials\n• Plugin marketplace (TODO / novel reader / calendar)\n• AI provider config (Claude Code / Codex) & embedded terminal\n• 36 themes · Windows / macOS / Linux · MIT\n\n' + URL, url: '' },
    { id: 'github', name: 'GitHub Discussions', group: '海外', text: 'Show & tell: openTypora\n\n' + BASE + '\n\nRepo: ' + URL + '\nWebsite: ' + HOME + '\nWiki: https://github.com/dby321/openTypora/wiki', url: URL + '/discussions/new?category=show-and-tell' },
    { id: 'email', name: '邮件分享', group: '海外', text: '你好，\n\n推荐一款开源 Markdown 编辑器 openTypora：' + BASE + '\n\n项目主页：' + HOME + '\n源码仓库：' + URL + '\n\n祝好！', url: 'mailto:?subject=' + encodeURIComponent('推荐开源 Markdown 编辑器 openTypora') + '&body=' + encodeURIComponent(BASE + '\n\n' + HOME) }
  ];
  var shareGroup = document.getElementById('share-group');
  var sharePlatforms = document.getElementById('share-platforms');
  var shareCopy = document.getElementById('share-copy');
  var shareOpenBtn = document.getElementById('share-open-btn');
  var shareNote = document.getElementById('share-note');
  var shareCount = document.getElementById('share-count');
  var selectedPlatform = platforms[0];
  function renderShareChips() {
    if (!sharePlatforms) return;
    var group = shareGroup ? shareGroup.value : '全部';
    var list = platforms.filter(function (p) { return group === '全部' || p.group === group; });
    sharePlatforms.innerHTML = '';
    list.forEach(function (p) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'share-chip' + (selectedPlatform.id === p.id ? ' active' : '');
      btn.innerHTML = escHtml(p.name) + '<small>' + escHtml(p.group) + '</small>';
      btn.addEventListener('click', function () { selectPlatform(p); renderShareChips(); });
      sharePlatforms.appendChild(btn);
    });
    if (shareCount) shareCount.textContent = '共 ' + list.length + ' 个平台（可编辑文案后复制发布）';
  }
  function selectPlatform(p) {
    selectedPlatform = p;
    if (shareCopy) shareCopy.value = p.text;
    if (shareOpenBtn) {
      if (p.url) { shareOpenBtn.href = p.url; shareOpenBtn.style.display = 'inline-flex'; }
      else shareOpenBtn.style.display = 'none';
    }
    if (shareNote) {
      shareNote.textContent = p.url
        ? '可点击「打开分享页」跳转，或复制文案后手动粘贴。'
        : '该平台不支持直接跳转分享，请复制文案后前往平台粘贴发布。';
    }
  }
  if (sharePlatforms) {
    selectPlatform(selectedPlatform);
    renderShareChips();
    if (shareGroup) shareGroup.addEventListener('change', renderShareChips);
    var copyBtn = document.getElementById('share-copy-btn');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var text = shareCopy ? shareCopy.value : '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          copyBtn.textContent = '已复制 ' + selectedPlatform.name + ' 文案';
          setTimeout(function () { copyBtn.textContent = '复制当前平台文案'; }, 1800);
        });
      } else {
        shareCopy.select();
        document.execCommand('copy');
      }
    });
  }
})();
